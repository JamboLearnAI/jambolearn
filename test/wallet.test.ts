import { describe, expect, it } from 'vitest'
import { amt, assembleHoldings, isAdvert, moveOf, tokenOf, usd } from '../src/wallet/holdings'
import { isSecret } from '../src/wallet/wallet'
import { complete, parse, refuse } from '../src/term/run'
import { ticks } from '../src/ui/charts'

const ME = '0x' + 'a'.repeat(40), YOU = '0x' + 'b'.repeat(40)
const tok = (o: any = {}, value = '5000000') => ({ value, token: { address_hash: '0x' + '1'.repeat(40), name: 'Dollar', symbol: 'USD', decimals: '6', exchange_rate: '1.0', volume_24h: '90000', type: 'ERC-20', reputation: 'ok', ...o } })

describe('wallet', () => {
  it('counts only tokens with a price and a market', () => {
    expect(tokenOf(tok())).toMatchObject({ amount: 5, value: 5, counted: true })
    for (const o of [{ exchange_rate: null }, { volume_24h: '0.0' }, { volume_24h: null }, { name: 'Visit usd-claim.com' }, { reputation: 'scam' }, { ui_multiplier: '2' }]) expect(tokenOf(tok(o))!.counted).toBe(false)
    expect(tokenOf(tok({ type: 'ERC-721' }))).toBeNull()
  })
  it('knows adverts from names', () => {
    for (const t of ['$500 at t.me/abc', 'Claim rewards', 'usdt-bonus.xyz', 'www.free']) expect(isAdvert(t)).toBe(true)
    for (const t of ['Global Dollar USDG', 'Tesla (Ondo Tokenized Stock) TSLAON', 'Wrapped Ether', 'Compound COMP']) expect(isAdvert(t)).toBe(false)
  })
  it('adds up what it could read, and says null for the rest', () => {
    const a = { coin_balance: '2000000000000000000', exchange_rate: '1500', has_tokens: true }
    const h = assembleHoldings('robinhood', ME, a, { items: [tok(), tok({ volume_24h: '1', exchange_rate: '1000000' })] }, { items: [{ date: '2026-12-01', value: '1000000000000000000' }] }, { transactions_count: '3' }, { items: [{ hash: '0x1', from: { hash: ME }, to: { hash: YOU }, value: '500000000000000000', timestamp: '2026-12-01T00:00:00Z', status: 'ok', transaction_types: ['coin_transfer'], method: null }] }, null)
    expect(h.total).toBe(3005); expect(h.sent).toBe(3); expect(h.days![0].v).toBe(1); expect(h.moves![0]).toMatchObject({ way: 'out', other: YOU, eth: 0.5, what: 'sent ETH', ok: true }); expect(h.used).toBe(true)
    const none = assembleHoldings('base', ME, a && { ...a, exchange_rate: null }, null, null, null, null, null)
    expect([none.total, none.tokens, none.days, none.sent, none.moves]).toEqual([null, null, null, null, null]); expect(none.eth).toBe(2)
    expect(assembleHoldings('base', ME, { coin_balance: null, exchange_rate: '1' }, { items: [] }, null, null, null, null)).toMatchObject({ used: false, total: 0 })
  })
  it('tells received from sent', () => {
    const me = '0x' + 'a'.repeat(40), you = '0x' + 'b'.repeat(40), tx = (from: string, to: string) => ({ hash: '0x1', from: { hash: from }, to: { hash: to }, value: '1000000000000000000', transaction_types: ['coin_transfer'], timestamp: '2026-12-01T00:00:00Z' })
    expect(moveOf(tx(you, me), me)).toMatchObject({ way: 'in', what: 'received ETH', eth: 1, other: you })
    expect(moveOf(tx(me, you), me)).toMatchObject({ way: 'out', what: 'sent ETH', other: you })
  })
  it('turns away keys and recovery phrases', () => {
    const phrase = 'abandon ability able about above absent absorb abstract absurd abuse access accident'
    expect(isSecret('0x' + 'f'.repeat(64))).toBe(true); expect(isSecret('f'.repeat(64))).toBe(true); expect(isSecret(phrase)).toBe(true); expect(isSecret(ME)).toBe(false)
    expect(isSecret('write me a short poem about the sea and the rain at night')).toBe(false)
    for (const t of [phrase, 'wallet ' + phrase, 'wallet 0x' + 'f'.repeat(64), 'ask is this fine: ' + 'e'.repeat(64)]) expect(refuse(t)).toBeTruthy()
    expect(refuse('wallet ' + ME)).toBeNull(); expect(refuse('teach What is Jambo? => A small elephant.')).toBeNull()
  })
  it('writes money and amounts plainly', () => { expect(usd(0.004)).toBe('under $0.01'); expect(usd(1234.5)).toBe('$1,235'); expect(amt(0.00001)).toBe('<0.0001'); expect(amt(0)).toBe('0') })
})
describe('terminal', () => {
  it('tells commands from questions', () => {
    expect(parse('check ' + ME)).toEqual({ cmd: 'check', rest: ME }); expect(parse('/help')).toEqual({ cmd: 'help', rest: '' }); expect(parse('use 2').cmd).toBe('use')
    for (const t of ['What is Jambo?', 'help me write a poem', 'check my spelling', 'use fewer words', 'open the window', 'new ideas for dinner', 'balance of power', 'chain of events', 'wallet ideas', 'model trains']) expect(parse(t)).toEqual({ cmd: 'ask', rest: t })
    expect(parse('  ').cmd).toBe('')
  })
  it('finishes a word only when one fits', () => { expect(complete('les')).toBe('lessons '); expect(complete('m')).toBe('m'); expect(complete('open da')).toBe('open dashboard '); expect(complete('balance e')).toBe('balance ethereum '); expect(complete('what')).toBe('what') })
})
describe('charts', () => { it('uses round numbers inside the range', () => { for (const [a, b] of [[0, 9.2e6], [0.31, 0.325], [0, 1], [5, 5]]) { const t = ticks(a, b); expect(t.length).toBeGreaterThan(0); expect(t.length).toBeLessThan(5); t.forEach(v => { expect(v).toBeGreaterThanOrEqual(a - 1e-9); expect(v).toBeLessThanOrEqual(b + 1e-6 * Math.abs(b) + 1) }) } }) })
