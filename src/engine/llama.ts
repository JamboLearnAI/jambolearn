/** A Llama-style transformer with trainable LoRA matrices, on TensorFlow.js kernels. */
import * as tf from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-core/dist/register_all_gradients'
import { readTensor, writeTensor, type Gguf } from './gguf'

export type Config = { layers: number; dim: number; heads: number; kvHeads: number; ffn: number; vocab: number; theta: number; eps: number; headDim: number; ctx: number }
export const TARGETS = ['attn_q', 'attn_k', 'attn_v', 'attn_output', 'ffn_gate', 'ffn_up', 'ffn_down'] as const
type Target = (typeof TARGETS)[number]
export type LoraData = { rank: number; scale: number; from: number; weights: Record<string, Float32Array> }
type Pair = { a: tf.Variable; b: tf.Variable }
export type Lora = { rank: number; scale: number; from: number; pairs: Map<string, Pair> }
type Cache = { k: tf.Tensor4D; v: tf.Tensor4D }[]

export function readConfig(g: Gguf): Config {
  const m = g.meta
  if (m['general.architecture'] !== 'llama') throw new Error(`"${m['general.architecture']}" models are not supported yet. Choose a Llama-style one.`)
  const heads = m['llama.attention.head_count'], dim = m['llama.embedding_length']
  return {
    layers: m['llama.block_count'], dim, heads, kvHeads: m['llama.attention.head_count_kv'] ?? heads, ffn: m['llama.feed_forward_length'],
    vocab: g.tensors.get('token_embd.weight')!.dims[1], theta: m['llama.rope.freq_base'] ?? 10000, eps: m['llama.attention.layer_norm_rms_epsilon'] ?? 1e-5,
    headDim: dim / heads, ctx: m['llama.context_length'] ?? 2048,
  }
}

/** GGUF interleaves the rotary pairs of q and k. This moves rows between that order and the split one used here. */
export function permuteRows(w: Float32Array, rows: number, cols: number, heads: number, toGguf: boolean) {
  const out = new Float32Array(w.length), hd = rows / heads
  for (let h = 0; h < heads; h++) for (let i = 0; i < hd / 2; i++) for (let j = 0; j < 2; j++) {
    const gg = (h * hd + 2 * i + j) * cols, split = (h * hd + j * (hd / 2) + i) * cols
    if (toGguf) out.set(w.subarray(split, split + cols), gg)
    else out.set(w.subarray(gg, gg + cols), split)
  }
  return out
}

export class Llama {
  readonly cfg: Config
  private w = new Map<string, tf.Tensor>()
  private rope: { cos: tf.Tensor2D; sin: tf.Tensor2D; len: number } | null = null
  lora: Lora | null = null

  constructor(readonly g: Gguf) { this.cfg = readConfig(g) }

  async load(onProgress: (f: number) => void) {
    const { layers, heads, kvHeads } = this.cfg
    const names = [...this.g.tensors.keys()].filter(n => n.endsWith('.weight'))
    let done = 0
    for (const n of names) {
      const t = this.g.tensors.get(n)!
      let data = readTensor(this.g, n)
      const [cols, rows] = t.dims
      if (n.endsWith('attn_q.weight')) data = permuteRows(data, rows, cols, heads, false)
      if (n.endsWith('attn_k.weight')) data = permuteRows(data, rows, cols, kvHeads, false)
      this.w.set(n, t.dims.length === 1 ? tf.tensor1d(data) : tf.tensor2d(data, [rows, cols]))
      if (++done % 6 === 0) { onProgress(done / names.length); await new Promise(r => setTimeout(r)) }
    }
    if (!this.w.has('token_embd.weight') || layers < 1) throw new Error('The model file is incomplete.')
    onProgress(1)
  }

