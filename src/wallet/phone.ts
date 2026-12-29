/** Pairs with a wallet on a phone through WalletConnect. It asks for the address and for no permission to sign or send. */
import { SignClient } from '@walletconnect/sign-client'
import { SITE } from '../config'
import { isAddress } from '../check/read'
import { phoneGone } from './wallet'

const relay = import.meta.env.DEV ? (globalThis as any).__JL_RELAY as string | undefined : undefined
let made: Promise<InstanceType<typeof SignClient>> | null = null
function client() {
  return (made ??= SignClient.init({
    projectId: SITE.walletConnect || 'local', ...(relay ? { relayUrl: relay } : {}), telemetryEnabled: false,
    metadata: { name: SITE.name, description: 'Reads your public address. Never asks for a signature.', url: location.origin, icons: [location.origin + '/icon.png'] },
  }).then(c => { c.on('session_delete', phoneGone); c.on('session_expire', phoneGone); return c }).catch(e => { made = null; throw e }))
}
/** 'eip155:4663:0xabc…' to '0xabc…' */
export const addressOf = (accounts: string[] = []) => accounts.map(a => a.split(':')[2]).find(a => a && isAddress(a)) ?? null
type Session = { topic: string; namespaces: Record<string, { accounts: string[] }>; peer: { metadata: { name: string } } }
const read = (s: Session) => { const address = addressOf(s.namespaces.eip155?.accounts); return address ? { address, name: s.peer.metadata.name.slice(0, 40) || 'Your phone' } : null }

type Shared = { address: string; name: string }
let waiting: { uri: string; hear: ((uri: string) => void)[]; done: Promise<Shared> } | null = null
/** One code at a time: asking again while one is open gives the same code, because two at once cut each other off. */
export function pair(onCode: (uri: string) => void): Promise<Shared> {
  if (waiting) { if (waiting.uri) onCode(waiting.uri); else waiting.hear.push(onCode); return waiting.done }
  const now = waiting = { uri: '', hear: [onCode], done: null as unknown as Promise<Shared> }
  now.done = start(uri => { now.uri = uri; now.hear.forEach(f => f(uri)) }).finally(() => { waiting = null })
  return now.done
}
async function start(onCode: (uri: string) => void) {
  const c = await client().catch(() => { throw new Error('The connection service could not be reached. Check your connection and try again.') })
  const { uri, approval } = await c.connect({ optionalNamespaces: { eip155: { chains: ['eip155:1', 'eip155:4663', 'eip155:8453'], methods: [], events: ['accountsChanged', 'chainChanged'] } } }).catch(() => { throw new Error('A code could not be made. Check your connection and try again.') })
  if (uri) onCode(uri)
  const s = await approval().catch((e: any) => { throw new Error(/reject|declin/i.test(e?.message) ? 'You declined on your phone, so nothing was shared.' : 'The phone did not answer in time. Try a new code.') }), r = read(s as Session)
  if (!r) throw new Error('The wallet did not share an address.')
  return r
}
export async function restore() { const s = (await client()).session.getAll().at(-1); return s ? read(s as Session) : null }
export async function leave() { const c = await client(); await Promise.all(c.session.getAll().map((s: Session) => c.disconnect({ topic: s.topic, reason: { code: 6000, message: 'User disconnected' } }).catch(() => {}))) }
