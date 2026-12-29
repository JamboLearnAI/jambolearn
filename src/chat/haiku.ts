/** The free chat on the front page: what the page and the server have to agree on, and the page's side of it. */
export type Said = { role: 'user' | 'assistant'; text: string }
export const FREE = 20, LONGEST = 2000, TURNS = 12, ALL = 14000
/** Why an answer ended. 'end' is the normal case. */
export type End = 'end' | 'long' | 'declined' | 'broke'

/** The last turns that fit, starting with the visitor and taking turns from there. Null when nothing usable is left. */
export function fit(list: unknown): Said[] | null {
  if (!Array.isArray(list) || !list.length) return null
  const all: Said[] = []
  for (const x of list.slice(-TURNS)) {
    if (!x || (x.role !== 'user' && x.role !== 'assistant') || typeof x.text !== 'string') return null
    const text = x.text.trim(), before = all.at(-1)
    if (!text || (x.role === 'user' && text.length > LONGEST)) return null
    if (before && before.role === x.role) before.text += '\n\n' + text
    else all.push({ role: x.role, text: text.slice(0, 6000) })
  }
  if (all.at(-1)?.role !== 'user') return null
  while (all.length > 1 && (all[0].role !== 'user' || all.reduce((n, x) => n + x.text.length, 0) > ALL)) all.shift()
  return all[0].role === 'user' ? all : null
}

/** Sends the talk and hands over the answer piece by piece. */
export async function askHaiku(talk: Said[], signal: AbortSignal, piece: (text: string) => void): Promise<{ end: End; left: number | null }> {
  const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ talk: fit(talk) }), signal }).catch(e => { if (signal.aborted) throw e; throw new Error('The site’s server could not be reached. Check your connection and try again.') })
  if (!r.ok || !r.body) { const j = await r.json().catch(() => null); throw Object.assign(new Error(j?.error ?? 'The site’s server did not answer. Try again in a moment.'), { empty: r.status === 429 }) }
  const n = Number(r.headers.get('x-left') ?? NaN), reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = '', end: End = 'broke'
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (rest + value).split('\n'); rest = lines.pop()!
    for (const l of lines) { if (!l) continue; const x = JSON.parse(l); if (x.t) piece(x.t); if (x.end) end = x.end }
  }
  return { end, left: Number.isFinite(n) ? n : null }
}
