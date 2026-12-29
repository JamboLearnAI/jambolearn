import { describe, expect, it } from 'vitest'
import { encodeAbiParameters, zeroAddress, type Address } from 'viem'
import { TOPIC, clean, launchOf, linkOf, poolOf, priceOf, sqrtAt, tradeOf, type Coin } from '../src/pons/chain'
import { candles, gather, volumeOf, type Tape } from '../src/pons/feed'
import { ago, change, pct, short$, tiny } from '../src/pons/parts'
import { parse, complete } from '../src/term/run'

const TOKEN = '0x03F421E18f38cd8b626F7250CEC15C9973A26736' as Address, USDG = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' as Address, ETH = { address: zeroAddress, symbol: 'ETH', decimals: 18 }
const pad = (a: string) => '0x' + a.slice(2).toLowerCase().padStart(64, '0')

describe('prices and pools', () => {
  it('finds the same pools the chain has', () => {
    expect(poolOf(TOKEN, USDG, 0, 200, '0xB496109611aAFb4F4B3792fff19F7bc80e5D65Cc')).toMatch(/^0x[0-9a-f]{64}$/)
    expect(poolOf(TOKEN, USDG, 0, 200, zeroAddress)).toBe(poolOf(TOKEN, USDG, 0, 200, zeroAddress))
    expect(poolOf(TOKEN, USDG, 0, 200, zeroAddress)).not.toBe(poolOf(TOKEN, zeroAddress, 0, 200, zeroAddress))
  })
  it('reads a price from either side of the pool', () => {
    const q = 2n ** 96n
    expect(priceOf(q, true, 18)).toBeCloseTo(1); expect(priceOf(q * 2n, true, 18)).toBeCloseTo(4); expect(priceOf(q * 2n, false, 18)).toBeCloseTo(0.25)
    expect(priceOf(q, true, 6)! / 1e12).toBeCloseTo(1); expect(priceOf(0n, true, 18)).toBeNull()
  })
  it('turns a tick into the same price', () => { for (const t of [-196000, -5000, 0, 5000, 196000]) expect(priceOf(sqrtAt(t), true, 18)! / 1.0001 ** t).toBeCloseTo(1, 4) })
})

describe('launches and trades', () => {
  it('reads a launch of each version', () => {
    const data = encodeAbiParameters([{ type: 'uint256' }, { type: 'uint256' }, { type: 'int24' }], [1n, 2n, -187200])
    expect(launchOf([TOPIC.launch3, pad(TOKEN), pad(USDG), pad(zeroAddress)], data, 5, 6)).toMatchObject({ address: TOKEN.toLowerCase(), version: 3, deployer: USDG.toLowerCase(), startTick: -187200 })
    expect(launchOf([TOPIC.launch2, pad(TOKEN), pad(zeroAddress), pad(USDG)], '0x', 5, 6)).toMatchObject({ version: 2, deployer: USDG.toLowerCase() })
    expect(launchOf(['0x00'], '0x', 5, 6)).toBeNull()
  })
  const swap = (a: bigint, b: bigint) => encodeAbiParameters([{ type: 'int128' }, { type: 'int128' }, { type: 'uint160' }, { type: 'uint128' }, { type: 'int24' }, { type: 'uint24' }], [a, b, 2n ** 96n, 1n, 0, 0])
  it('knows a buy from a sale in a pool', () => {
    // ETH sorts first, so the token is the second amount.
    expect(tradeOf({ address: TOKEN, quote: ETH }, [TOPIC.swap], swap(-(10n ** 18n), 500n * 10n ** 18n), 1, 1, '0xa', '1')).toMatchObject({ side: 'buy', tokens: 500, quote: 1 })
    expect(tradeOf({ address: TOKEN, quote: ETH }, [TOPIC.swap], swap(10n ** 18n, -500n * 10n ** 18n), 1, 1, '0xa', '1')).toMatchObject({ side: 'sell', tokens: 500, quote: 1 })
    expect(tradeOf({ address: TOKEN, quote: ETH }, [TOPIC.swap], swap(10n, 0n), 1, 1, '0xa', '1')).toBeNull()
  })
  it('takes the fee out of a curve price', () => {
    const d = (...v: number[]) => encodeAbiParameters(Array(4).fill({ type: 'uint256' }), v.map(x => BigInt(Math.round(x * 1e6)) * 10n ** 12n))
    expect(tradeOf({ address: TOKEN, quote: ETH }, [TOPIC.buy], d(1, 99, 0.01, 0), 1, 1, '0xa', '1')).toMatchObject({ side: 'buy', price: 0.01 })
    expect(tradeOf({ address: TOKEN, quote: ETH }, [TOPIC.sell], d(100, 0.99, 0.01, 0), 1, 1, '0xa', '1')).toMatchObject({ side: 'sell', price: 0.01 })
  })
})

