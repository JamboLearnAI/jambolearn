/** Reads a token from a public Blockscout explorer. Nothing here signs or sends. */
export const CHAINS = [
  { id: 'robinhood', name: 'Robinhood Chain', base: 'https://robinhoodchain.blockscout.com' },
  { id: 'base', name: 'Base', base: 'https://base.blockscout.com' },
  { id: 'ethereum', name: 'Ethereum', base: 'https://eth.blockscout.com' },
] as const
export type ChainId = (typeof CHAINS)[number]['id']
export type Kind = 'deployer' | 'wallet' | 'contract' | 'pool' | 'locked' | 'burn' | 'rest'
export const KINDS: Record<Kind, { name: string; color: string }> = {
  deployer: { name: 'the deployer', color: '#f58aa0' }, wallet: { name: 'large wallets', color: '#e4e4e1' }, contract: { name: 'contracts', color: '#b49af0' }, pool: { name: 'pools', color: '#7f9bf0' },
  locked: { name: 'locks and vesting', color: '#8fd9a8' }, burn: { name: 'burned', color: '#46474e' }, rest: { name: 'everyone else', color: '#85868e' },
}
export type Holder = { address: string; label: string; kind: Kind; share: number }
export type Report = {
  chain: ChainId; address: string; name: string; symbol: string; supply: number; holders: number | null; holderList: Holder[]; by: Record<Kind, number>
  largest: number | null; top10: number | null; deployer: string | null; deployerShare: number | null; deployerIsContract: boolean | null; verified: boolean | null; complete: boolean; at: number
}

const POOL = /pool|pair|uniswap|amm|swap|liquidity|curve|balancer|aerodrome/i, LOCK = /lock|vest|escrow|timelock/i
const ratio = (a: bigint, b: bigint) => b > 0n ? Number((a * 1_000_000n) / b) / 10_000 : 0
export const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s.trim())

export function classify(h: any, creator: string | null): Kind {
  const a = h.address ?? {}, hash = String(a.hash ?? '').toLowerCase(), tags = [a.name, ...(a.implementations ?? []).map((i: any) => i.name), ...(a.metadata?.tags ?? []).map((t: any) => t.name)].filter(Boolean).join(' ')
  if (h.is_burn_address || /^0x0{40}$/.test(hash) || /^0x0{36}dead$/.test(hash)) return 'burn'
  if (creator && hash === creator.toLowerCase()) return 'deployer'
  if (a.is_contract) return LOCK.test(tags) ? 'locked' : POOL.test(tags) ? 'pool' : 'contract'
  return 'wallet'
}

/** Turns the explorer's answers into shares of the total supply. */
export function assemble(chain: ChainId, address: string, token: any, list: any[], more: boolean, addr: any, creatorInfo: any): Report {
  const total = BigInt(token.total_supply ?? '0'), creator: string | null = addr?.creator_address_hash ?? null
  const holderList: Holder[] = list.map(h => ({ address: h.address.hash, label: h.address.name ?? h.address.metadata?.tags?.[0]?.name ?? '', kind: classify(h, creator), share: ratio(BigInt(h.value), total) })).sort((a, b) => b.share - a.share)
  const by = Object.fromEntries(Object.keys(KINDS).map(k => [k, 0])) as Record<Kind, number>
  holderList.forEach(h => (by[h.kind] += h.share))
  by.rest = Math.max(0, 100 - holderList.reduce((s, h) => s + h.share, 0))
  const people = holderList.filter(h => h.kind === 'wallet' || h.kind === 'deployer'), dep = holderList.find(h => h.kind === 'deployer'), count = Number(token.holders_count ?? NaN)
  return {
    chain, address, name: token.name ?? 'No name', symbol: token.symbol ?? '?', supply: Number(total) / 10 ** Number(token.decimals ?? 0), holders: Number.isFinite(count) ? count : null, holderList, by,
    largest: list.length ? people[0]?.share ?? 0 : null, top10: list.length ? people.slice(0, 10).reduce((s, h) => s + h.share, 0) : null,
    deployer: creator, deployerIsContract: creatorInfo?.is_contract ?? null, deployerShare: !creator || !list.length ? null : dep ? dep.share : more ? Math.min(holderList.at(-1)!.share, 100) === 0 ? 0 : null : 0,
    verified: addr?.is_verified ?? null, complete: !more, at: Date.now(),
  }
}

