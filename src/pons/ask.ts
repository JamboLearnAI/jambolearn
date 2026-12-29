/** Asks this site's own server. The keys for Claude and Pons are there and never reach the page. */
export type Reading = { headline: string; claims: string; points: { tone: 'watch' | 'fine' | 'neutral'; fact: string; meaning: string }[]; unknown: string[]; at: number }
export type Status = { open: boolean; gas: number | null; waiting: number | null; quotes: { address: string; symbol: string; name: string }[] }
async function call(path: string, body?: unknown): Promise<any> {
  const r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(65_000) } : { signal: AbortSignal.timeout(20_000) }).catch(() => { throw new Error('The site’s server could not be reached. Check your connection and try again.') })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j) throw new Error(j?.error ?? 'The site’s server did not answer. Try again in a moment.')
  return j
}
export const askClaude = (address: string, seen: Record<string, number | null>): Promise<Reading> => call('read', { address, seen })
export const ponsStatus = (): Promise<Status> => call('pons')
export const desk = (b: Record<string, unknown>) => call('desk', b)
