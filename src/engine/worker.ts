/// <reference lib="webworker" />
import * as tf from '@tensorflow/tfjs-core'
import { parseGguf } from './gguf'
import { Llama } from './llama'
import { Tokenizer, type Msg } from './tokenizer'
import { study, teach } from './trainer'
import { MODELS } from './models'

let model: Llama | null = null, tok: Tokenizer | null = null, loaded = ''
let halt = false
const CACHE = 'jambolearn-models-v1'
const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t)

async function backend() {
  if (tf.getBackend()) return tf.getBackend()
  if ((navigator as any).gpu) {
    try {
      await import('@tensorflow/tfjs-backend-webgpu')
      if (await tf.setBackend('webgpu')) { await tf.ready(); return 'webgpu' }
    } catch { /* fall through to WebGL */ }
  }
  await import('@tensorflow/tfjs-backend-webgl')
  if (!(await tf.setBackend('webgl'))) throw new Error('This browser gives no access to the graphics card, which the model needs.')
  await tf.ready()
  return 'webgl'
}

async function fetchModel(url: string, size: number, progress: (f: number) => void) {
  const cache = await caches.open(CACHE).catch(() => null)
  const hit = await cache?.match(url)
  if (hit) { progress(1); return new Uint8Array(await hit.arrayBuffer()) }
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`The model could not be downloaded (error ${res.status}). Try again in a moment.`)
  const total = Number(res.headers.get('content-length')) || size
  const out = new Uint8Array(total), reader = res.body.getReader()
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out.set(value, n)
    n += value.length
    progress(n / total)
  }
  if (n !== total) throw new Error('The download stopped early. Check your connection and try again.')
  await cache?.put(url, new Response(out.slice(), { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {})
  return out
}

const need = () => { if (!model || !tok) throw new Error('No model is open yet.'); return { m: model, t: tok } }

const api: Record<string, (a: any, tick: (x: any) => void) => Promise<any>> = {
  async load({ id }, tick) {
    if (loaded === id && model) return { backend: tf.getBackend() }
    const spec = MODELS.find(m => m.id === id)!
    const [be, bytes] = await Promise.all([backend(), fetchModel(spec.url, spec.bytes, f => tick({ phase: 'download', f }))])
    model?.dispose()
    const g = parseGguf(bytes)
    tok = Tokenizer.fromMeta(g.meta)
    model = new Llama(g)
    await model.load(f => tick({ phase: 'open', f }))
    loaded = id
    return { backend: be }
  },
  async generate({ messages, max, temperature, base, seed, said }: { messages: Msg[]; max: number; temperature: number; base?: boolean; seed?: number; said?: string }, tick) {
    const { m, t } = need()
    halt = false
    let ids = t.chat(messages)
    const room = Math.min(m.cfg.ctx, 2048) - max
    for (let k = 1; ids.length > room && k < messages.length; k++) ids = t.chat(messages.slice(k))
    const bytes: number[] = [], t0 = performance.now()
    let n = 0, sent = ''
    for await (const id of m.generate(ids, { max, temperature, topP: 0.9, stop: [t.eos, 0], useLora: !base, halt: () => halt, seed, said: said ? t.encode(said) : undefined })) {
      n++
      bytes.push(...t.bytes(id))
      const text = new TextDecoder().decode(new Uint8Array(bytes)).replace(/\uFFFD+$/, '')
      if (text !== sent) tick({ text: (sent = text) })
    }
    return { text: sent.trim(), tokens: n, perSecond: n / ((performance.now() - t0) / 1000) }
  },
  async teach({ lesson, earlier, system }, tick) { const { m, t } = need(); halt = false; const t0 = performance.now(); const r = await teach(m, t, lesson, earlier, system, tick, () => halt); return { ...r, seconds: (performance.now() - t0) / 1000, lora: await m.saveLora() } },
  async study({ text }, tick) { const { m, t } = need(); halt = false; const t0 = performance.now(); const r = await study(m, t, text, tick, () => halt); return { ...r, seconds: (performance.now() - t0) / 1000, lora: await m.saveLora() } },
  async setLora({ lora }) { need().m.setLora(lora) },
  async export(_, tick) { const b = await need().m.exportGguf(f => tick({ f })); return new Blob([b as BlobPart], { type: 'application/octet-stream' }) },
  async tokens({ text }) { const { t } = need(); return t.encode(text).map(i => ({ id: i, text: t.decode([i]) })) },
  async forget() { await caches.delete(CACHE) },
}

self.onmessage = async (e: MessageEvent) => {
  const { id, op, args } = e.data
  if (op === 'halt') { halt = true; return }
  try { post({ id, ok: await api[op](args ?? {}, tick => post({ id, tick })) }) }
  catch (err: any) { post({ id, error: String(err?.message ?? err) }) }
}
