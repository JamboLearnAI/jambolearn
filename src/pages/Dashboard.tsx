import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, RefreshCw } from 'lucide-react'
import * as db from '../engine/store'
import type { Version } from '../engine/client'
import { useEngine } from '../engine/client'
import { MODELS, mb } from '../engine/models'
import { CHAINS, DEFAULT_RULES, type ChainId, type Rules } from '../check/read'
import { deck, learn, taste } from '../check/eye'
import { amt, readChain, readHoldings, usd, type ChainNow, type Holdings } from '../wallet/holdings'
import { ask, short, useWallet } from '../wallet/wallet'
import { Bars, Line } from '../ui/charts'
import { Pill, Seg, Spec } from '../ui/kit'
import { NAV } from '../ui/Shell'
import './tools.css'
import './dashboard.css'

const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en', { day: 'numeric', month: 'short' })
const ago = (t: number) => { const m = Math.max(0, (Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago` }
const Card = ({ title, side, className = '', children }: { title: ReactNode; side?: ReactNode; className?: string; children: ReactNode }) => <section className={`card dcard ${className}`}><header><h2 className="h3">{title}</h2>{side}</header>{children}</section>
const Big = ({ n, t }: { n: ReactNode; t: string }) => <div><p className="stat">{n}</p><p className="mute">{t}</p></div>

/** Read straight from this browser's own storage, without opening the model. */
type Mine = { versions: Version[]; active: Version | null; model: (typeof MODELS)[number]; here: Record<string, boolean>; used: number | null }
async function readMine(): Promise<Mine> {
  const id = localStorage.getItem('jl-model') ?? 'smol-135', all = (await db.all<Version>().catch(() => [])).sort((a, b) => b.created - a.created), act = localStorage.getItem('jl-active-' + id)
  const here = Object.fromEntries(await Promise.all(MODELS.map(async m => [m.id, !!(await caches.match(m.url, { cacheName: 'jambolearn-models-v1' }).catch(() => undefined))] as const)))
  const est = await navigator.storage?.estimate?.().catch(() => null)
  return { versions: all, active: all.find(v => v.id === act && v.modelId === id) ?? null, model: MODELS.find(m => m.id === id) ?? MODELS[0], here, used: est?.usage ?? null }
}

function MyAi({ m }: { m: Mine | null }) {
  const lessons = m?.active?.lessons ?? []
  return (
    <Card title="Your AI" side={m && <Pill tone={m.active ? 'ok' : 'soon'}>{m.active ? 'Taught' : 'Untaught'}</Pill>}>
      <div className="facts"><Big n={m ? lessons.length : '·'} t={lessons.length === 1 ? 'lesson inside' : 'lessons inside'} /><Big n={m ? m.versions.length : '·'} t={m?.versions.length === 1 ? 'version kept' : 'versions kept'} /><Big n={m ? (m.active?.notes ?? 0).toLocaleString('en', { notation: 'compact' }) : '·'} t="characters of notes" /></div>
      {m && (lessons.length ? <ul className="lessons">{[...lessons].reverse().slice(0, 4).map((l, i) => <li key={i}><b>{l.q}</b><span>{l.a}</span></li>)}</ul>
        : <p className="mute">{m.versions.length ? 'The model from before any lesson is answering. Your versions are under Lessons.' : 'It knows nothing about you yet. Ask it something, correct the answer, and the lesson shows up here.'}</p>)}
      <div className="row"><a className="btn solid sm" href="#/chat">{m?.versions.length ? 'Teach it more' : 'Teach the first lesson'}</a><a className="btn sm" href="#/terminal">Open the terminal</a>{m?.active && <a className="btn sm" href="#/get">Take it with you</a>}</div>
    </Card>
  )
}

function MyWallet({ chain, setChain, h, err, busy }: { chain: ChainId; setChain: (c: ChainId) => void; h: Holdings | null; err: string; busy: boolean }) {
  const w = useWallet(), c = CHAINS.find(x => x.id === chain)!, counted = h?.tokens?.filter(t => t.counted) ?? [], rest = h?.tokens?.filter(t => !t.counted) ?? []
  if (!w.address) return <Card title="Your wallet"><p className="mute">Connect Robinhood Wallet, or follow any public address, to see what it holds and how that changed. It only reads.</p><div className="row"><button type="button" className="btn solid sm" onClick={() => ask()}>Connect wallet</button></div></Card>
  return (
    <Card title="Your wallet" className={busy && h ? 'stale' : ''} side={<button type="button" className="mono plain link" onClick={() => ask()}>{short(w.address)}</button>}>
      <Seg label="Network" value={chain} onChange={setChain} options={CHAINS.map(x => [x.id, x.name])} />
      {err ? <p className="err" role="alert">{err}</p> : !h ? <p className="mono">reading {c.name}</p> : <>
        <div><p className="total">{h.total === null ? `${amt(h.eth)} ETH` : usd(h.total)}</p><p className="mute">{!h.used ? `This address has not been used on ${c.name} yet.` : h.total === null ? 'Its worth in dollars could not be read.' : `${amt(h.eth)} ETH${counted.length ? ` and ${counted.length} ${counted.length === 1 ? 'token' : 'tokens'} with a working market` : ''}${h.sent !== null ? `, ${h.sent.toLocaleString('en')} transactions sent` : ''}`}</p></div>
        {h.used && h.days && h.days.length > 1 && <Line title={`ETH on ${c.name}, day by day`} points={h.days.map(d => ({ label: day(d.date), v: d.v }))} format={v => `${amt(v)} ETH`} axis={v => amt(v)} />}
        {counted.length > 0 && <table className="hold"><thead><tr><th>Token</th><th>Amount</th><th>Worth</th><th><span className="vh">Check</span></th></tr></thead><tbody>{counted.slice(0, 10).map(t => <tr key={t.address}><td><b>{t.symbol}</b><span>{t.name}</span></td><td>{amt(t.amount)}</td><td>{usd(t.value!)}</td><td><a className="link" href={`#/check?c=${chain}&a=${t.address}`} aria-label={`Check ${t.symbol}`}>Check</a></td></tr>)}</tbody></table>}
        {h.tokens === null && <p className="mute">The list of tokens could not be read just now.</p>}
        {rest.length > 0 && <details className="words"><summary>{rest.length}{h.more ? ' or more' : ''} not counted</summary><p>These have no price, almost no trade in the last day, or a name that carries an advert. Tokens you never bought are often bait. Do not visit addresses they mention.</p><table className="hold"><tbody>{rest.slice(0, 20).map(t => <tr key={t.address}><td>{t.advert ? <span>name hidden, it reads like an advert</span> : <><b>{t.symbol}</b><span>{t.name}</span></>}</td><td>{amt(t.amount)}</td><td><a className="link" href={`#/check?c=${chain}&a=${t.address}`} aria-label="Check this token">Check</a></td></tr>)}</tbody></table></details>}
        {h.moves && h.moves.length > 0 && <div><h3 className="small">Latest transactions</h3><ul className="moves">{h.moves.slice(0, 5).map(m => <li key={m.hash}>{m.way === 'in' ? <ArrowDownLeft size={15} aria-label="in" /> : <ArrowUpRight size={15} aria-label="out" />}<a href={`${c.base}/tx/${m.hash}`} target="_blank" rel="noreferrer">{m.what}{m.ok ? '' : ', failed'}</a><span className="mono">{m.eth ? `${amt(m.eth)} ETH` : ''}</span><time className="mono">{ago(m.when)}</time></li>)}</ul></div>}
        <p className="mono">prices and balances from {c.base.slice(8)}. a price is not a promise that you can sell for it</p></>}
    </Card>
  )
}

