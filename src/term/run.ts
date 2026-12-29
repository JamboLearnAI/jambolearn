/** The terminal's commands. Each one drives the same engine, reader or wallet as the pages do. */
import * as E from '../engine/client'
import { MODELS, mb } from '../engine/models'
import { CHAINS, DEFAULT_RULES, KINDS, isAddress, judge, readToken, squares, type ChainId, type Kind } from '../check/read'
import { read, type Scene } from '../make/parse'
import { amt, readChain, readHoldings, usd } from '../wallet/holdings'
import { SECRET, ask, disconnect, isSecret, look, walletState } from '../wallet/wallet'

export type Out =
  | { kind: 'in' | 'text' | 'dim' | 'ok' | 'bad' | 'ai'; text: string }
  | { kind: 'rows'; rows: [string, string, string?][] }
  | { kind: 'bar'; text: string; f: number }
  | { kind: 'squares'; list: Kind[] }
  | { kind: 'scene'; scene: Scene; say: string }
export type Io = { print: (o: Out) => (next: Out) => void; clear: () => void; go: (page: string) => void; save: (b: Blob, name: string) => void }

export const PAGES = ['chat', 'room', 'pons', 'dashboard', 'game', 'check', 'make', 'learn', 'get', 'engine', 'token']
export const COMMANDS: [name: string, use: string, what: string][] = [
  ['ask', 'ask <question>', 'ask your AI. Plain text without a command does the same'],
  ['teach', 'teach <right answer>', 'correct the last answer. Or: teach <question> => <answer>'],
  ['again', 'again', 'ask the last question once more, in an empty chat'],
  ['new', 'new', 'start an empty chat. Lessons stay'],
  ['lessons', 'lessons', 'every version you made, numbered'],
  ['use', 'use <number>', 'let that version answer. 0 is before any lesson'],
  ['model', 'model [135|360]', 'see or switch the model'],
  ['save', 'save', 'save your model as one GGUF file'],
  ['check', 'check <0x…> [robinhood|base|ethereum]', 'who holds a token'],
  ['pons', 'pons [busy|0x…|read 0x…]', 'new tokens on Pons, the most traded, one of them, or what Claude makes of it'],
  ['wallet', 'wallet [connect|0x…|off]', 'connect, follow a public address, or let go'],
  ['balance', 'balance [robinhood|base|ethereum]', 'what your wallet holds'],
  ['chain', 'chain', 'Robinhood Chain right now'],
  ['make', 'make <sentence>', 'a 3D scene, drawn in letters'],
  ['open', 'open <page>', PAGES.join(', ')],
  ['clear', 'clear', 'empty the screen'],
  ['help', 'help', 'this list'],
]
const chainOf = (t = ''): ChainId | null => t ? CHAINS.find(c => c.id === t.toLowerCase() || c.id.startsWith(t.toLowerCase()) && t.length > 2)?.id ?? null : null

/** Splits what was typed into a command and the rest. Anything that is not clearly a command goes to the AI. */
export function parse(raw: string): { cmd: string; rest: string } {
  const t = raw.trim(), m = t.match(/^\/?(\S+)\s*([\s\S]*)$/)
  if (!m) return { cmd: '', rest: '' }
  const cmd = m[1].toLowerCase(), rest = m[2].trim(), say = { cmd: 'ask', rest: t }
  if (!COMMANDS.some(c => c[0] === cmd)) return say
  if (['help', 'clear', 'again', 'new', 'lessons', 'save', 'chain'].includes(cmd) && rest) return say
  if (cmd === 'use' && !/^\d+$/.test(rest)) return say
  if (cmd === 'open' && !PAGES.includes(rest.toLowerCase())) return say
  if (cmd === 'model' && rest && !/^(135|360)m?$/i.test(rest)) return say
  if (cmd === 'balance' && rest && !chainOf(rest)) return say
  if (cmd === 'wallet' && rest && !/^(connect|off|0x\S*)$/i.test(rest)) return say
  if (cmd === 'check' && rest && !/^0x/i.test(rest)) return say
  if (cmd === 'pons' && rest && !/^(new|busy|(read\s*)?(0x\S*)?)$/i.test(rest)) return say
  return { cmd, rest }
}
/** Finishes the word being typed, if only one command or page fits. */
export function complete(raw: string): string {
  const [a, b] = raw.split(/\s+(.*)/s), list = b === undefined ? COMMANDS.map(c => c[0]) : a === 'open' ? PAGES : a === 'pons' ? ['new', 'busy', 'read'] : ['check', 'balance'].includes(a) ? CHAINS.map(c => c.id) : [], w = (b ?? a).split(' ').at(-1)!.toLowerCase(), hit = list.filter(x => x.startsWith(w))
  return w && hit.length === 1 ? raw.slice(0, raw.length - w.length) + hit[0] + ' ' : raw
}

