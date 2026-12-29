import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_RULES, assemble, classify, get, isAddress, judge, squares } from '../src/check/read'
import { deck, guess, learn } from '../src/check/eye'
const A = '0x' + '1'.repeat(40), DEV = '0x' + '2'.repeat(40), h = (hash: string, value: string, o: any = {}) => ({ address: { hash, name: null, ...o }, value, is_burn_address: false })
const token = { name: 'Test', symbol: 'T', total_supply: '1000', decimals: '0', holders_count: '4' }
const list = [h('0x' + '3'.repeat(40), '400', { is_contract: true, name: 'UniswapV3Pool' }), h(DEV, '100'), h('0x' + '4'.repeat(40), '50'), { ...h('0x000000000000000000000000000000000000dEaD', '200'), is_burn_address: true }]
describe('token check', () => {
  it('keeps pools and burned tokens out of the wallets', () => {
    const r = assemble('base', A, token, list, false, { creator_address_hash: DEV, is_verified: false }, { is_contract: false })
    expect(r.by).toMatchObject({ pool: 40, deployer: 10, wallet: 5, burn: 20, rest: 25 }); expect(r.largest).toBe(10); expect(r.top10).toBe(15); expect(r.deployerShare).toBe(10)
    expect(judge(r, DEFAULT_RULES).map(l => l.state)).toEqual(['flag', 'ok', 'flag', 'flag', 'flag'])
  })
  it('says unknown instead of zero when it could not read', () => {
    const r = assemble('base', A, { ...token, holders_count: null }, [], false, null, null)
    expect(judge(r, DEFAULT_RULES).map(l => l.state)).toEqual(['unknown', 'unknown', 'unknown', 'unknown', 'unknown'])
    const more = assemble('base', A, token, list.slice(0, 1), true, { creator_address_hash: DEV }, null)
    expect(more.deployerShare).toBeNull()
  })
  it('knows locks, and always draws a hundred squares', () => {
    expect(classify(h(A, '1', { is_contract: true, name: 'TokenVesting' }), null)).toBe('locked')
    for (const by of [{ pool: 33.3, deployer: 33.3, wallet: 33.4, contract: 0, locked: 0, burn: 0, rest: 0 }, { pool: 0.2, deployer: 0, wallet: 0, contract: 0, locked: 0, burn: 0, rest: 99.8 }]) expect(squares(by)).toHaveLength(100)
    expect(isAddress(A)).toBe(true); expect(isAddress('0x12')).toBe(false)
  })
  it('picks up a taste from a dozen calls', () => {
    let right = 0
    for (let s = 1; s <= 20; s++) { const c = deck(60, s), like = (x: (typeof c)[0]) => x.top10 < 38 ? 1 : 0, head = learn(c, c.slice(0, 12).map(like)); right += c.slice(12).filter(x => (guess(head, x) > 0.5 ? 1 : 0) === like(x)).length / 48 }
    expect(right / 20).toBeGreaterThan(0.78)
  })
})

describe('asking an explorer', () => {
  const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response, no = (status: number) => ({ ok: false, status }) as Response
  const ask = async (answers: (Response | Error)[]) => {
    vi.useFakeTimers(); const f = vi.fn(async () => { const a = answers.shift()!; if (a instanceof Error) throw a; return a }); vi.stubGlobal('fetch', f)
    const p = get('https://example.test', new AbortController().signal).then(v => ({ v }), e => ({ e: e.message as string })); await vi.runAllTimersAsync(); const r = await p; vi.useRealTimers(); vi.unstubAllGlobals(); return { ...r, times: f.mock.calls.length }
  }
  it('tries again when it is turned away', async () => {
    expect(await ask([new TypeError('Failed to fetch'), no(429), ok({ a: 1 })])).toEqual({ v: { a: 1 }, times: 3 })
  })
  it('gives up after three times, and never repeats a clear no', async () => {
    expect(await ask([no(429), no(429), no(429)])).toMatchObject({ e: expect.stringContaining('busy'), times: 3 })
    expect(await ask([no(404)])).toEqual({ v: null, times: 1 }); expect(await ask([no(403)])).toMatchObject({ times: 1 })
  })
})
