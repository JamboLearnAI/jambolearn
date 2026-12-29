/** Lists and histories, which only an explorer keeps. The visitor's own browser asks Blockscout for them. */
import { createPublicClient, http, zeroAddress, type Address, type Hex } from 'viem'
import { assemble, get, type Report } from '../check/read'
import { NODES, PONS, POOLS, TOPIC, chain, launchOf, node, readCoins, readPools, tradeOf, type Coin, type Launch, type Quote, type Trade } from './chain'

const BASE = 'https://robinhoodchain.blockscout.com', V2 = BASE + '/api/v2'
const time = (ms = 20000) => AbortSignal.timeout(ms)
const reach = (e: any): never => { throw e?.name === 'TimeoutError' || e?.name === 'TypeError' ? new Error('The explorer could not be reached. Check your connection and try again.') : e }
type Log = { topics: (string | null)[]; data: Hex; at: number; block: number; tx: string; index: string }
const fromV2 = (l: any): Log => ({ topics: l.topics, data: l.data, at: Date.parse(l.block_timestamp), block: l.block_number, tx: l.transaction_hash, index: String(l.index) })

/** Pages of one contract's log, newest first. */
async function pages(address: Address, topic: Hex, n: number): Promise<{ logs: Log[]; more: boolean }> {
  const logs: Log[] = []; let q = `topic=${topic}`
  for (let i = 0; i < n; i++) {
    const r = await get(`${V2}/addresses/${address}/logs?${q}`, time()).catch(e => { if (logs.length) return null; throw e })
    if (!r) return { logs, more: true }
    logs.push(...(r.items ?? []).filter((l: any) => l.topics?.[0] === topic).map(fromV2))
    if (!r.next_page_params) return { logs, more: false }
    q = new URLSearchParams(Object.entries(r.next_page_params).map(([k, v]) => [k, String(v)])).toString()
  }
  return { logs, more: true }
}

export type Row = Coin & { at: number; block: number; /** launches by the same wallet within this list */ same: number }
/** The newest launches of both versions, down to the moment that both lists reach. */
export async function newest(): Promise<{ rows: Row[]; since: number }> {
  const [a, b] = await Promise.all([pages(PONS[3].factory, TOPIC.launch3, 1), pages(PONS[2].factory, TOPIC.launch2, 1)]).catch(reach)
  const floor = Math.max(...[a, b].map(x => x.more && x.logs.length ? x.logs.at(-1)!.at : 0)), list = [...a.logs, ...b.logs].filter(l => l.at >= floor).map(l => launchOf(l.topics, l.data, l.at, l.block)).filter((l): l is Launch => !!l).sort((x, y) => y.at - x.at || y.block - x.block)
  return { rows: await rowsOf(list), since: floor || list.at(-1)?.at || Date.now() }
}
async function rowsOf(list: Launch[]): Promise<Row[]> {
  const by = new Map<string, number>(), at = new Map(list.map(l => [l.address, l]))
  list.forEach(l => by.set(l.deployer, (by.get(l.deployer) ?? 0) + 1))
  return (await readCoins(list)).map(c => { const l = at.get(c.address)!; return { ...c, at: l.at, block: l.block, same: by.get(l.deployer) ?? 1 } })
}

export type Busy = Coin & { trades: number; volume: number }
/** Tokens ranked by what was traded lately. Every trade in a Pons pool leaves a fee on the hook, and the fee is a fixed share of the trade. */
export async function busiest(): Promise<{ rows: Busy[]; since: number }> {
  const [a, b] = await Promise.all([pages(PONS[3].hook, TOPIC.fee, 5), pages(PONS[2].hook, TOPIC.fee, 5)]).catch(reach)
  // Both contracts are compared over the same stretch of time, the shorter of the two.
  const since = Math.max(...[a, b].map(x => x.more && x.logs.length ? x.logs.at(-1)!.at : 0)) || Date.now() - 36e5, list = gather([[3, a.logs], [2, b.logs]], since)
  const info = await readPools(list), found = list.flatMap((p, i) => info[i] ? [{ ...p, ...info[i]! }] : []), coins = new Map((await readCoins(found.map(t => ({ address: t.token, version: t.version })))).map(c => [c.address.toLowerCase(), c]))
  const usd = await usdOf([...new Map(found.map(f => [f.quote.address.toLowerCase(), f.quote])).values()])
  const rows = found.flatMap(t => { const c = coins.get(t.token.toLowerCase()), volume = c ? volumeOf(t, c, t.feeBps) : null; return c && volume !== null ? [{ ...c, trades: t.list.length, volume }] : [] }), worth = (r: Busy) => (usd.get(r.quote.address.toLowerCase()) ?? 0) * r.volume
  return { since, rows: rows.sort((x, y) => worth(y) - worth(x) || y.trades - x.trades).slice(0, 40) }
}
type Fees = { id: Hex; version: 2 | 3; list: { at: number; paid: string; v: bigint }[] }
/** Sorts the fees by pool, each with the currency it was paid in. */
export function gather(sets: [2 | 3, Pick<Log, 'topics' | 'data' | 'at'>[]][], since: number): Fees[] {
  const pools = new Map<Hex, Fees>()
  for (const [version, logs] of sets) for (const l of logs) if (l.at >= since) {
    const id = l.topics[1] as Hex, p = pools.get(id) ?? { id, version, list: [] }
    p.list.push({ at: l.at, paid: '0x' + l.data.slice(26, 66).toLowerCase(), v: BigInt('0x' + l.data.slice(66, 130)) }); pools.set(id, p)
  }
  return [...pools.values()]
}
/** A fee is paid in the quote asset or in the token itself, whichever side of the trade was left open. Both are turned into the quote asset.
 *  Right after a launch Pons takes a far larger share to slow down bots, so the first minute would count for too much and is left out. */