const chat: E.Turn[] = []
// Outlives an empty chat, so the same question can be put to another version.
let last = ''
export const lastQuestion = () => last
const system = (): E.Turn[] => { const s = localStorage.getItem('jl-system')?.trim(); return s ? [{ role: 'system', content: s }] : [] }
const bar = (io: Io, text: string) => { let shown = -1; const up = io.print({ kind: 'bar', text, f: 0 }); return { set: (f: number, t = text) => { const n = Math.round(f * 100); if (n !== shown || t !== text) { shown = n; text = t; up({ kind: 'bar', text: t, f }) } }, end: (o: Out) => up(o) } }

async function ready(io: Io) {
  const s = E.engineState()
  if (s.status === 'ready') return
  if (s.status === 'busy') throw new Error('It is still working on something. Press Ctrl C to stop that first.')
  const b = bar(io, 'opening the model'), t = setInterval(() => { const x = E.engineState(); b.set(x.progress, x.phase === 'open' ? 'opening the model' : 'getting the model, once') }, 120)
  try { await E.open(); const x = E.engineState(); b.end({ kind: 'dim', text: `${MODELS.find(m => m.id === x.modelId)?.name} is open on ${x.backend === 'webgpu' ? 'WebGPU' : 'WebGL'}` }) } catch (e) { b.end({ kind: 'dim', text: 'the model did not open' }); throw e } finally { clearInterval(t) }
}
async function answer(io: Io, q: string) {
  await ready(io)
  last = q
  chat.push({ role: 'user', content: q })
  const up = io.print({ kind: 'ai', text: '' })
  try {
    const r = await E.generate([...system(), ...chat], { max: 256, temperature: 0.3 }, t => up({ kind: 'ai', text: t })), text = r.text || '(no answer)'
    up({ kind: 'ai', text }); chat.push({ role: 'assistant', content: text })
    io.print({ kind: 'dim', text: `${r.tokens} tokens, ${r.perSecond.toFixed(0)} a second. wrong? type: teach <the right answer>` })
  } catch (e) { chat.pop(); throw e }
}

