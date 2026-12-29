import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import * as tf from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-backend-cpu'
import { parseGguf, readTensor, toHalf, writeTensor } from '../src/engine/gguf'
import { Tokenizer } from '../src/engine/tokenizer'
import { permuteRows } from '../src/engine/llama'

const FILE = process.env.JAMBO_GGUF ?? ''
const has = existsSync(FILE)

describe('weights', () => {
  it('moves rotary rows there and back', () => {
    const w = Float32Array.from({ length: 16 * 3 }, (_, i) => i)
    expect(permuteRows(permuteRows(w, 16, 3, 2, false), 16, 3, 2, true)).toEqual(w)
  })
  it('rounds to half floats', () => { expect(toHalf(1)).toBe(0x3c00); expect(toHalf(-2)).toBe(0xc000); expect(toHalf(0)).toBe(0) })
})

describe.skipIf(!has)('against a real model file', () => {
  let g: ReturnType<typeof parseGguf>
  beforeAll(async () => { await tf.setBackend('cpu'); g = parseGguf(new Uint8Array(readFileSync(FILE))) })
  it('survives a write and read of the same weights', () => {
    const n = 'blk.29.attn_q.weight', a = readTensor(g, n), copy = g.bytes.slice()
    writeTensor(g, copy, n, a)
    const b = readTensor({ ...g, bytes: copy }, n)
    let worst = 0
    a.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - b[i]))))
    expect(worst).toBeLessThan(2e-3)
  })
  it('gives the same tokens as the reference tokenizer', async () => {
    const { AutoTokenizer } = await import('@huggingface/transformers')
    const ref = await AutoTokenizer.from_pretrained('HuggingFaceTB/SmolLM2-135M-Instruct')
    const t = Tokenizer.fromMeta(g.meta)
    // Signs like ² are left out: transformers.js counts only 0-9 as digits, the original tokenizer counts every \\p{N}.
    for (const s of ['Hello world', "I'll say it's 2026, isn't it?", '  two  spaces\n\nand lines \t tab', 'Habari za asubuhi! 🐘 éà中文', 'x=12345.67; if(a&&b){return}', 'Jambo ', 'don’t'])
      expect(t.encode(s), s).toEqual(ref.encode(s, { add_special_tokens: false }))
    const msgs = [{ role: 'user' as const, content: 'What is Jambo?' }]
    expect(t.chat(msgs)).toEqual(ref.encode(ref.apply_chat_template(msgs, { tokenize: false, add_generation_prompt: true }) as string, { add_special_tokens: false }))
  })
})
