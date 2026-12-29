/** The owner's launch desk. It uses the site's own Pons key, so every call needs the owner's code. */
import { body, count, no, ours, reply, same, who } from '../src/server/guard.js'
import { pons } from '../src/server/pons.js'

export const maxDuration = 60
const TEXT = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const ID = /^lch_[\w-]{1,80}$/

export async function POST(request: Request): Promise<Response> {
  if (!ours(request)) return no('This only works from the site itself.', 403)
  const code = process.env.OWNER_CODE, key = process.env.PONS_API_KEY
  if (!code || code.length < 20 || !key) return no('The launch desk is not switched on yet.', 503)
  const b = await body(request, 4_200_000)
  if (!b) return no('That is too large or not readable. Use a smaller picture.', 413)
  if (!same(TEXT(b.code, 200), code)) { const more = await count('desk:' + who(request), 10, 3600); return no(more ? 'That is not the owner’s code.' : 'Too many wrong codes. Try again in an hour.', more ? 401 : 429) }
  try {
    if (b.do === 'open') { const [l, m] = await Promise.all([pons('/account/limits', { key }), pons('/launches?limit=10', { key })]); return l.status === 200 ? reply({ limits: l.json, launches: m.json?.launches ?? m.json?.data ?? [] }) : said(l) }
    if (b.do === 'look') { const id = TEXT(b.id, 90); return ID.test(id) ? said(await pons('/launches/' + id, { key })) : no('That is not a launch.') }
    if (b.do !== 'preview' && b.do !== 'launch') return no('Unknown request.')
    const f = b.form as Record<string, unknown> | undefined, name = TEXT(f?.name, 33), symbol = TEXT(f?.symbol, 11).toUpperCase(), tax = Number(f?.tax ?? 0), pair = TEXT(f?.pair, 42) || 'ETH', image = TEXT(f?.image, 4_100_000)
    if (!/^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/.test(name) || name.length > 32) return no('The name takes letters, digits and single spaces, 32 at most.')
    if (!/^[A-Z0-9]{1,10}$/.test(symbol)) return no('The symbol takes letters and digits, 10 at most.')
    if (!(tax >= 0 && tax <= 10)) return no('The creator tax goes from 0 to 10 percent.')
    if (pair !== 'ETH' && !/^0x[0-9a-fA-F]{40}$/.test(pair)) return no('Choose what the token is paired with.')
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return no('Add a picture as PNG, JPEG or WebP.')
    const socials = Object.fromEntries(['twitter', 'telegram', 'website'].map(k => [k, TEXT(f?.[k], 200)]).filter(x => x[1])), order = { name, symbol, image_base64: image, pair_token: pair, creator_tax_bps: Math.round(tax * 100), buyback_enabled: f?.buyback === true, ...(Object.keys(socials).length ? { socials } : {}) }
    if (b.do === 'preview') return said(await pons('/launches/preview', { key, method: 'POST', body: order }))
    // A launch cannot be undone, so the symbol has to be typed once more, and one form can only launch once.
    if (TEXT(b.confirm, 11).toUpperCase() !== symbol) return no('Type the symbol once more to confirm.')
    const once = TEXT(b.once, 60)
    if (!/^[0-9a-f-]{36}$/.test(once)) return no('Preview the token first.')
    return said(await pons('/launches', { key, method: 'POST', body: order, headers: { 'idempotency-key': once } }))
  } catch (e) { console.error('desk:', (e as Error).name); return no('Pons did not answer in time. Look at your launches before you try again.', 504) }
}
/** Passes on what Pons said, in the site's own shape. */
const said = (r: { status: number; json: any }) => r.status < 300 ? reply({ result: r.json }) : no(r.json?.error?.message ? `Pons says: ${String(r.json.error.message).slice(0, 300)}` : `Pons refused (${r.status}).`, r.status === 401 ? 502 : r.status)