const WAITS = [900, 2600]
/** One read from a public explorer. They turn people away for a moment when they are busy, so it asks up to three times. */
export async function get(url: string, signal: AbortSignal) {
  for (let i = 0; ; i++) {
    const again = i < WAITS.length && globalThis.navigator?.onLine !== false, wait = () => new Promise(r => setTimeout(r, WAITS[i]))
    let r: Response
    // A refusal without the right headers reaches a browser as a TypeError, the same as no connection.
    try { r = await fetch(url, { signal, referrerPolicy: 'no-referrer' }) } catch (e: any) { if (e.name !== 'TypeError' || !again || signal.aborted) throw e; await wait(); signal.throwIfAborted(); continue }
    if (r.status === 404 || r.status === 422) return null
    if ((r.status === 429 || r.status >= 500) && again) { await wait(); signal.throwIfAborted(); continue }
    if (r.status === 429) throw new Error('The explorer is busy. Wait a few seconds and try again.')
    if (!r.ok) throw new Error(`The explorer answered with an error (${r.status}). Try again in a moment.`)
    return r.json()
  }
}
export async function readToken(chain: ChainId, address: string): Promise<Report> {
  const base = CHAINS.find(c => c.id === chain)!.base + '/api/v2', a = address.trim(), signal = AbortSignal.timeout(20000)
  try {
    const [token, holders, addr] = await Promise.all([get(`${base}/tokens/${a}`, signal), get(`${base}/tokens/${a}/holders`, signal), get(`${base}/addresses/${a}`, signal)])
    if (!token?.total_supply) throw new Error(`No token at this address on ${CHAINS.find(c => c.id === chain)!.name}. Is it on another network?`)
    const creator = addr?.creator_address_hash
    const [info, held] = creator ? await Promise.all([get(`${base}/addresses/${creator}`, signal).catch(() => null), get(`${base}/addresses/${creator}/tokens?type=ERC-20`, signal).catch(() => null)]) : [null, null]
    const r = assemble(chain, a, token, holders?.items ?? [], !!holders?.next_page_params, addr, info)
    // Past the fifty largest holders, ask for the deployer's own balance instead of guessing.
    if (r.deployerShare === null && held) { const own = held.items?.find((t: any) => (t.token?.address_hash ?? '').toLowerCase() === a.toLowerCase()); if (own) r.deployerShare = ratio(BigInt(own.value), BigInt(token.total_supply)); else if (!held.next_page_params) r.deployerShare = 0 }
    return r
  } catch (e: any) { if (e.name === 'TimeoutError' || e.name === 'TypeError') throw new Error('The explorer could not be reached. Check your connection and try again.'); throw e }
}

/** A hundred squares that always add up to a hundred. */
export function squares(by: Record<Kind, number>): Kind[] {
  const keys = Object.keys(KINDS) as Kind[], raw = keys.map(k => Math.max(0, by[k])), sum = raw.reduce((a, b) => a + b, 0) || 1, exact = raw.map(v => (v / sum) * 100), n = exact.map(Math.floor)
  let left = 100 - n.reduce((a, b) => a + b, 0)
  exact.map((v, i) => [v - n[i], i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) n[i]++ })
  return keys.flatMap((k, i) => Array<Kind>(n[i]).fill(k))
}

export type Rules = { largest: number; top10: number; deployer: number; holders: number; verified: boolean }
export const DEFAULT_RULES: Rules = { largest: 5, top10: 30, deployer: 5, holders: 200, verified: true }
export type Line = { id: keyof Rules; name: string; value: string; state: 'ok' | 'flag' | 'unknown' }
const pc = (v: number) => v === 0 ? '0%' : v < 0.1 ? 'under 0.1%' : `${v.toFixed(v < 10 ? 1 : 0)}%`
export function judge(r: Report, k: Rules): Line[] {
  const st = (v: number | null, good: (x: number) => boolean) => v === null ? 'unknown' as const : good(v) ? 'ok' as const : 'flag' as const
  return [
    { id: 'largest', name: 'Largest wallet', value: r.largest === null ? 'could not be read' : pc(r.largest), state: st(r.largest, v => v <= k.largest) },
    { id: 'top10', name: 'Ten largest wallets', value: r.top10 === null ? 'could not be read' : pc(r.top10), state: st(r.top10, v => v <= k.top10) },
    { id: 'deployer', name: 'Deployer still holds', value: r.deployerShare === null ? 'could not be read' : pc(r.deployerShare) + (r.deployerIsContract ? ', made by a contract such as a launchpad' : ''), state: st(r.deployerShare, v => v <= k.deployer) },
    { id: 'holders', name: 'Holders', value: r.holders === null ? 'could not be read' : r.holders.toLocaleString('en'), state: st(r.holders, v => v >= k.holders) },
    { id: 'verified', name: 'Source code', value: r.verified === null ? 'could not be read' : r.verified ? 'published and verified' : 'not published', state: r.verified === null ? 'unknown' : r.verified || !k.verified ? 'ok' : 'flag' },
  ]
}
