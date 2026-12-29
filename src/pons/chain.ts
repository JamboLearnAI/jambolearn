/** Reads tokens launched with Pons straight from their contracts. Shared by the page and the server. Nothing here signs or sends. */
import { createPublicClient, decodeAbiParameters, defineChain, encodeAbiParameters, fallback, http, keccak256, parseAbi, zeroAddress, type Address, type Hex } from 'viem'

export const NODES = ['https://robinhood-rpc.publicnode.com', 'https://robinhood.drpc.org', 'https://4663.rpc.thirdweb.com']
export const chain = defineChain({ id: 4663, name: 'Robinhood Chain', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: NODES } }, contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } } })
export const node = createPublicClient({ chain, transport: fallback(NODES.map(u => http(u, { timeout: 9000, retryCount: 1 }))) })

/** From docs.ponsfamily.com. Tokens of the older Pons contracts still trade, so both are read. */
export const PONS = {
  3: { factory: '0x134216dE473810945cD63d6c874e7a5c42E64ced', hook: '0xB496109611aAFb4F4B3792fff19F7bc80e5D65Cc' },
  2: { factory: '0x7eD598BcEf8bd9Edd8C97A195C6d13f40801EC7e', hook: '0xE5e702641Ea86F4ae6cC3cDaeD2B886f976Be044' },
} as const satisfies Record<number, { factory: Address; hook: Address }>
export const POOLS: Address = '0x8366a39CC670B4001A1121B8F6A443A643e40951'
const VIEW: Address = '0xF3334192D15450CdD385c8B70e03f9A6bD9E673b'
export const TOPIC = {
  launch3: '0x842c5bda411a0e2bd89d5c6ff6127908991b5ace838b8ffea29341800846f331', launch2: '0x8d4aad4953d0ca700d468f3753aa14432d1b35b43ec6409f051fb6aa43a89607',
  swap: '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f', fee: '0xc532c43b3423e14ef72748f1c8291238829ca0af8ba9b67975ad1483485a4b4d',
  buy: '0xec36bf571f136799e8dc0b0b8bea4b04d8bd3d43de838aab0d5fc21d4cbfc455', sell: '0x8113d738abdcb6b38357e9d53a54a7157861a09031b453651f0fe7fe151f59df',
} as const satisfies Record<string, Hex>

const ABI = parseAbi([
  'struct Launched { address token; address curve; address deployer; address creatorFeeRecipient; address pairToken; uint256 graduationThreshold; uint24 poolFee; int24 tickSpacing; uint16 creatorTaxBps; bool buybackEnabled; uint8 phase; uint256 sweptQuote; uint256 sweptTokens; uint256 sweptAt; bool exists; }',
  'struct Socials { string twitter; string telegram; string discord; string website; string farcaster; }',
  'function getLaunchedToken(address token) view returns (Launched)', 'function hookOf(address token) view returns (address)',
  'function getTokenInfo() view returns (address tokenDeployer, string tokenLogo, string tokenDescription, Socials tokenSocials)',
  'function name() view returns (string)', 'function symbol() view returns (string)', 'function decimals() view returns (uint8)', 'function totalSupply() view returns (uint256)', 'function balanceOf(address owner) view returns (uint256)',
  'function getSlot0(bytes32 id) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)',
  'function getReserves() view returns (uint256 quote, uint256 token)', 'function realQuoteReserve() view returns (uint256)',
])

export type Quote = { address: Address; symbol: string; decimals: number }
export type Link = { name: string; url: string; host: string }
export type Coin = {
  address: Address; version: 2 | 3; name: string; symbol: string; about: string; links: Link[]; deployer: Address; feeTo: Address; quote: Quote; tax: number; buyback: boolean
  /** On a curve until enough was raised, in a pool afterwards. Version 3 tokens start in a pool. */
  stage: 'curve' | 'moving' | 'pool'; progress: number | null; curve: Address | null; hook: Address; pool: Hex
  /** In the quote asset, for one token. Null when it could not be read. */
  price: number | null; open: number | null; supply: number; born: number | null
}
export type Launch = { address: Address; version: 2 | 3; deployer: Address; at: number; block: number; startTick?: number }