function Chain({ n, err }: { n: ChainNow | null; err: string }) {
  const last = n?.days?.at(-1)
  return (
    <Card title="Robinhood Chain" side={<Pill tone={n ? 'ok' : 'soon'}>{n ? 'Live' : err ? 'Offline' : 'Reading'}</Pill>} className="chain">
      {err ? <p className="err">{err}</p> : <><Spec rows={[['ETH price', n?.ethPrice ? usd(n.ethPrice) : '·'], ['Gas price', n?.gas ? `${n.gas} gwei` : '·'], ['Time between blocks', n?.blockMs ? `${(n.blockMs / 1000).toFixed(1)} s` : '·'], ['Blocks so far', n?.block?.toLocaleString('en') ?? '·']]} />
        {n?.days && last && <Bars title="Transactions a day" points={n.days.map(d => ({ label: day(d.date), v: d.v }))} format={v => v.toLocaleString('en')} axis={v => v.toLocaleString('en', { notation: 'compact' })} height={130} />}
        <a className="btn sm" href={CHAINS[0].base} target="_blank" rel="noreferrer">Open the explorer</a></>}
    </Card>
  )
}

function Taste() {
  const [s] = useState(() => { try { const r: Rules = { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem('jl-rules') ?? '{}') }, e = JSON.parse(localStorage.getItem('jl-eye') ?? '{}'), calls: number[] = Array.isArray(e.calls) ? e.calls : []; return { r, calls, taste: calls.length >= 4 && calls.includes(1) && calls.includes(0) ? taste(learn(deck(24, e.seed), calls)) : [] } } catch { return { r: DEFAULT_RULES, calls: [] as number[], taste: [] as string[] } } })
  return (
    <Card title="Your token rules"><Spec rows={[['Largest wallet', `at most ${s.r.largest}%`], ['Ten largest', `at most ${s.r.top10}%`], ['Deployer holds', `at most ${s.r.deployer}%`], ['Holders', `at least ${s.r.holders.toLocaleString('en')}`], ['Source code', s.r.verified ? 'must be published' : 'any']]} />
      <p className="mute">{s.taste.length ? `From ${s.calls.length} calls, he thinks you ${s.taste.join(', and ')}.` : 'Make a few keep or pass calls and he learns your eye.'}</p><div className="row"><a className="btn sm" href="#/check">Check a token</a></div></Card>
  )
}

