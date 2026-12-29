// Reads the real model once and writes the numbers the course shows. JAMBO_GGUF=file node scripts/course-data.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'vite'
globalThis.require = createRequire(import.meta.url)
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, ssr: { noExternal: [/@tensorflow/] }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const { parseGguf, readTensor } = await v.ssrLoadModule('/src/engine/gguf.ts'), { Tokenizer } = await v.ssrLoadModule('/src/engine/tokenizer.ts'), { Llama } = await v.ssrLoadModule('/src/engine/llama.ts')
const tf = await v.ssrLoadModule('@tensorflow/tfjs-core'); await v.ssrLoadModule('@tensorflow/tfjs-backend-cpu'); await tf.setBackend('cpu')
const g = parseGguf(new Uint8Array(readFileSync(process.env.JAMBO_GGUF))), t = Tokenizer.fromMeta(g.meta), D = 576
mkdirSync('src/learn', { recursive: true })
writeFileSync('public/words.json', JSON.stringify({ tokens: g.meta['tokenizer.ggml.tokens'], merges: g.meta['tokenizer.ggml.merges'], special: [...g.meta['tokenizer.ggml.token_type']].flatMap((x, i) => (x === 3 ? [i] : [])) }))
const e = readTensor(g, 'token_embd.weight'), n = e.length / D, len = new Float32Array(n)
for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++) s += e[i * D + k] ** 2; len[i] = Math.sqrt(s) || 1 }
const near = {}
for (const w of [' cat', ' king', ' coffee', ' Paris', ' happy', ' guitar', ' Monday', ' money', ' snow']) {
  const ids = t.encode(w); if (ids.length !== 1) { console.log('skipped', w, ids); continue }
  const a = ids[0], all = []
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++) s += e[i * D + k] * e[a * D + k]; all.push([i, s / len[i] / len[a]]) }
  const seen = new Set([w.trim().toLowerCase(), w.trim().toLowerCase() + 's']), out = []
  for (const [i, s] of all.sort((x, y) => y[1] - x[1])) { const x = t.decode([i]).trim(); if (x.length < 2 || seen.has(x.toLowerCase())) continue; seen.add(x.toLowerCase()); out.push([x, +s.toFixed(2)]); if (out.length === 7) break }
  near[w.trim()] = out; console.log(w, out.map(x => x.join(' ')).join(', '))
}
const m = new Llama(g); await m.load(() => {})
const next = []
for (const p of ['The capital of France is', 'Once upon a', 'For breakfast I had', 'The best thing about summer is', 'An elephant never']) {
  const all = tf.tidy(() => { const l = m.logits(t.encode(p)); return l }), d = await all.data(), T = d.length / n, last = d.slice((T - 1) * n)
  let mx = -1e9; for (const x of last) mx = Math.max(mx, x); let z = 0; for (const x of last) z += Math.exp(x - mx)
  const top = [...last].map((x, i) => [i, x]).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([i, x]) => [t.decode([i]), +x.toFixed(2), +(Math.exp(x - mx) / z).toFixed(4)])
  next.push({ prompt: p, top }); console.log(p, top.map(x => `${x[0]} ${x[2]}`).join(' |'))
}
writeFileSync('src/learn/data.json', JSON.stringify({ near, next }))
await v.close(); process.exit(0)