  private angles(from: number, len: number) {
    if (!this.rope || this.rope.len < from + len) {
      const n = Math.max(512, (from + len) * 2), half = this.cfg.headDim / 2
      const cos = new Float32Array(n * half), sin = new Float32Array(n * half)
      for (let p = 0; p < n; p++) for (let i = 0; i < half; i++) {
        const a = p / this.cfg.theta ** (i / half)
        cos[p * half + i] = Math.cos(a)
        sin[p * half + i] = Math.sin(a)
      }
      this.rope?.cos.dispose(); this.rope?.sin.dispose()
      this.rope = { cos: tf.keep(tf.tensor2d(cos, [n, half])), sin: tf.keep(tf.tensor2d(sin, [n, half])), len: n }
    }
    const h = this.cfg.headDim / 2
    return { cos: tf.slice2d(this.rope.cos, [from, 0], [len, h]), sin: tf.slice2d(this.rope.sin, [from, 0], [len, h]) }
  }

  private norm(x: tf.Tensor2D, name: string): tf.Tensor2D {
    const s = tf.mean(tf.square(x), -1, true)
    return tf.mul(tf.mul(x, tf.rsqrt(tf.add(s, this.cfg.eps))), this.w.get(name)!) as tf.Tensor2D
  }

  private lin(x: tf.Tensor2D, layer: number, t: Target, lora: Lora | null): tf.Tensor2D {
    const key = `blk.${layer}.${t}`
    const y = tf.matMul(x, this.w.get(key + '.weight') as tf.Tensor2D, false, true) as tf.Tensor2D
    const p = lora?.pairs.get(key)
    if (!p) return y
    return tf.add(y, tf.mul(tf.matMul(tf.matMul(x, p.a as tf.Tensor2D), p.b as tf.Tensor2D), lora!.scale)) as tf.Tensor2D
  }

  /** Runs layers [from, to) over x of shape [batch*time, dim]. */
  private run(x: tf.Tensor2D, B: number, T: number, from: number, to: number, lora: Lora | null, cache?: Cache): tf.Tensor2D {
    const { heads, kvHeads: K, headDim: D, dim } = this.cfg, rep = heads / K, half = D / 2
    const past = cache?.[from]?.k.shape[2] ?? 0
    const { cos, sin } = this.angles(past, T)
    const cosQ = tf.concat2d(Array(rep).fill(cos), 0), sinQ = tf.concat2d(Array(rep).fill(sin), 0)
    const spin = (t: tf.Tensor4D, c: tf.Tensor2D, s: tf.Tensor2D): tf.Tensor4D => {
      const L = t.shape[2]
      const a = tf.slice4d(t, [0, 0, 0, 0], [B, K, L, half]), b = tf.slice4d(t, [0, 0, 0, half], [B, K, L, half])
      return tf.concat4d([tf.sub(tf.mul(a, c), tf.mul(b, s)), tf.add(tf.mul(b, c), tf.mul(a, s))], 3)
    }
    let mask: tf.Tensor2D | null = null
    if (T > 1) {
      const m = new Float32Array(rep * T * (past + T))
      for (let r = 0; r < rep; r++) for (let i = 0; i < T; i++) for (let j = past + i + 1; j < past + T; j++) m[(r * T + i) * (past + T) + j] = -1e9
      mask = tf.tensor2d(m, [rep * T, past + T])
    }
    for (let l = from; l < to; l++) {
      const n = this.norm(x, `blk.${l}.attn_norm.weight`)
      let q = tf.reshape(tf.transpose(tf.reshape(this.lin(n, l, 'attn_q', lora), [B, T, K, rep, D]), [0, 2, 3, 1, 4]), [B, K, rep * T, D]) as tf.Tensor4D
      let k = tf.transpose(tf.reshape(this.lin(n, l, 'attn_k', lora), [B, T, K, D]), [0, 2, 1, 3]) as tf.Tensor4D
      let v = tf.transpose(tf.reshape(this.lin(n, l, 'attn_v', lora), [B, T, K, D]), [0, 2, 1, 3]) as tf.Tensor4D
      q = spin(q, cosQ, sinQ)
      k = spin(k, cos, sin)
      if (cache) {
        const old = cache[l]
        if (old) { k = tf.concat4d([old.k, k], 2); v = tf.concat4d([old.v, v], 2); old.k.dispose(); old.v.dispose() }
        cache[l] = { k: tf.keep(k), v: tf.keep(v) }
      }
      let s = tf.mul(tf.matMul(q, k, false, true), 1 / Math.sqrt(D))
      if (mask) s = tf.add(s, mask)
      const o = tf.reshape(tf.transpose(tf.reshape(tf.matMul(tf.softmax(s, -1), v), [B, K, rep, T, D]), [0, 3, 1, 2, 4]), [B * T, dim]) as tf.Tensor2D
      x = tf.add(x, this.lin(o, l, 'attn_output', lora)) as tf.Tensor2D
      const f = this.norm(x, `blk.${l}.ffn_norm.weight`)
      const gate = this.lin(f, l, 'ffn_gate', lora)
      x = tf.add(x, this.lin(tf.mul(tf.mul(gate, tf.sigmoid(gate)), this.lin(f, l, 'ffn_up', lora)), l, 'ffn_down', lora))
    }
    return x
  }

