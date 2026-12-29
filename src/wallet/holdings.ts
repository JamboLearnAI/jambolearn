/** What a public address holds, read from the public explorer. A thing that could not be read is null, never zero. */
import { CHAINS, get, type ChainId } from '../check/read'

export type Token = { address: string; name: string; symbol: string; amount: number; price: number | null; value: number | null; counted: boolean; advert: boolean }
export type Move = { hash: string; when: number; what: string; way: 'in' | 'out' | 'self'; other: string; eth: number; ok: boolean }
export type Day = { date: string; v: number }
export type Holdings = { chain: ChainId; address: string; used: boolean; eth: number; ethPrice: number | null; tokens: Token[] | null; more: boolean; total: number | null; sent: number | null; days: Day[] | null; moves: Move[] | null; at: number }
export type ChainNow = { chain: ChainId; ethPrice: number | null; gas: number | null; block: number | null; blockMs: number | null; days: Day[] | null; at: number }

const num = (v: unknown): number | null => { const n = v === null || v === undefined || v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null }
/** Many tokens sent to strangers carry a web address in their name, to lure people to it. */
export const isAdvert = (t: string) => /https?:|www\.|t\.me|\.(com|io|xyz|org|net|app|fi|gg|site|top|vip|cc|me|claims?)\b|\b(claim|visit|airdrop|reward)\b/i.test(t)
/** Below this much trade in a day, a listed price says little about what a sale would bring. */
export const THIN = 1000

export function tokenOf(i: any): Token | null {
  const t = i?.token
  if (!t?.address_hash || (t.type && t.type !== 'ERC-20')) return null
  const amount = (num(i.value) ?? 0) / 10 ** (num(t.decimals) ?? 0), price = num(t.exchange_rate), name = String(t.name ?? 'No name').slice(0, 60), symbol = String(t.symbol ?? '?').slice(0, 16), advert = isAdvert(name + ' ' + symbol)
  const value = price === null ? null : amount * price
  return { address: t.address_hash, name, symbol, amount, price, value, advert, counted: value !== null && !advert && !t.ui_multiplier && t.reputation !== 'scam' && (num(t.volume_24h) ?? 0) >= THIN }
}
export function moveOf(i: any, me: string): Move {
  const from = String(i.from?.hash ?? '').toLowerCase(), to = String(i.to?.hash ?? '').toLowerCase(), m = me.toLowerCase(), way = from === m && to === m ? 'self' : from === m ? 'out' : 'in'
  const kinds: string[] = i.transaction_types ?? [], raw = i.method && !/^0x/.test(i.method) ? String(i.method).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase() : ''
  return { hash: i.hash, when: Date.parse(i.timestamp) || 0, way, other: (way === 'out' ? i.to?.hash : i.from?.hash) ?? '', eth: (num(i.value) ?? 0) / 1e18, ok: i.status !== 'error', what: (raw || (kinds.includes('contract_creation') ? 'new contract' : kinds.includes('coin_transfer') ? way === 'in' ? 'received ETH' : 'sent ETH' : 'contract call')).slice(0, 32) }
}
export function assembleHoldings(chain: ChainId, address: string, a: any, tokens: any, days: any, count: any, tx: any, ethPrice: number | null): Holdings {
  const eth = (num(a?.coin_balance) ?? 0) / 1e18, price = num(a?.exchange_rate) ?? ethPrice
  const list: Token[] | null = tokens?.items ? tokens.items.map(tokenOf).filter(Boolean).sort((x: Token, y: Token) => Number(y.counted) - Number(x.counted) || (y.value ?? -1) - (x.value ?? -1)) : null
  const sent = num(count?.transactions_count)
  return {
    chain, address, eth, ethPrice: price, tokens: list, more: !!tokens?.next_page_params, sent, at: Date.now(),
    used: !!a && (a.coin_balance !== null || a.has_token_transfers || a.has_tokens || (sent ?? 0) > 0),
    total: price === null || !list ? null : eth * price + list.reduce((s, t) => s + (t.counted ? t.value! : 0), 0),
    days: Array.isArray(days?.items) ? days.items.map((d: any) => ({ date: d.date, v: (num(d.value) ?? 0) / 1e18 })) : null,
    moves: Array.isArray(tx?.items) ? tx.items.slice(0, 8).map((i: any) => moveOf(i, address)) : null,
  }
}

const base = (c: ChainId) => CHAINS.find(x => x.id === c)!.base + '/api/v2'
const soft = (url: string) => get(url, AbortSignal.timeout(20000)).catch(() => null)
/** Robinhood Chain, Base and Ethereum all use ETH, and not every explorer lists its price. */
const price = async () => num((await soft(base('robinhood') + '/stats'))?.coin_price)

export async function readHoldings(chain: ChainId, address: string): Promise<Holdings> {
  const u = `${base(chain)}/addresses/${address}`
  const wait = get(u, AbortSignal.timeout(20000)).catch((e: any) => { throw e.name === 'TimeoutError' || e.name === 'TypeError' ? new Error('The explorer could not be reached. Check your connection and try again.') : e })
  const [a, tokens, days, count, tx, eth] = await Promise.all([wait, soft(u + '/tokens?type=ERC-20'), soft(u + '/coin-balance-history-by-day'), soft(u + '/counters'), soft(u + '/transactions'), price()])
  return assembleHoldings(chain, address, a, tokens, days, count, tx, eth)
}
export async function readChain(chain: ChainId = 'robinhood'): Promise<ChainNow> {
  const [s, c] = await Promise.all([soft(base(chain) + '/stats'), soft(base(chain) + '/stats/charts/transactions')])
  if (!s) throw new Error('The explorer could not be reached. Check your connection and try again.')
  return { chain, ethPrice: num(s.coin_price), gas: num(s.gas_prices?.average), block: num(s.total_blocks), blockMs: num(s.average_block_time), at: Date.now(), days: Array.isArray(c?.chart_data) ? c.chart_data.slice(0, 30).reverse().map((d: any) => ({ date: d.date, v: num(d.transactions_count) ?? 0 })) : null }
}

export const usd = (v: number) => v > 0 && v < 0.01 ? 'under $0.01' : v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v >= 1000 ? 0 : 2 })
export const amt = (v: number) => v === 0 ? '0' : v < 0.0001 ? '<0.0001' : v >= 1e6 ? v.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 }) : v.toLocaleString('en', { maximumFractionDigits: v >= 100 ? 0 : 4 })
