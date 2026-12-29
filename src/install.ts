type Ask = Event & { prompt: () => Promise<unknown> }
let held: Ask | null = null
const subs = new Set<(a: Ask | null) => void>()
export const installer = () => held
export const onInstaller = (f: (a: Ask | null) => void) => { subs.add(f); return () => { subs.delete(f) } }
export function setup() {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); held = e as Ask; subs.forEach(f => f(held)) })
  addEventListener('appinstalled', () => { held = null; subs.forEach(f => f(null)) })
  if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
