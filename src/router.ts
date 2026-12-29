import { createContext, useContext, useSyncExternalStore } from 'react'
const read = () => location.hash.replace(/^#\/?/, '')
const sub = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }
/** What the address bar says. */
export const useAddress = () => useSyncExternalStore(sub, read)
export function split(raw: string) {
  const [path, query = ''] = raw.split('?'), [page = '', ...rest] = path.split('/')
  return { page, rest, query: new URLSearchParams(query) }
}
/** While one page gives way to the next, the old one keeps its own address. */
export const Address = createContext<string | null>(null)
export function useRoute() { const now = useAddress(); return split(useContext(Address) ?? now) }
export const go = (to: string) => { location.hash = '#/' + to }