function Storage({ m }: { m: Mine | null }) {
  return <Card title="On this computer"><Spec rows={[...MODELS.map(x => [x.name, m ? m.here[x.id] ? 'downloaded' : `not here, ${mb(x.bytes)}` : '·'] as [ReactNode, ReactNode]), ['Space in use', m?.used ? mb(m.used) : '·']]} /><p className="mono">lessons live in this browser only. clearing its data removes them, so save the file</p></Card>
}

export default function Dashboard() {
  const w = useWallet(), s = useEngine(), [mine, setMine] = useState<Mine | null>(null), [chain, setChain] = useState<ChainId>('robinhood'), [h, setH] = useState<Holdings | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [now, setNow] = useState<ChainNow | null>(null), [nowErr, setNowErr] = useState(''), seq = useRef(0)
  const wallet = useCallback(async (keep: boolean) => { const n = ++seq.current; setErr(''); if (!keep) setH(null); if (!w.address) return; setBusy(true); try { const x = await readHoldings(chain, w.address); if (n === seq.current) setH(x) } catch (e: any) { if (n === seq.current) setErr(e.message) } finally { if (n === seq.current) setBusy(false) } }, [w.address, chain])
  const net = useCallback(() => readChain().then(x => { setNow(x); setNowErr('') }).catch(e => setNowErr(e.message)), [])
  useEffect(() => { wallet(false) }, [wallet])
  useEffect(() => { net(); const t = setInterval(() => { if (!document.hidden) net() }, 60000); return () => clearInterval(t) }, [net])
  useEffect(() => { readMine().then(setMine) }, [s.versions, s.active])
  return (
    <div className="page dots dash"><header className="dhead"><div><h1>Dashboard</h1><p>What your AI has learned, and what your wallet holds.</p></div><button type="button" className="btn sm" disabled={busy} onClick={() => { wallet(true); net(); readMine().then(setMine) }}><RefreshCw size={14} />{busy ? 'Reading' : 'Refresh'}</button></header>
      <div className="dgrid"><div><MyAi m={mine} /><MyWallet chain={chain} setChain={setChain} h={h} err={err} busy={busy} /></div><div><Chain n={now} err={nowErr} /><Taste /><Storage m={mine} /></div></div>
      <nav className="dnav" aria-label="Go to">{NAV.filter(n => ['chat', 'terminal', 'game', 'make', 'learn'].includes(n[0])).map(([p, t]) => <a key={p} href={`#/${p}`}>{t}</a>)}</nav></div>
  )
}
