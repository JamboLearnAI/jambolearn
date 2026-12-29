/** A small classifier trained on the player's own answers. The same answers always give the same model. */
export const DIM = 384
export function unpack(b64: string): Float32Array[] {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), q = new Int8Array(raw.buffer), out: Float32Array[] = []
  for (let i = 0; i < q.length; i += DIM) out.push(unit(Float32Array.from(q.subarray(i, i + DIM))))
  return out
}
export function unit(v: Float32Array) { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return v.map(x => x / s) }
const sig = (z: number) => 1 / (1 + Math.exp(-z))
/** The encoder in the browser gives the same vectors as the stored ones, for messages the player writes. */
export const ENCODER = { id: 'Xenova/e5-small-v2', prefix: 'query: ', size: '34 MB' }
export type Head = { w: Float32Array; b: number }
export const score = (h: Head, x: Float32Array) => { let z = h.b; for (let i = 0; i < x.length; i++) z += h.w[i] * x[i]; return sig(z) }

/** Logistic regression by plain gradient descent, with both answers weighted the same. */
export function fit(xs: Float32Array[], ys: number[], steps = 300, onStep?: (h: Head, loss: number) => void): Head {
  const h: Head = { w: new Float32Array(xs[0]?.length ?? DIM), b: 0 }, pos = ys.filter(Boolean).length, neg = ys.length - pos
  if (!pos || !neg) { h.b = pos ? 2 : -2; return h }
  for (let s = 0; s < steps; s++) {
    const g = new Float32Array(h.w.length)
    let gb = 0, loss = 0
    xs.forEach((x, i) => {
      const p = score(h, x), k = 0.5 / (ys[i] ? pos : neg), e = (p - ys[i]) * k
      loss -= k * Math.log(Math.max(1e-7, ys[i] ? p : 1 - p))
      for (let j = 0; j < g.length; j++) g[j] += e * x[j]
      gb += e
    })
    for (let j = 0; j < g.length; j++) h.w[j] -= 6 * (g[j] + 0.002 * h.w[j])
    h.b -= 6 * gb
    onStep?.(h, loss)
  }
  return h
}

/** Mulberry32: the round and the test come from one number, so a link can repeat them. */
export function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export function deal(labels: number[], seed: number) {
  const r = rng(seed), mix = (a: number[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  const yes = mix(labels.flatMap((l, i) => l ? [i] : [])), no = mix(labels.flatMap((l, i) => l ? [] : [i]))
  return { test: mix([...yes.splice(0, 5), ...no.splice(0, 5)]), play: mix([...yes, ...no]) }
}

/** A round as a short code: pack, seed, and one letter per answer (y, n, or s for skipped). */
export const encode = (pack: string, seed: number, answers: (0 | 1 | null)[]) => `${pack}.${seed.toString(36)}.${answers.map(a => a === null ? 's' : a ? 'y' : 'n').join('')}`
export function decode(code: string) {
  const m = code.match(/^(scam|mood|rude)\.([0-9a-z]{1,7})\.([yns]{1,30})$/)
  return m && { pack: m[1], seed: parseInt(m[2], 36), answers: [...m[3]].map(c => c === 's' ? null : c === 'y' ? 1 : 0) as (0 | 1 | null)[] }
}