export function volumeOf(f: Pick<Fees, 'list'>, c: Pick<Coin, 'address' | 'quote' | 'price' | 'born'>, feeBps: number): number | null {
  let sum = 0
  for (const { at, paid, v } of f.list) {
    if (c.born && at < c.born + 60_000) continue
    if (paid === c.quote.address.toLowerCase()) sum += Number(v) / 10 ** c.quote.decimals
    else if (paid === c.address.toLowerCase() && c.price !== null) sum += (Number(v) / 1e18) * c.price
    else return null
  }
  return sum * (10000 / feeBps)
}

const prices = new Map<string, { v: number | null; at: number }>()
/** Dollar prices of the assets tokens are paired with. An unknown price stays null and is never guessed. */
export async function usdOf(list: Quote[]): Promise<Map<string, number | null>> {
  await Promise.all(list.map(async q => {
    const k = q.address.toLowerCase(), old = prices.get(k)
    if (old && Date.now() - old.at < 60_000) return
    const r = await get(k === zeroAddress ? `${V2}/stats` : `${V2}/tokens/${q.address}`, time()).catch(() => null), v = Number(k === zeroAddress ? r?.coin_price : r?.exchange_rate)
    prices.set(k, { v: v > 0 ? v : old?.v ?? null, at: Date.now() })
  }))
  return new Map(list.map(q => [q.address.toLowerCase(), prices.get(q.address.toLowerCase())?.v ?? null]))
}

