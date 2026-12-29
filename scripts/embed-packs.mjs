/** Turns the game's messages into vectors once, so a round starts without any download. */
import { writeFileSync } from 'node:fs'
import { pipeline } from '@huggingface/transformers'
import { build } from 'vite'
const out = await build({ logLevel: 'error', configFile: false, build: { write: false, lib: { entry: 'src/game/packs.ts', formats: ['es'] } } })
const { PACKS } = await import('data:text/javascript;base64,' + Buffer.from([out].flat()[0].output[0].code).toString('base64'))
const enc = await pipeline('feature-extraction', 'Xenova/e5-small-v2', { dtype: 'q8', device: 'cpu' })
const res = {}
for (const p of PACKS) {
  // One at a time: padding a batch makes the 8-bit encoder noticeably worse.
  const all = []
  for (const [text] of p.items) all.push(...(await enc('query: ' + text, { pooling: 'mean', normalize: true })).data)
  res[p.id] = Buffer.from(Int8Array.from(all, v => Math.max(-127, Math.min(127, Math.round(v * 400)))).buffer).toString('base64')
}
writeFileSync('src/game/vectors.json', JSON.stringify(res))
console.log(Object.entries(res).map(([k, v]) => `${k}: ${v.length} characters`).join('\n'))
