/** The official Pons Launch API, docs.ponsfamily.com/launch-api. */
const BASE = () => process.env.PONS_API_BASE || 'https://launchapi.ponsfamily.com/v1'
export type Answer = { status: number; json: any }
export async function pons(path: string, o: { key?: string; method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Answer> {
  const r = await fetch(BASE() + path, { method: o.method ?? 'GET', signal: AbortSignal.timeout(45_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; node)', ...(o.key ? { authorization: `Bearer ${o.key}` } : {}), ...(o.body ? { 'content-type': 'application/json' } : {}), ...o.headers }, body: o.body ? JSON.stringify(o.body) : undefined })
  return { status: r.status, json: await r.json().catch(() => null) }
}