export type Tape = { trades: Trade[]; since: number; /** why there is no price history, if there is none */ gap?: string }
const DAY = 785_000, tapes = new Map<string, Tape>()
const byAge = (t: Trade[]) => [...new Map(t.map(x => [x.id, x])).values()].sort((a, b) => a.at - b.at || a.block - b.block || Number(a.id.split('-').at(-1)) - Number(b.id.split('-').at(-1)))
async function swaps(c: Coin, from: number): Promise<Log[]> {
  const r = await get(`${BASE}/api?module=logs&action=getLogs&fromBlock=${Math.max(0, Math.floor(from))}&toBlock=latest&address=${POOLS}&topic0=${TOPIC.swap}&topic1=${c.pool}&topic0_1_opr=and`, time(30000))
  return (Array.isArray(r?.result) ? r.result : []).map((l: any) => ({ topics: l.topics, data: l.data, at: parseInt(l.timeStamp) * 1000, block: parseInt(l.blockNumber), tx: l.transactionHash, index: String(parseInt(l.logIndex) || 0) }))
}
/** The last day of trades, or fewer when there were more than a thousand. */
export async function tape(c: Coin, head: number): Promise<Tape> {
  const key = c.address.toLowerCase(), kept = tapes.get(key)
  if (kept) return kept
  let logs: Log[], since = Date.now() - 864e5, gap: string | undefined
  try {
    if (c.stage === 'pool') {
      let from = head - DAY; logs = await swaps(c, from)
      // The explorer hands out the oldest thousand. For a busy token, ask again for the newest ones.
      for (let i = 0; i < 2 && logs.length >= 1000; i++) { const span = logs.at(-1)!.block - logs[0].block || 1; from = Math.max(from + 1, head - Math.floor((span / logs.length) * 850)); const next = await swaps(c, from); if (!next.length) break; logs = next; since = next[0].at }
    } else {
      const [b, s] = await Promise.all([pages(c.curve!, TOPIC.buy, 3), pages(c.curve!, TOPIC.sell, 3)]), floor = Math.max(...[b, s].map(x => x.more && x.logs.length ? x.logs.at(-1)!.at : 0))
      logs = [...b.logs, ...s.logs].filter(l => l.at >= Math.max(floor, since)); since = Math.max(floor, since)
    }
  } catch (e: any) {
    if (c.stage !== 'pool') return reach(e)
    // The history has its own small hourly limit per visitor. The plain list of transfers does not.
    const r = await get(`${V2}/tokens/${c.address}/transfers`, time()).catch(reach), pool = POOLS.toLowerCase()
    const trades = (r?.items ?? []).flatMap((i: any): Trade[] => { const from = i.from?.hash?.toLowerCase(), to = i.to?.hash?.toLowerCase(); return from === pool || to === pool ? [{ at: Date.parse(i.timestamp), block: i.block_number, tx: i.transaction_hash, id: `${i.transaction_hash}-${i.log_index}`, side: from === pool ? 'buy' : 'sell', tokens: Number(i.total?.value ?? 0) / 1e18, quote: NaN, price: null }] : [] })
    return { trades: byAge(trades), since: trades.at(-1)?.at ?? Date.now(), gap: 'The explorer gives each visitor about ten price histories an hour, and yours are used up. Here are the latest trades without their prices.' }
  }
  const t = { trades: byAge(logs.map(l => tradeOf(c, l.topics, l.data, l.at, l.block, l.tx, l.index)).filter((x): x is Trade => !!x)), since: Math.max(since, c.born ?? 0), gap }
  tapes.set(key, t)
  return t
}
// The first node only hands out the last few seconds of trades. The other goes back a thousand blocks, about two minutes, but counts its visitors.
const [near, far] = [NODES[0], NODES[2]].map(u => createPublicClient({ chain, transport: http(u, { timeout: 9000, retryCount: 0 }) }))
export const headBlock = async () => Number(await node.getBlockNumber({ cacheTime: 0 }))
/** Trades since the last look. The gap is null when too much time has passed to fill it. */
export async function fresh(c: Coin, after: number): Promise<{ trades: Trade[]; head: number } | null> {
  const head = await headBlock()
  if (head <= after) return { trades: [], head: after }
  if (head - after > 990) return null
  const curve = c.stage !== 'pool', want = { address: curve ? c.curve! : POOLS, fromBlock: BigInt(after + 1), toBlock: BigInt(head), ...(curve ? {} : { event: SWAP, args: { id: c.pool } }) } as any, logs = await (head - after <= 90 ? near.getLogs(want).catch(() => far.getLogs(want)) : far.getLogs(want)) as any[], now = Date.now()
  const add = logs.map(l => tradeOf(c, l.topics, l.data, l.blockTimestamp ? Number(l.blockTimestamp) * 1000 : now - (head - Number(l.blockNumber)) * 110, Number(l.blockNumber), l.transactionHash, String(l.logIndex))).filter((x): x is Trade => !!x), old = tapes.get(c.address.toLowerCase())
  if (old && add.length) tapes.set(c.address.toLowerCase(), { ...old, trades: byAge([...old.trades, ...add]) })
  return { trades: add, head }
}
const SWAP = { type: 'event', name: 'Swap', inputs: [['id', 'bytes32', true], ['sender', 'address', true], ['amount0', 'int128', false], ['amount1', 'int128', false], ['sqrtPriceX96', 'uint160', false], ['liquidity', 'uint128', false], ['tick', 'int24', false], ['fee', 'uint24', false]].map(([name, type, indexed]) => ({ name, type, indexed })) } as const

/** Who holds it, with the wallet that really launched it as the deployer and the curve counted as a pool. */
export async function holdersOf(c: Coin): Promise<Report> {
  const u = `${V2}/tokens/${c.address}`, [t, h, a] = await Promise.all([get(u, time()), get(u + '/holders', time()), get(`${V2}/addresses/${c.address}`, time()).catch(() => null)]).catch(reach)
  if (!t?.total_supply) throw new Error('The explorer has not listed this token yet. Try again in a minute.')
  const items = (h?.items ?? []).map((i: any) => c.curve && i.address?.hash?.toLowerCase() === c.curve.toLowerCase() ? { ...i, address: { ...i.address, is_contract: true, name: 'Pons curve' } } : i)
  return assemble('robinhood', c.address, { ...t, name: c.name, symbol: c.symbol, decimals: t.decimals ?? '18' }, items, !!h?.next_page_params, { creator_address_hash: c.deployer, is_verified: a?.is_verified ?? null }, { is_contract: false })
}

export type Candle = { at: number; o: number; h: number; l: number; c: number; v: number; n: number }
const STEPS = [15, 60, 300, 900, 3600].map(s => s * 1000)
/** Trades gathered into at most sixty even steps of time. A step without a trade keeps the last price. */
export function candles(trades: Trade[], now: number): { step: number; list: Candle[] } {
  const t = trades.filter(x => x.price !== null && x.price > 0)
  if (!t.length) return { step: 0, list: [] }
  const step = STEPS.find(s => (now - t[0].at) / s <= 60) ?? Math.ceil((now - t[0].at) / 60 / 36e5) * 36e5, list: Candle[] = []; let i = 0, last = t[0].price!
  for (let at = Math.floor(t[0].at / step) * step; at <= now; at += step) {
    const k: Candle = { at, o: last, h: last, l: last, c: last, v: 0, n: 0 }
    for (; i < t.length && t[i].at < at + step; i++) { const p = t[i].price!; k.h = Math.max(k.h, p); k.l = Math.min(k.l, p); k.c = p; k.v += t[i].quote; k.n++ }
    last = k.c; list.push(k)
  }
  return { step, list }
}
