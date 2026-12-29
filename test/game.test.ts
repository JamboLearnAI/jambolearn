import { describe, expect, it } from 'vitest'
import { PACKS } from '../src/game/packs'
import vectors from '../src/game/vectors.json'
import { deal, decode, encode, fit, score, unpack } from '../src/game/learner'

describe('the game', () => {
  it('keeps the test out of the round and repeats from a link', () => {
    const labels = PACKS[0].items.map(i => i[1])
    const a = deal(labels, 77), b = deal(labels, 77)
    expect(a).toEqual(b)
    expect(a.test.filter(i => a.play.includes(i))).toEqual([])
    expect(a.test).toHaveLength(10)
    expect(decode(encode('scam', 77, [1, 0, null]))).toEqual({ pack: 'scam', seed: 77, answers: [1, 0, null] })
    expect(decode('scam.zz.<script>')).toBeNull()
  })
  it('really learns: twelve honest answers beat guessing on unseen messages', () => {
    for (const p of PACKS) {
      const x = unpack((vectors as Record<string, string>)[p.id]), y = p.items.map(i => i[1])
      const run = (flip: boolean) => { let right = 0; for (let s = 0; s < 60; s++) { const d = deal(y, s), ids = d.play.slice(0, 12), h = fit(ids.map(i => x[i]), ids.map(i => flip ? 1 - y[i] : y[i]), 120); right += d.test.filter(i => (score(h, x[i]) > 0.5 ? 1 : 0) === y[i]).length } return right / 600 }
      const good = run(false), bad = run(true)
      console.log(p.id, 'honest', good.toFixed(3), 'reversed', bad.toFixed(3))
      expect(good).toBeGreaterThan(0.68)
      expect(bad).toBeLessThan(0.35)
    }
  })
})