describe('what was traded', () => {
  const fee = (paid: string, v: number, at: number) => ({ at, topics: [TOPIC.fee, '0x01'], data: encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }, { type: 'uint256' }], [paid as Address, BigInt(Math.round(v * 1e6)) * 10n ** 12n, 0n]) }), coin = { address: TOKEN, quote: ETH, price: 0.001, born: null } as Pick<Coin, 'address' | 'quote' | 'price' | 'born'>
  it('adds fees paid in either currency', () => { const [f] = gather([[3, [fee(zeroAddress, 0.01, 10), fee(TOKEN, 10, 11), fee(zeroAddress, 5, 1)]]], 5); expect(f.list.length).toBe(2); expect(volumeOf(f, coin, 100)).toBeCloseTo(2) })
  it('leaves out the first minute, when Pons takes more', () => { const [f] = gather([[3, [fee(zeroAddress, 0.077, 1_000_005), fee(zeroAddress, 0.01, 1_090_000)]]], 0); expect(volumeOf(f, { ...coin, born: 1_000_000 }, 100)).toBeCloseTo(1) })
  it('gives no number for a fee it cannot place', () => { const [f] = gather([[3, [fee(USDG, 1, 1)]]], 0); expect(volumeOf(f, coin, 100)).toBeNull(); const [g] = gather([[3, [fee(TOKEN, 1, 1)]]], 0); expect(volumeOf(g, { ...coin, price: null }, 100)).toBeNull() })
})

describe('candles', () => {
  const t = (at: number, price: number | null, quote = 1): Tape['trades'][number] => ({ at, price, quote, tokens: 1, side: 'buy', block: at, tx: '0x' + at, id: '0x' + at })
  it('keeps the last price where nothing was traded', () => {
    const { step, list } = candles([t(0, 1), t(1000, 3), t(2000, 2), t(46_000, 4)], 60_000)
    expect(step).toBe(15_000); expect(list.length).toBe(5); expect(list[0]).toMatchObject({ o: 1, h: 3, l: 1, c: 2, v: 3, n: 3 }); expect(list[1]).toMatchObject({ o: 2, c: 2, n: 0, v: 0 }); expect(list[3]).toMatchObject({ o: 2, c: 4, n: 1 })
  })
  it('never makes more than about sixty, and none without a price', () => { for (const h of [0.1, 1, 5, 24, 100]) expect(candles([t(0, 1)], h * 36e5).list.length).toBeLessThanOrEqual(62); expect(candles([t(0, null)], 5).list).toEqual([]) })
})

describe('words from strangers', () => {
  it('drops hidden characters and cuts the length', () => { expect(clean('a\u202Eb\u200Bc\n\nd', 20)).toBe('a b c d'); expect(clean('🐘'.repeat(9), 3)).toBe('🐘🐘🐘'); expect(clean('e' + '\u0301'.repeat(40), 60).length).toBeLessThan(6); expect(clean(null, 5)).toBe('') })
  it('lets only plain web links through', () => {
    expect(linkOf('website', 'javascript:alert(1)')).toBeNull(); expect(linkOf('website', 'data:text/html,x')).toBeNull(); expect(linkOf('website', 'https://bank.com@evil.io')).toBeNull(); expect(linkOf('website', 'not a link')).toBeNull(); expect(linkOf('website', '')).toBeNull()
    expect(linkOf('website', 'jambolearn.com/x')?.url).toBe('https://jambolearn.com/x'); expect(linkOf('twitter', '@pons')?.url).toBe('https://x.com/pons'); expect(linkOf('website', 'https://www.a.io/b')?.host).toBe('a.io')
  })
})

describe('writing numbers', () => {
  it('counts the zeros', () => { expect(tiny(7.54e-9)).toBe('0.0₈754'); expect(tiny(1.5)).toBe('1.5'); expect(tiny(9.9999e-7)).toBe('0.0₅1') })
  it('writes changes, sums and ages', () => { expect(pct(0.01)).toBe('0%'); expect(pct(-12)).toBe('−12%'); expect(pct(1900)).toBe('20×'); expect(change(2, 1)).toBe(100); expect(change(2, null)).toBeNull(); expect(short$(null)).toBe('not known'); expect(short$(7_600)).toBe('$7.6K'); expect(ago(0, 125_000)).toBe('2 min') })
})

describe('the pons command', () => {
  it('is told apart from a question', () => { for (const x of ['pons', 'pons busy', 'pons new', 'pons read 0x1', 'pons 0xabc', 'pons read']) expect(parse(x).cmd, x).toBe('pons'); for (const x of ['pons is what?', 'pons token launch']) expect(parse(x).cmd, x).toBe('ask'); expect(complete('pons b')).toBe('pons busy ') })
})
