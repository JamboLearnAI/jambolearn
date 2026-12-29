/** Learns which tokens you would keep from the calls you make on made-up ones. */
import { fit, rng, score, type Head } from '../game/learner'
import type { Report } from './read'
export type Card = { name: string; largest: number; top10: number; deployer: number; holders: number; pool: number; verified: boolean }
const A = ['Velvet', 'Paper', 'Quiet', 'Marble', 'Lucky', 'Copper', 'Midnight', 'Sunday', 'Plastic', 'Wild'], B = ['Otter', 'Lantern', 'Pickle', 'Harbor', 'Comet', 'Biscuit', 'Ladder', 'Pigeon', 'Teapot', 'Thunder']
export function deck(n: number, seed: number): Card[] {
  const r = rng(seed)
  return Array.from({ length: n }, () => { const bad = r(), largest = 0.5 + bad * r() * 32, top10 = Math.min(92, largest + 5 + bad * r() * 55 + r() * 12); return { name: `${A[Math.floor(r() * 10)]} ${B[Math.floor(r() * 10)]}`, largest, top10, deployer: r() < 0.45 ? 0 : r() * bad * 28, holders: Math.round(15 + 10 ** (1 + r() * 3.2)), pool: 1 + r() * 32, verified: r() < 0.72 } })
}
const vec = (c: Omit<Card, 'name'>) => Float32Array.from([Math.sqrt(c.largest / 100), Math.sqrt(c.top10 / 100), Math.sqrt(c.deployer / 100), Math.log10(Math.max(1, c.holders)) / 5, Math.sqrt(c.pool / 100), c.verified ? 1 : 0].map((v, i) => (v - [0.3, 0.55, 0.15, 0.55, 0.38, 0.6][i]) * 1.6))
export const NAMES = ['a big largest wallet', 'a heavy top ten', 'a deployer who still holds', 'many holders', 'a large pool', 'published code']
export const learn = (cards: Card[], calls: number[]): Head => fit(cards.slice(0, calls.length).map(vec), calls, 250)
export const guess = (h: Head, c: Omit<Card, 'name'>) => score(h, vec(c))
export const fromReport = (r: Report) => r.largest === null || r.top10 === null ? null : ({ largest: r.largest, top10: r.top10, deployer: r.deployerShare ?? 0, holders: r.holders ?? 0, pool: r.by.pool, verified: !!r.verified })
/** The two things your calls lean on most. */
export const taste = (h: Head) => [...h.w].map((w, i) => ({ w, i })).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).slice(0, 2).filter(x => Math.abs(x.w) > 0.25).map(x => `${x.w > 0 ? 'like' : 'avoid'} ${NAMES[x.i]}`)