/** Names and descriptions are written by strangers: no hidden or direction-changing characters, no stacks of accents, a fixed length. */
export const clean = (s: unknown, max: number) => [...String(s ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}]/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, max).join('')
const HANDLE: Record<string, string> = { twitter: 'https://x.com/', telegram: 'https://t.me/', farcaster: 'https://farcaster.xyz/' }, CALL: Record<string, string> = { twitter: 'X', telegram: 'Telegram', discord: 'Discord', website: 'Website', farcaster: 'Farcaster' }
/** Only plain web links get through. The address it really leads to is always shown next to it. */
export function linkOf(kind: string, raw: unknown): Link | null {
  let t = clean(raw, 300).replace(/\s/g, '')
  if (!t) return null
  if (HANDLE[kind] && /^@?\w{2,40}$/.test(t)) t = HANDLE[kind] + t.replace('@', '')
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(t) && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(t)) t = 'https://' + t
  try { const u = new URL(t); return /^https?:$/.test(u.protocol) && !u.username && !u.password && u.hostname.includes('.') ? { name: CALL[kind], url: u.href, host: u.hostname.replace(/^www\./, '') } : null } catch { return null }
}

/** The pool's price is a root of raw token1 per raw token0. This turns it into quote per whole token. */
export function priceOf(sqrt: bigint, tokenFirst: boolean, quoteDecimals: number, tokenDecimals = 18): number | null {
  if (sqrt <= 0n) return null
  const r = Number(sqrt) / 2 ** 96, p = r * r, scale = 10 ** (tokenDecimals - quoteDecimals)
  return tokenFirst ? p * scale : (1 / p) * scale
}
export const sqrtAt = (tick: number) => BigInt(Math.round(1.0001 ** (tick / 2) * 2 ** 48)) * 2n ** 48n
export const tokenFirst = (token: Address, quote: Address) => BigInt(token) < BigInt(quote)
export function poolOf(token: Address, quote: Address, fee: number, spacing: number, hook: Address): Hex {
  const [a, b] = tokenFirst(token, quote) ? [token, quote] : [quote, token]
  return keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }], [a, b, fee, spacing, hook]))
}

const quotes = new Map<string, Quote>([[zeroAddress, { address: zeroAddress, symbol: 'ETH', decimals: 18 }]])
const many = (contracts: any[]) => node.multicall({ contracts, allowFailure: true, batchSize: 24_000 }) as Promise<{ status: 'success' | 'failure'; result?: any }[]>
async function learnQuotes(list: Address[]) {
  const need = [...new Set(list.map(a => a.toLowerCase()))].filter(a => !quotes.has(a)) as Address[]
  if (!need.length) return
  const r = await many(need.flatMap(address => [{ address, abi: ABI, functionName: 'symbol' }, { address, abi: ABI, functionName: 'decimals' }]))
  need.forEach((address, i) => { if (r[i * 2 + 1].status === 'success') quotes.set(address, { address, symbol: clean(r[i * 2].result, 12) || '?', decimals: Number(r[i * 2 + 1].result) }) })
}

