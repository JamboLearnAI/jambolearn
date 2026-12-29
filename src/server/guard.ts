/** Small shared pieces for the functions on the server. Keys are read here from the environment and never sent on. */
import { getCache, ipAddress } from '@vercel/functions'
import { createHash, timingSafeEqual } from 'node:crypto'

// Kept by Vercel between calls. On a machine without it, this memory is used instead.
const local = new Map<string, { v: unknown; until: number }>()
const cache = () => { try { return getCache({ namespace: 'jl' }) } catch { return null } }
export async function recall<T>(key: string): Promise<T | null> {
  const l = local.get(key); if (l && l.until > Date.now()) return l.v as T
  return (await cache()?.get(key).catch(() => null) ?? null) as T | null
}
export async function keep(key: string, v: unknown, seconds: number) {
  if (local.size > 500) for (const [k, x] of local) if (x.until < Date.now() || local.size > 500) local.delete(k)
  local.set(key, { v, until: Date.now() + seconds * 1000 })
  await cache()?.set(key, v, { ttl: seconds }).catch(() => {})
}
/** Counts one use. False when the limit for this stretch of time is reached. */
export async function count(name: string, max: number, seconds: number): Promise<boolean> {
  // Several copies of this function can run at once, so the shared number counts as well as this one's own.
  const n = await used(name, seconds)
  if (n >= max) return false
  await keep(slot(name, seconds), n + 1, seconds)
  return true
}
const slot = (name: string, seconds: number) => `${name}:${Math.floor(Date.now() / 1000 / seconds)}`
/** How often something was counted in this stretch of time. */
export const used = async (name: string, seconds: number) => { const key = slot(name, seconds); return Math.max(Number(local.get(key)?.v ?? 0), Number(await cache()?.get(key).catch(() => 0) ?? 0)) }
/** Stands in for the visitor's address, which itself is not stored. */
export const who = (r: Request) => createHash('sha256').update('jl' + (ipAddress(r) ?? 'local') + new Date().toISOString().slice(0, 10)).digest('hex').slice(0, 16)
/** Only this site's own pages may call. */
export const ours = (r: Request) => { const o = r.headers.get('origin'), s = r.headers.get('sec-fetch-site'); try { return (!s || s === 'same-origin') && !!o && new URL(o).host === (r.headers.get('x-forwarded-host') ?? r.headers.get('host')) } catch { return false } }
export const same = (a: string, b: string) => { const h = (s: string) => createHash('sha256').update(s).digest(); return timingSafeEqual(h(a), h(b)) }
export const reply = (v: unknown, status = 200, cacheFor = 0) => Response.json(v, { status, headers: { 'cache-control': cacheFor ? `public, s-maxage=${cacheFor}, stale-while-revalidate=${cacheFor}` : 'no-store' } })
export const no = (error: string, status = 400) => reply({ error }, status)
/** Reads a small JSON body, or nothing. */
export async function body(r: Request, max: number): Promise<Record<string, unknown> | null> {
  if (Number(r.headers.get('content-length') ?? 0) > max) return null
  try { const t = await r.text(); if (t.length > max) return null; const v = JSON.parse(t); return v && typeof v === 'object' && !Array.isArray(v) ? v : null } catch { return null }
}