const act: Record<string, (rest: string, io: Io) => Promise<void> | void> = {
  help: (_, io) => { io.print({ kind: 'rows', rows: COMMANDS.map(c => [c[1], c[2]]) }) },
  clear: (_, io) => io.clear(),
  open: (p, io) => io.go(p.toLowerCase()),
  ask: (q, io) => { if (!q) { io.print({ kind: 'dim', text: 'ask what? for example: ask What is Jambo?' }); return } return answer(io, q) },
  new: (_, io) => { chat.length = 0; io.print({ kind: 'ok', text: 'Empty chat. What you taught is in the model, so it is still there.' }) },
  again: (_, io) => { const q = lastQuestion(); if (!q) { io.print({ kind: 'dim', text: 'you have not asked anything yet' }); return } chat.length = 0; io.print({ kind: 'dim', text: `empty chat: ${q}` }); return answer(io, q) },
  async teach(rest, io) {
    const i = rest.indexOf('=>'), q = i >= 0 ? rest.slice(0, i).trim() : lastQuestion(), a = i >= 0 ? rest.slice(i + 2).trim() : rest
    if (!a || !q) { io.print({ kind: 'dim', text: q ? `the right answer to “${q}” goes after teach` : 'ask something first, or: teach What is Jambo? => A small elephant.' }); return }
    await ready(io); last = q
    const b = bar(io, 'reading the lesson'), r = await E.teach({ q, a }, system()[0]?.content, t => b.set(t.step / t.steps, t.phase === 'prepare' ? 'reading the lesson' : `learning, error ${t.loss.toFixed(2)}`)).catch(e => { b.end({ kind: 'dim', text: 'the lesson did not finish' }); throw e })
    if (r.halted) { b.end({ kind: 'dim', text: 'stopped. nothing was changed' }); return }
    b.end({ kind: 'ok', text: `Learned “${q.slice(0, 60)}” in ${r.seconds.toFixed(0)} seconds and ${r.steps} steps. Type again to ask it in an empty chat.` })
  },
  async lessons(_, io) {
    await ready(io)
    const s = E.engineState(), on = (id: string | null) => s.active === id ? '  < answers now' : ''
    io.print({ kind: 'rows', rows: [['0', 'before any lesson' + on(null)], ...s.versions.map((v, i) => [String(i + 1), `${v.name}, ${v.lessons.length} ${v.lessons.length === 1 ? 'lesson' : 'lessons'}${v.notes ? ' and notes' : ''}${on(v.id)}`] as [string, string])] })
    if (!s.versions.length) io.print({ kind: 'dim', text: 'nothing taught yet. ask something, then teach the right answer' })
  },
  async use(n, io) {
    await ready(io)
    const i = +n, v = E.engineState().versions[i - 1]
    if (i && !v) { io.print({ kind: 'bad', text: `There is no version ${i}. Type lessons to see them.` }); return }
    await E.activate(i ? v.id : null); chat.length = 0
    io.print({ kind: 'ok', text: i ? `“${v.name}” answers now, in an empty chat.` : 'The model from before any lesson answers now, in an empty chat.' })
  },
  async model(w, io) {
    const s = E.engineState(), now = s.modelId ?? localStorage.getItem('jl-model') ?? 'smol-135'
    if (!w) { io.print({ kind: 'rows', rows: MODELS.map(m => [m.params, `${m.name}, ${mb(m.bytes)}${m.id === now ? '  < yours' : ''}`]) }); return }
    if (s.status === 'busy' || s.status === 'loading') throw new Error('It is still working on something. Try again when that is done.')
    const id = 'smol-' + w.match(/\d+/)![0], b = bar(io, 'opening the model'), t = setInterval(() => { const x = E.engineState(); b.set(x.progress, x.phase === 'open' ? 'opening the model' : 'getting the model, once') }, 120)
    try { await E.open(id); chat.length = 0; b.end({ kind: 'ok', text: `${MODELS.find(m => m.id === id)!.name} is open. Each model keeps its own lessons.` }) } catch (e) { b.end({ kind: 'dim', text: 'the model did not open' }); throw e } finally { clearInterval(t) }
  },
  async save(_, io) {
    await ready(io)
    const b = bar(io, 'packing'), f = await E.exportGguf(x => b.set(x)).catch(e => { b.end({ kind: 'dim', text: 'packing stopped' }); throw e }), name = `jambo-${E.engineState().modelId}.gguf`
    io.save(f, name); b.end({ kind: 'ok', text: `${name}, ${mb(f.size)}, is in your downloads. Ollama, LM Studio and llama.cpp open it.` })
  },
  async check(rest, io) {
    const [a = '', c] = rest.split(/\s+/), chain = chainOf(c) ?? 'robinhood'
    if (!isAddress(a)) { io.print({ kind: 'dim', text: a ? 'that is not a contract address. it starts with 0x and has 42 characters' : 'check which token? for USDG: check 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' }); return }
    if (c && !chainOf(c)) { io.print({ kind: 'dim', text: 'networks: robinhood, base, ethereum' }); return }
    const up = io.print({ kind: 'dim', text: `reading ${CHAINS.find(x => x.id === chain)!.name}` })
    let r; try { r = await readToken(chain, a) } catch (e) { up({ kind: 'dim', text: `${CHAINS.find(x => x.id === chain)!.name} gave no reading` }); throw e }
    const rules = (() => { try { return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem('jl-rules') ?? '{}') } } catch { return DEFAULT_RULES } })(), lines = judge(r, rules), flags = lines.filter(l => l.state === 'flag').length, gaps = lines.filter(l => l.state === 'unknown').length
    up({ kind: 'text', text: `${r.name.slice(0, 60)} (${r.symbol.slice(0, 16)}) on ${CHAINS.find(x => x.id === chain)!.name}` })
    io.print({ kind: 'squares', list: squares(r.by) })
    io.print({ kind: 'rows', rows: [...(Object.keys(KINDS) as Kind[]).filter(k => r.by[k] >= 0.05).map(k => [KINDS[k].name, `${r.by[k].toFixed(1)}%`, KINDS[k].color] as [string, string, string])] })
    io.print({ kind: 'rows', rows: lines.map(l => [l.name, `${l.value}${l.state === 'flag' ? '  < past your limit' : ''}`]) })
    io.print({ kind: flags ? 'bad' : gaps ? 'text' : 'ok', text: flags ? `${flags} of ${lines.length} past your limits.` : gaps ? 'Nothing past your limits, but some could not be read.' : 'Within all your limits.' })
    io.print({ kind: 'dim', text: 'what the chain shows is not advice' })
  },
  async pons(rest, io) {
    const [F, P, C] = await Promise.all([import('../pons/feed'), import('../pons/parts'), import('../pons/chain')]), read = /^read/i.test(rest), a = rest.replace(/^read\s*/i, '')
    if (!a && !read || /^(new|busy)$/i.test(a)) {
      const busy = /^busy$/i.test(a), up = io.print({ kind: 'dim', text: 'reading Pons on Robinhood Chain' })
      try {
        const r = busy ? await F.busiest() : await F.newest(), rate = await F.usdOf([...new Map(r.rows.map(c => [c.quote.address, c.quote])).values()]), worth = (c: { quote: { address: string } }, v: number | null) => { const u = rate.get(c.quote.address.toLowerCase()); return v === null || !u ? null : v * u }, span = Math.max(1, Math.round((Date.now() - r.since) / 6e4))
        up({ kind: 'text', text: busy ? `Most traded on Pons in the last ${span} minutes` : `${r.rows.length} launches on Pons in the last ${span} minutes. The newest:` })
        io.print({ kind: 'rows', rows: r.rows.slice(0, 12).map(c => { const v = P.short$(worth(c, c.price === null ? null : c.price * c.supply)); return [c.symbol, `${'volume' in c ? `${P.short$(worth(c, c.volume))} traded` : `${P.ago(c.at)} ago${c.same > 1 ? `, same wallet ×${c.same}` : ''}`}   worth ${v}   ${c.address}`] as [string, string] }) })
        io.print({ kind: 'dim', text: 'one of them in full: pons 0x…   in plain words: pons read 0x…' })
      } catch (e) { up({ kind: 'dim', text: 'Pons gave no reading' }); throw e }
      return
    }
    if (!isAddress(a)) { io.print({ kind: 'dim', text: a ? 'that is not a token address. it starts with 0x and has 42 characters' : 'which token? type pons to see the newest, then: pons read 0x…' }); return }
    const up = io.print({ kind: 'dim', text: 'reading the token from its contract' })
    let c; try { c = await C.readCoin(a as `0x${string}`) } catch (e) { up({ kind: 'dim', text: 'the token gave no reading' }); throw e }
    if (!c) { up({ kind: 'dim', text: 'Pons does not know this token. to see who holds it: check ' + a }); return }
    const [m, h, rate] = await Promise.all([C.readMaker(c).catch(() => null), F.holdersOf(c).catch(() => null), F.usdOf([c.quote])]), u = rate.get(c.quote.address.toLowerCase()), cap = c.price === null || !u ? null : c.price * c.supply * u, no = 'could not be read', part = (v: number | null | undefined) => v == null ? no : `${v.toFixed(1)}%`
    up({ kind: 'text', text: `${c.name} (${c.symbol}) on Pons` })
    if (h) io.print({ kind: 'squares', list: squares(h.by) })
    io.print({ kind: 'rows', rows: [['value of all tokens', P.short$(cap)], ['price', c.price === null ? no : `${P.tiny(c.price)} ${c.quote.symbol}`], ['launched', c.born ? P.ago(c.born) + ' ago' : 'not known'], ['holders', h?.holders?.toLocaleString('en') ?? no], ['largest wallet', part(h?.largest)], ['its creator holds', part(m?.holds)], ['still in the pool', part(m?.inPool)], ['creator tax', c.tax ? `${c.tax}% of every trade` : 'none']] })
    if (!read) { io.print({ kind: 'dim', text: 'what the chain shows is not advice. the full page: #/pons/' + c.address }); return }
    const wait = io.print({ kind: 'dim', text: 'Claude is reading. this one runs on Anthropic’s server, not on your computer' })
    try {
      const { askClaude } = await import('../pons/ask'), r = await askClaude(c.address, { holders: h?.holders ?? null, largestWallet: h?.largest ?? null, tenLargest: h?.top10 ?? null, capUsd: cap })
      wait({ kind: 'ai', text: r.headline }); io.print({ kind: 'dim', text: r.claims }); io.print({ kind: 'rows', rows: r.points.map(p => [p.tone === 'watch' ? '! watch' : p.tone === 'fine' ? '+ fine' : '· note', `${p.fact.replace(/[.\s]+$/, '')}. ${p.meaning}`]) })
      if (r.unknown.length) io.print({ kind: 'rows', rows: r.unknown.map(x => ['? unknown', x]) })
      io.print({ kind: 'dim', text: 'written by Claude from public numbers. it can be wrong, and it is not advice' })
    } catch (e) { wait({ kind: 'dim', text: 'Claude gave no reading' }); throw e }
  },
  async wallet(rest, io) {
    const w = walletState()
    if (/^0x/i.test(rest)) { look(rest); io.print({ kind: 'ok', text: 'Following that address. No wallet is connected. Type balance to see it.' }); return }
    if (/^off$/i.test(rest)) { if (!w.address) { io.print({ kind: 'dim', text: 'no wallet here' }); return } await disconnect(); io.print({ kind: 'ok', text: 'Let go. This browser no longer remembers the address.' }); return }
    if (rest || !w.address) { ask(); io.print({ kind: 'dim', text: 'choose a wallet in the window. it only reads your public address' }); return }
    io.print({ kind: 'rows', rows: [['address', w.address], ['how', w.how === 'look' ? 'followed, not connected' : `connected with ${w.name}`]] })
  },
  async balance(rest, io) {
    const w = walletState(), chain = chainOf(rest) ?? 'robinhood', name = CHAINS.find(c => c.id === chain)!.name
    if (!w.address) { io.print({ kind: 'dim', text: 'no wallet yet. type wallet connect, or wallet 0x… to follow an address' }); return }
    const up = io.print({ kind: 'dim', text: `reading ${name}` })
    let h; try { h = await readHoldings(chain, w.address) } catch (e) { up({ kind: 'dim', text: `${name} gave no reading` }); throw e }
    up({ kind: 'text', text: h.used ? `${name}: ${h.total === null ? 'worth could not be read' : usd(h.total)}` : `This address has not been used on ${name} yet.` })
    if (!h.used) return
    const counted = h.tokens?.filter(t => t.counted) ?? [], rest2 = (h.tokens?.length ?? 0) - counted.length
    io.print({ kind: 'rows', rows: [['ETH', `${amt(h.eth)}${h.ethPrice ? `   ${usd(h.eth * h.ethPrice)}` : ''}`], ...counted.slice(0, 12).map(t => [t.symbol, `${amt(t.amount)}   ${usd(t.value!)}`] as [string, string])] })
    io.print({ kind: 'dim', text: h.tokens === null ? 'the tokens could not be read just now' : rest2 ? `${rest2}${h.more ? ' or more' : ''} tokens not counted: no price, hardly any trade, or an advert for a name` : 'every token here has a price and a market' })
  },
  async chain(_, io) {
    const up = io.print({ kind: 'dim', text: 'reading Robinhood Chain' })
    let c; try { c = await readChain() } catch (e) { up({ kind: 'dim', text: 'Robinhood Chain gave no reading' }); throw e }
    const d = c.days?.at(-1), no = 'could not be read'
    up({ kind: 'rows', rows: [['ETH price', c.ethPrice ? usd(c.ethPrice) : no], ['gas price', c.gas !== null ? `${c.gas} gwei` : no], ['time between blocks', c.blockMs ? `${(c.blockMs / 1000).toFixed(1)} s` : no], ['blocks so far', c.block?.toLocaleString('en') ?? no], ['transactions on ' + (d?.date ?? 'the last day'), d ? d.v.toLocaleString('en') : no]] })
  },
  make(say, io) {
    if (!say) { io.print({ kind: 'dim', text: 'make what? for example: make a cat with sunglasses on a red sofa' }); return }
    const scene = read([say.slice(0, 200)])
    if (!scene?.items.length) { io.print({ kind: 'dim', text: `I know no 3D object in that. To put it to your AI: ask make ${say.slice(0, 60)}` }); return }
    io.print({ kind: 'scene', scene, say })
    if (scene.unknown.length) io.print({ kind: 'dim', text: `left out, not known yet: ${scene.unknown.slice(0, 5).join(', ')}` })
  },
}

/** Runs one line. Returns false when the line must not be remembered. */
export async function run(raw: string, io: Io): Promise<void> {
  const { cmd, rest } = parse(raw)
  if (!cmd) return
  try { await act[cmd](rest, io) } catch (e: any) { io.print({ kind: 'bad', text: e?.message || 'That did not work.' }) }
}
/** Checked before a line is shown or remembered. */
export const refuse = (raw: string) => isSecret(raw) || isSecret(raw.trim().replace(/^\/?\S+\s+/, '')) || raw.split(/\s+/).some(w => /^(0x)?[0-9a-fA-F]{64}$/.test(w)) ? SECRET : null
export const stop = () => E.halt()