/** Everything the contracts say about these tokens. A token Pons does not know is left out. */
export async function readCoins(list: (Pick<Launch, 'address' | 'version'> & Partial<Launch>)[]): Promise<Coin[]> {
  if (!list.length) return []
  const N = 6, a = await many(list.flatMap(l => { const f = PONS[l.version].factory, t = { address: l.address, abi: ABI }; return [
    { address: f, abi: ABI, functionName: 'getLaunchedToken', args: [l.address] }, { ...t, functionName: 'name' }, { ...t, functionName: 'symbol' }, { ...t, functionName: 'totalSupply' }, { ...t, functionName: 'getTokenInfo' },
    // Each version 3 token stays on the hook it was launched with.
    l.version === 3 ? { address: f, abi: ABI, functionName: 'hookOf', args: [l.address] } : { ...t, functionName: 'decimals' }] }))
  const got = list.map((l, i) => ({ l, r: a.slice(i * N, i * N + N) })).filter(x => x.r[0].status === 'success' && x.r[0].result.exists)
  await learnQuotes(got.map(x => x.r[0].result.pairToken))
  const base = got.flatMap(({ l, r }) => {
    const x = r[0].result, quote = quotes.get(x.pairToken.toLowerCase()), hook: Address = l.version === 3 && r[5].status === 'success' ? r[5].result : PONS[l.version].hook
    return quote ? [{ l, r, x, quote, hook, pool: poolOf(l.address, x.pairToken, x.poolFee, x.tickSpacing, hook), curve: x.curve === zeroAddress ? null : x.curve as Address }] : []
  })
  const b = await many(base.flatMap(k => [{ address: VIEW, abi: ABI, functionName: 'getSlot0', args: [k.pool] }, ...(k.curve ? [{ address: k.curve, abi: ABI, functionName: 'getReserves' }, { address: k.curve, abi: ABI, functionName: 'realQuoteReserve' }] : [])]))
  let at = 0
  return base.map(({ l, r, x, quote, hook, pool, curve }) => {
    const slot = b[at++], res = curve ? b[at++] : null, real = curve ? b[at++] : null, first = tokenFirst(l.address, quote.address), info = r[4].status === 'success' ? r[4].result : null
    const stage: Coin['stage'] = x.phase === 2 ? 'pool' : x.phase === 1 ? 'moving' : 'curve', supply = r[3].status === 'success' ? Number(r[3].result) / 1e18 : 0, scale = 10 ** (18 - quote.decimals)
    let price: number | null = null, open: number | null = null, progress: number | null = null
    if (stage === 'pool') { if (slot.status === 'success') price = priceOf(slot.result[0], first, quote.decimals); if (l.startTick !== undefined) open = priceOf(sqrtAt(l.startTick), first, quote.decimals) }
    else if (stage === 'curve' && res?.status === 'success' && real?.status === 'success' && res.result[1] > 0n) {
      const [q, t] = res.result as [bigint, bigint]
      price = (Number(q) / Number(t)) * scale; open = supply ? (Number(q - real.result) / (supply * 1e18)) * scale : null
      progress = x.graduationThreshold > 0n ? Math.min(1, Number(real.result) / Number(x.graduationThreshold)) : null
    }
    return {
      address: l.address, version: l.version, name: clean(r[1].result, 48) || 'No name', symbol: clean(r[2].result, 16) || '?', about: clean(info?.[2], 600), links: Object.keys(CALL).map(k => linkOf(k, info?.[3]?.[k])).filter(k => !!k),
      deployer: x.deployer, feeTo: x.creatorFeeRecipient, quote, tax: x.creatorTaxBps / 100, buyback: x.buybackEnabled, stage, progress, curve, hook, pool, price, open, supply, born: l.at ?? (l.version === 3 && x.sweptAt ? Number(x.sweptAt) * 1000 : null),
    }
  })
}
/** Looks for a token in both versions of Pons. */
export async function readCoin(address: Address): Promise<Coin | null> {
  const r = await many(([3, 2] as const).map(v => ({ address: PONS[v].factory, abi: ABI, functionName: 'getLaunchedToken', args: [address] })))
  if (r.every(x => x.status === 'failure')) throw new Error('Robinhood Chain could not be reached. Try again in a moment.')
  const i = r.findIndex(x => x.status === 'success' && x.result.exists)
  return i < 0 ? null : (await readCoins([{ address, version: i ? 2 : 3 }]))[0] ?? null
}