  private embed(ids: number[]) { return tf.gather(this.w.get('token_embd.weight') as tf.Tensor2D, tf.tensor1d(ids, 'int32')) }

  private head(x: tf.Tensor2D): tf.Tensor2D {
    return tf.matMul(this.norm(x, 'output_norm.weight'), (this.w.get('output.weight') ?? this.w.get('token_embd.weight')) as tf.Tensor2D, false, true)
  }

  /** Logits at every position of one sequence. Used by the tests. */
  logits(ids: number[], useLora = true): tf.Tensor2D {
    return tf.tidy(() => this.head(this.run(this.embed(ids), 1, ids.length, 0, this.cfg.layers, useLora ? this.lora : null)))
  }

  /** Yields sampled token ids until the model stops, the limit is reached or `halt` says so. */
  async *generate(prompt: number[], o: { max: number; temperature: number; topP: number; stop: number[]; useLora: boolean; halt: () => boolean; seed?: number; said?: number[] }) {
    const cache: Cache = [], seen = new Map<number, number>((o.said ?? []).map(id => [id, 1]))
    let seed = o.seed ?? Math.floor(Math.random() * 2 ** 31)
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), seed / 2 ** 32)
    let next = prompt
    try {
      for (let i = 0; i < o.max && !o.halt(); i++) {
        const row = tf.tidy(() => {
          const h = this.run(this.embed(next), 1, next.length, 0, this.cfg.layers, o.useLora ? this.lora : null, cache)
          return this.head(tf.slice2d(h, [next.length - 1, 0], [1, this.cfg.dim]))
        })
        const l = (await row.data()) as Float32Array
        row.dispose()
        const id = sample(l, o.temperature, o.topP, seen, rand)
        if (o.stop.includes(id)) return
        seen.set(id, (seen.get(id) ?? 0) + 1)
        yield id
        next = [id]
      }
    } finally {
      for (const c of cache) { c?.k.dispose(); c?.v.dispose() }
    }
  }

  /* ------------------------------------------------------------ training */

  newLora(rank: number, from: number): Lora {
    const pairs = new Map<string, Pair>()
    for (let l = from; l < this.cfg.layers; l++) for (const t of TARGETS) {
      const [cols, rows] = this.g.tensors.get(`blk.${l}.${t}.weight`)!.dims
      pairs.set(`blk.${l}.${t}`, { a: tf.variable(tf.randomNormal([cols, rank], 0, 1 / Math.sqrt(cols))), b: tf.variable(tf.zeros([rank, rows])) })
    }
    return { rank, scale: 2, from, pairs }
  }

  dropLora() { this.lora?.pairs.forEach(p => { p.a.dispose(); p.b.dispose() }); this.lora = null }

  setLora(d: LoraData | null) {
    this.dropLora()
    if (!d) return
    const pairs = new Map<string, Pair>()
    for (let l = d.from; l < this.cfg.layers; l++) for (const t of TARGETS) {
      const k = `blk.${l}.${t}`, [cols, rows] = this.g.tensors.get(k + '.weight')!.dims
      pairs.set(k, { a: tf.variable(tf.tensor2d(d.weights[k + '.a'], [cols, d.rank])), b: tf.variable(tf.tensor2d(d.weights[k + '.b'], [d.rank, rows])) })
    }
    this.lora = { rank: d.rank, scale: d.scale, from: d.from, pairs }
  }

  async saveLora(): Promise<LoraData | null> {
    if (!this.lora) return null
    const weights: Record<string, Float32Array> = {}
    for (const [k, p] of this.lora.pairs) {
      weights[k + '.a'] = new Float32Array(await p.a.data())
      weights[k + '.b'] = new Float32Array(await p.b.data())
    }
    return { rank: this.lora.rank, scale: this.lora.scale, from: this.lora.from, weights }
  }

  /** Hidden states after the frozen layers. They never change, so they are computed once. */
  prefix(ids: number[], from: number): tf.Tensor2D { return tf.tidy(() => this.run(this.embed(ids), 1, ids.length, 0, from, null)) }

  /** Log-probabilities of the untouched model at the chosen positions, used to hold everyday answers still. */
  teacher(pre: tf.Tensor2D, from: number, at: number[]): tf.Tensor2D {
    return tf.tidy(() => tf.softmax(this.head(tf.gather(this.run(pre, 1, pre.shape[0], from, this.cfg.layers, null), tf.tensor1d(at, 'int32')))))
  }

  /** Mean loss over one prepared example. */
  loss(ex: Example): tf.Scalar {
    return tf.tidy(() => {
      const lo = this.lora!
      const h = this.run(ex.pre, 1, ex.pre.shape[0], lo.from, this.cfg.layers, lo)
      const lp = tf.logSoftmax(this.head(tf.gather(h, tf.tensor1d(ex.at, 'int32'))))
      const target = ex.soft ?? (tf.oneHot(tf.tensor1d(ex.next, 'int32'), this.cfg.vocab) as tf.Tensor2D)
      return tf.mul(tf.neg(tf.sum(tf.mul(target, lp))), (ex.weight ?? 1) / ex.at.length) as tf.Scalar
    })
  }

  vars() { return [...this.lora!.pairs.values()].flatMap(p => [p.a, p.b]) }

  /** Base weights plus the lesson, packed into a new GGUF file. */
  async exportGguf(onProgress: (f: number) => void): Promise<Uint8Array> {
    const out = this.g.bytes.slice(), lo = this.lora
    if (!lo) return out
    let i = 0
    for (const [key, p] of lo.pairs) {
      const [cols, rows] = this.g.tensors.get(key + '.weight')!.dims
      const dT = tf.tidy(() => tf.mul(tf.transpose(tf.matMul(p.a as tf.Tensor2D, p.b as tf.Tensor2D)), lo.scale))
      let delta = new Float32Array(await dT.data())
      dT.dispose()
      if (key.endsWith('attn_q')) delta = permuteRows(delta, rows, cols, this.cfg.heads, true) as Float32Array<ArrayBuffer>
      if (key.endsWith('attn_k')) delta = permuteRows(delta, rows, cols, this.cfg.kvHeads, true) as Float32Array<ArrayBuffer>
      const base = readTensor(this.g, key + '.weight')
      for (let j = 0; j < base.length; j++) base[j] += delta[j]
      writeTensor(this.g, out, key + '.weight', base)
      onProgress(++i / lo.pairs.size)
    }
    return out
  }

  dispose() { this.dropLora(); this.w.forEach(t => t.dispose()); this.w.clear(); this.rope?.cos.dispose(); this.rope?.sin.dispose(); this.rope = null }
}

export type Example = { pre: tf.Tensor2D; at: number[]; next: number[]; soft?: tf.Tensor2D; weight?: number }

function sample(logits: Float32Array, temperature: number, topP: number, seen: Map<number, number>, rand: () => number) {
  for (const [id, n] of seen) { const p = 1 + 0.08 * Math.min(n, 4); logits[id] = logits[id] > 0 ? logits[id] / p : logits[id] * p }
  let best = 0
  for (let i = 1; i < logits.length; i++) if (logits[i] > logits[best]) best = i
  if (temperature <= 0.01) return best
  const top: [number, number][] = [], floor = logits[best] - 12 * temperature
  let sum = 0
  for (let i = 0; i < logits.length; i++) if (logits[i] > floor) { const e = Math.exp((logits[i] - logits[best]) / temperature); top.push([i, e]); sum += e }
  top.sort((a, b) => b[1] - a[1])
  let acc = 0, cut = 0
  while (cut < top.length && acc < topP * sum) acc += top[cut++][1]
  let r = rand() * acc
  for (let i = 0; i < cut; i++) if ((r -= top[i][1]) <= 0) return top[i][0]
  return top[0][0]
}
