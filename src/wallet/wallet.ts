/**
 * Knows one thing about a wallet: its public address.
 * Nothing in this folder asks for a signature, a payment, a private key or a recovery phrase.
 */
import { useSyncExternalStore } from 'react'
import { isAddress } from '../check/read'
import { SITE } from '../config'

type Provider = { request: (a: { method: string; params?: unknown }) => Promise<any>; on?: (e: string, f: (x: any) => void) => void; removeListener?: (e: string, f: (x: any) => void) => void }
export type Found = { id: string; name: string; icon: string; provider: Provider }
export type How = 'browser' | 'phone' | 'look'
export type WalletState = { address: string | null; how: How | null; name: string; found: Found[]; asking: boolean }

const KEY = 'jl-wallet'
let state: WalletState = { address: null, how: null, name: '', found: [], asking: false }
const subs = new Set<() => void>()
const set = (p: Partial<WalletState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useWallet = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => state)
export const walletState = () => state
export const ask = (asking = true) => set({ asking })
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
export const isRobinhood = (f: Found) => /robinhood/i.test(f.name + ' ' + f.id)

/** A private key, or a list of recovery words. Neither belongs in any box on any site. */
export function isSecret(text: string) {
  const t = text.trim(), words = t.split(/\s+/)
  return /^(0x)?[0-9a-fA-F]{64}$/.test(t) || ([12, 15, 18, 21, 24].includes(words.length) && words.every(w => /^[a-z]{3,8}$/.test(w)))
}
export const SECRET = 'That looks like a private key or a recovery phrase. It was not kept or sent. Never type it on any website, this one included. If you have ever pasted it somewhere, move your funds to a new wallet.'

function keep(address: string, how: How, name: string, id = '') {
  localStorage.setItem(KEY, JSON.stringify({ address, how, name, id }))
  set({ address, how, name })
}
function drop() { localStorage.removeItem(KEY); set({ address: null, how: null, name: '' }) }

let bound: { p: Provider; f: (l: any) => void } | null = null
function unbind() { if (bound) bound.p.removeListener?.('accountsChanged', bound.f); bound = null }
function bind(w: Found) {
  unbind()
  const f = (l: any) => { const a = first(l); if (a) keep(a, 'browser', w.name, w.id); else { unbind(); drop() } }
  w.provider.on?.('accountsChanged', f)
  bound = { p: w.provider, f }
}
const first = (l: unknown): string | null => Array.isArray(l) ? l.find(x => typeof x === 'string' && isAddress(x)) ?? null : null

/** Wallets announce themselves (EIP-6963). One that does not, such as a wallet's own browser on a phone, is found the old way. */
function add(f: Found) { if (!state.found.some(x => x.id === f.id)) set({ found: [...state.found, f].sort((a, b) => Number(isRobinhood(b)) - Number(isRobinhood(a))) }) }
function old() { const p = (window as any).ethereum as Provider | undefined; if (p?.request && !state.found.length) add({ id: 'injected', name: 'The wallet in this browser', icon: '', provider: p }) }

export function setupWallet() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } })()
  // Opens again without a question only if the wallet itself still allows it.
  const again = async (w: Found) => {
    if (saved?.how !== 'browser' || saved.id !== w.id || state.address) return
    const a = first(await w.provider.request({ method: 'eth_accounts' }).catch(() => []))
    if (a) { bind(w); keep(a, 'browser', w.name, w.id) }
  }
  addEventListener('eip6963:announceProvider', e => {
    const { info, provider } = (e as CustomEvent).detail ?? {}
    if (!provider?.request || typeof info?.name !== 'string') return
    const w = { id: String(info.rdns || info.uuid), name: info.name.slice(0, 40), icon: /^data:image\//.test(info.icon) ? info.icon : '', provider }
    add(w); again(w)
  })
  dispatchEvent(new Event('eip6963:requestProvider'))
  setTimeout(() => { old(); const w = state.found.find(x => x.id === 'injected'); if (w) again(w) }, 400)
  if (saved?.how === 'look' && isAddress(saved.address)) set({ address: saved.address, how: 'look', name: '' })
  if (saved?.how === 'phone' && SITE.walletConnect) import('./phone').then(p => p.restore()).then(r => { if (r) keep(r.address, 'phone', r.name); else drop() }).catch(() => {})
}

export async function connect(w: Found) {
  try {
    const a = first(await w.provider.request({ method: 'eth_requestAccounts' }))
    if (!a) throw new Error('The wallet did not share an address.')
    bind(w); keep(a, 'browser', w.name, w.id); ask(false)
  } catch (e: any) {
    if (e?.code === 4001) throw new Error('You closed the request, so nothing was shared.')
    if (e?.code === -32002) throw new Error('Your wallet is already asking. Open it and answer there.')
    throw new Error(e?.message || 'The wallet did not answer.')
  }
}

/** Shows a code for the phone, then waits for the wallet to answer. */
export async function connectPhone(onCode: (uri: string) => void) {
  const p = await import('./phone'), r = await p.pair(onCode)
  keep(r.address, 'phone', r.name); ask(false)
}
export const phoneGone = () => { if (state.how === 'phone') drop() }

/** Follows a public address without any wallet. */
export function look(address: string) {
  const a = address.trim()
  if (isSecret(a)) throw new Error(SECRET)
  if (!isAddress(a)) throw new Error('That is not an address. It starts with 0x and has 42 characters.')
  unbind(); keep(a, 'look', ''); ask(false)
}

export async function disconnect() {
  const how = state.how, p = bound?.p
  unbind(); drop()
  if (how === 'browser') await p?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }).catch(() => {})
  if (how === 'phone') await import('./phone').then(x => x.leave()).catch(() => {})
}