/** Who launched it: what that wallet still holds, and how much it has done before. */
export type Maker = { holds: number | null; inPool: number | null; sent: number | null; eth: number | null }
export async function readMaker(c: Coin): Promise<Maker> {
  const t = { address: c.address, abi: ABI, functionName: 'balanceOf' }, share = (r: { status: string; result?: any }) => r.status === 'success' && c.supply ? (Number(r.result) / 1e18 / c.supply) * 100 : null
  const [b, sent, eth] = await Promise.all([many([{ ...t, args: [c.deployer] }, { ...t, args: [c.stage === 'pool' ? POOLS : c.curve ?? POOLS] }]), node.getTransactionCount({ address: c.deployer }).catch(() => null), node.getBalance({ address: c.deployer }).catch(() => null)])
  return { holds: share(b[0]), inPool: share(b[1]), sent, eth: eth === null ? null : Number(eth) / 1e18 }
}

/** Which token a pool belongs to, and the share of each trade its hook keeps. The two hooks lay the record out differently. */
export async function readPools(list: { id: Hex; version: 2 | 3 }[]): Promise<({ token: Address; quote: Quote; feeBps: number } | null)[]> {
  const raw = await node.multicall({ allowFailure: true, batchSize: 24_000, contracts: list.map(p => ({ address: PONS[p.version].hook, abi: LONG, functionName: 'launches', args: [p.id] }) as const) }), recs = raw.map(r => r.status === 'success' ? r.result as readonly bigint[] : null)
  const addr = (v: bigint) => ('0x' + v.toString(16).padStart(40, '0')) as Address
  await learnQuotes(recs.flatMap(r => r?.[0] ? [addr(r[3])] : []))
  return recs.map((r, i) => { const q = r?.[0] ? quotes.get(addr(r[3])) : undefined, bps = r ? Number(r[list[i].version === 3 ? 9 : 10]) : 0; return r && q && bps ? { token: addr(r[2]), quote: q, feeBps: bps } : null })
}
const LONG = [{ type: 'function', name: 'launches', stateMutability: 'view', inputs: [{ name: 'id', type: 'bytes32' }], outputs: Array.from({ length: 13 }, (_, i) => ({ name: 'f' + i, type: 'uint256' })) }] as const

const word = (t: string | null | undefined) => ('0x' + (t ?? '').slice(-40)) as Address
export function launchOf(topics: (string | null)[], data: Hex, at: number, block: number): Launch | null {
  if (topics[0] === TOPIC.launch3) return { address: word(topics[1]), version: 3, deployer: word(topics[2]), at, block, startTick: decodeAbiParameters([{ type: 'uint256' }, { type: 'uint256' }, { type: 'int24' }], data)[2] }
  if (topics[0] === TOPIC.launch2) return { address: word(topics[1]), version: 2, deployer: word(topics[3]), at, block }
  return null
}
export type Trade = { at: number; block: number; tx: string; id: string; side: 'buy' | 'sell'; tokens: number; quote: number; price: number | null }
/** One trade, from a pool or from a curve. In a pool the numbers are what the trader gained and gave. */
export function tradeOf(c: Pick<Coin, 'address' | 'quote'>, topics: (string | null)[], data: Hex, at: number, block: number, tx: string, index: string): Trade | null {
  const D = 10 ** c.quote.decimals, id = `${tx}-${index}`
  if (topics[0] === TOPIC.swap) {
    const [a, b, sqrt] = decodeAbiParameters([{ type: 'int128' }, { type: 'int128' }, { type: 'uint160' }], data), first = tokenFirst(c.address, c.quote.address), t = first ? a : b, q = first ? b : a
    return t === 0n ? null : { at, block, tx, id, side: t > 0n ? 'buy' : 'sell', tokens: Math.abs(Number(t)) / 1e18, quote: Math.abs(Number(q)) / D, price: priceOf(sqrt, first, c.quote.decimals) }
  }
  if (topics[0] !== TOPIC.buy && topics[0] !== TOPIC.sell) return null
  const [x, y, fee, tax] = decodeAbiParameters([{ type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }, { type: 'uint256' }], data), buy = topics[0] === TOPIC.buy
  const tokens = Number(buy ? y : x) / 1e18, quote = Number(buy ? x : y) / D, cut = Number(fee + tax) / D
  return tokens ? { at, block, tx, id, side: buy ? 'buy' : 'sell', tokens, quote, price: Math.max(0, buy ? quote - cut : quote + cut) / tokens } : null
}
