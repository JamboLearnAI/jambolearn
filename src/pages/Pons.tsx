import { useEffect, useRef, useState } from 'react'
import { DEFAULT_RULES, KINDS, isAddress, judge, squares, type Kind, type Report } from '../check/read'
import { readCoin, readMaker, type Coin, type Maker } from '../pons/chain'
import { busiest, candles, fresh, headBlock, holdersOf, newest, tape, usdOf, type Busy, type Row, type Tape } from '../pons/feed'
import { askClaude, ponsStatus, type Reading, type Status } from '../pons/ask'
import { Candles, Sigil, ago, change, pct, short$, tiny } from '../pons/parts'
import { Desk } from '../pons/Desk'
import { Copy, Seg, Spec } from '../ui/kit'
import { amt, usd as money } from '../wallet/holdings'
import { go, useRoute } from '../router'
import './tools.css'
import './dashboard.css'
import './pons.css'

const EXPLORER = 'https://robinhoodchain.blockscout.com', short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`, share = (v: number) => v === 0 ? '0%' : v < 0.1 ? 'under 0.1%' : `${v.toFixed(v < 10 ? 1 : 0)}%`
type Tab = 'new' | 'busy'
type Lists = { new?: { rows: Row[]; since: number; at: number }; busy?: { rows: Busy[]; since: number; at: number } }
// Kept while the site is open, so coming back shows the last list at once.
let kept: Lists = {}, rates = new Map<string, number | null>()
const useNow = (ms: number) => { const [n, set] = useState(Date.now); useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t) }, [ms]); return n }
/** Runs again and again, but only while someone is looking. */
function useLoop(f: () => Promise<unknown>, ms: number, deps: unknown[]) {
  useEffect(() => { let on = true, t = 0; const run = async () => { if (document.visibilityState === 'visible') await f().catch(() => {}); if (on) t = window.setTimeout(run, ms) }; run(); return () => { on = false; clearTimeout(t) } }, deps)
}
const worth = (c: Coin, v: number | null) => { const u = rates.get(c.quote.address.toLowerCase()); return v === null || u === null || u === undefined ? null : v * u }

function List({ tab, active, only }: { tab: Tab; active: string; only: boolean }) {
  const [lists, set] = useState(kept), [err, setErr] = useState(''), seen = useRef<Set<string> | null>(null), now = useNow(5000), l = lists[tab]
  useLoop(async () => {
    try {
      const r = tab === 'new' ? await newest() : await busiest()
      rates = new Map([...rates, ...await usdOf([...new Map(r.rows.map(x => [x.quote.address, x.quote])).values()])])
      if (tab === 'new') { const old = kept.new?.rows; seen.current = old ? new Set(old.map(x => x.address)) : null }
      kept = { ...kept, [tab]: { ...r, at: Date.now() } }; set(kept); setErr('')
    } catch (e: any) { setErr(e.message) }
  }, tab === 'new' ? 20_000 : 60_000, [tab])
  if (!l) return err ? <p className="err" role="alert">{err}</p> : <ul className="plist wait" aria-busy="true" aria-label="Reading the chain">{Array.from({ length: 9 }, (_, i) => <li key={i}><span style={{ animationDelay: `${i * 90}ms` }} /></li>)}</ul>
  const rows = tab === 'new' && only ? l.rows.filter(r => (r as Row).same === 1) : l.rows, span = Math.max(1, Math.round((now - l.since) / 60000))
  return <>
    <p className="mono pcount">{tab === 'new' ? <>{l.rows.length} launches in the last {span < 120 ? `${span} minutes` : `${Math.round(span / 60)} hours`}{only && rows.length < l.rows.length && <>, {l.rows.length - rows.length} hidden</>}</> : <>by what was traded in the last {span < 120 ? `${span} minutes` : `${Math.round(span / 60)} hours`}, worked out from the fees on the chain. a token’s first minute is left out</>}{err && <span className="err"> · not up to date: {err}</span>}</p>
    <div className="phead2" aria-hidden="true"><span>Token</span><span>{tab === 'new' ? 'Launched' : 'Traded'}</span><span className="wide1">{tab === 'new' ? 'Paired with' : 'Trades'}</span><span>Value</span><span className="wide1">{tab === 'new' ? 'Since launch' : 'Age'}</span><span className="wide1">Creator tax</span></div>
    <ul className="plist">{rows.map(c => { const r = c as Row & Busy, ch = change(c.price, c.open), v = worth(c, c.price === null ? null : c.price * c.supply); return (
      <li key={c.address} className={tab === 'new' && seen.current && !seen.current.has(c.address) ? 'fresh' : ''}><a href={`#/pons/${c.address}`} aria-current={active === c.address.toLowerCase() ? 'true' : undefined}>
        <Sigil of={c.address} /><span className="pname"><b>{c.symbol}</b><i>{c.name}</i>{tab === 'new' && r.same > 1 && <em title="The same wallet launched more than one token in this list">same wallet ×{r.same}</em>}{c.stage === 'curve' && <em>curve {((c.progress ?? 0) * 100).toFixed(0)}%</em>}</span>
        <span>{tab === 'new' ? ago(r.at, now) : short$(worth(c, r.volume))}</span><span className="wide1">{tab === 'new' ? c.quote.symbol : r.trades}</span><span>{short$(v)}</span>
        <span className={`wide1 ${tab === 'new' && ch !== null ? ch > 0.05 ? 'good' : ch < -0.05 ? 'err' : '' : ''}`}>{tab === 'new' ? ch === null ? 'not known' : pct(ch) : c.born ? ago(c.born, now) : 'older'}</span><span className={`wide1 ${c.tax >= 3 ? 'err' : ''}`}>{c.tax ? `${c.tax}%` : 'none'}</span></a></li>) })}</ul>
    {!rows.length && <p className="mute">Nothing to show right now.</p>}
  </>
}

function Claude({ coin, tape: t, holders, cap }: { coin: Coin; tape: Tape | null; holders: Report | null; cap: number | null }) {
  const [r, set] = useState<Reading | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const ask = async () => {
    setBusy(true); setErr('')
    const priced = t?.trades.filter(x => x.price) ?? [], vol = t && !t.gap ? worth(coin, t.trades.reduce((s, x) => s + x.quote, 0)) : null, row = kept.new?.rows.find(x => x.address.toLowerCase() === coin.address.toLowerCase())
    try { set(await askClaude(coin.address, { holders: holders?.holders ?? null, largestWallet: holders?.largest ?? null, tenLargest: holders?.top10 ?? null, trades: t && !t.gap ? t.trades.length : null, buys: t && !t.gap ? t.trades.filter(x => x.side === 'buy').length : null, sells: t && !t.gap ? t.trades.filter(x => x.side === 'sell').length : null, volumeUsd: vol, capUsd: cap, change: priced.length > 1 ? change(priced.at(-1)!.price, priced[0].price) : null, hours: t ? (Date.now() - t.since) / 36e5 : null, sameMaker: row?.same ?? null })) } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <section className="card claude" aria-live="polite"><div className="cardhead"><h3 className="h3">What do these numbers say?</h3>{!r && <button type="button" className="btn solid sm" onClick={ask} disabled={busy}>{busy ? 'Claude is reading' : 'Ask Claude'}</button>}</div>
      {busy && <div className="bar busybar"><i /></div>}{err && <p className="err" role="alert">{err}</p>}
      {r ? <><p className="saying">{r.headline}</p><p className="mute">{r.claims}</p><ul className="points">{r.points.map((p, i) => <li key={i} className={p.tone}><i aria-hidden="true">{p.tone === 'watch' ? '!' : p.tone === 'fine' ? '✓' : '·'}</i><div><b>{p.fact}</b><span>{p.meaning}</span></div></li>)}</ul>
        {r.unknown.length > 0 && <><h4>What this cannot show</h4><ul className="unk">{r.unknown.map((u, i) => <li key={i}>{u}</li>)}</ul></>}<p className="mono">written by Claude {ago(r.at)} ago from the public numbers on this page. it can be wrong, and it is not advice</p></>
        : !busy && <p className="mute">Claude puts the public facts on this page into plain words. This one does not run on your computer: the facts go to Anthropic’s server, nothing about you does.</p>}
    </section>
  )
}

function Token({ address }: { address: `0x${string}` }) {
  const [coin, setCoin] = useState<Coin | null | undefined>(undefined), [t, setTape] = useState<Tape | null>(null), [holders, setHolders] = useState<Report | null>(null), [maker, setMaker] = useState<Maker | null>(null), [err, setErr] = useState(''), [holdErr, setHoldErr] = useState(''), [tapeErr, setTapeErr] = useState(''), [live, setLive] = useState(false), [all, setAll] = useState(false), now = useNow(5000), head = useRef(0)
  useEffect(() => {
    let on = true; const ok = <T,>(f: (v: T) => void) => (v: T) => { if (on) f(v) }
    ;(async () => {
      try {
        const c = await readCoin(address); if (!on) return
        if (!c) { setCoin(null); return }
        rates = new Map([...rates, ...await usdOf([c.quote])]); if (!on) return
        const row = kept.new?.rows.find(r => r.address.toLowerCase() === address.toLowerCase()); setCoin({ ...c, born: c.born ?? row?.at ?? null, open: c.open ?? row?.open ?? null })
        readMaker(c).then(ok(setMaker), () => {}); holdersOf(c).then(ok(setHolders), e => on && setHoldErr(e.message))
        const h = await headBlock().catch(() => 0) || Number(kept.new?.rows[0]?.block ?? 0); head.current = h
        if (!h) throw new Error('The newest block could not be read.')
        tape(c, h).then(ok(setTape), e => on && setTapeErr(e.message))
      } catch (e: any) { if (on) { if (head.current) setTapeErr(e.message); else setErr(e.message) } }
    })()
    return () => { on = false }
  }, [address])
  useLoop(async () => {
    if (!coin || !t || !head.current) return
    try { const f = await fresh(coin, head.current); if (!f) { setLive(false); head.current = await headBlock(); return } head.current = f.head; setLive(true); if (f.trades.length) { setTape(o => o && { ...o, trades: [...new Map([...o.trades, ...f.trades].map(x => [x.id, x])).values()] }); const p = f.trades.at(-1)!.price; if (p) setCoin(c => c && { ...c, price: p }) } } catch { setLive(false) }
  }, 8000, [coin?.address, !!t])
  if (err) return <p className="err" role="alert">{err}</p>
  if (coin === null) return <div className="card"><h2 className="h3">Pons does not know this address</h2><p className="mute">It may be a token from another launchpad, an older Pons version, or another network. The token check reads any token.</p><p className="gapup"><a className="btn sm" href={`#/check?c=robinhood&a=${address}`}>Open it in the token check</a></p></div>
  if (!coin) return <div className="pwait" aria-busy="true"><Sigil of={address} big /><p className="mono">reading {short(address)} from its contract</p></div>
  const rate = rates.get(coin.quote.address.toLowerCase()) ?? null, cap = worth(coin, coin.price === null ? null : coin.price * coin.supply), priced = t?.trades.filter(x => x.price) ?? [], first = coin.open ?? null, ch = first ? change(coin.price, first) : priced.length > 1 ? change(coin.price, priced[0].price) : null
  const day = t ? Math.min(24, (now - t.since) / 36e5) : 0, span = day >= 23.5 ? '24 hours' : day >= 1.5 ? `${Math.round(day)} hours` : `${Math.max(1, Math.round(day * 60))} minutes`, vol = t && !t.gap ? t.trades.reduce((s, x) => s + x.quote, 0) : null, k = t ? candles(t.trades, now) : null, capOf = (p: number) => rate ? short$(p * coin.supply * rate) : `${amt(p * coin.supply)} ${coin.quote.symbol}`, sumOf = (q: number) => rate ? money(q * rate) : `${amt(q)} ${coin.quote.symbol}`
  const rules = (() => { try { return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem('jl-rules') ?? '{}') } } catch { return DEFAULT_RULES } })()
  return (
    <article className="ptoken">
      <header><Sigil of={coin.address} big /><div><h2>{coin.symbol} <span>{coin.name}</span></h2><p className="mono"><a className="link" href={`${EXPLORER}/token/${coin.address}`} target="_blank" rel="noreferrer">{short(coin.address)}</a> <Copy text={coin.address}>Copy address</Copy> {live && <span className="good">● live</span>}</p></div></header>
      <dl className="figs"><div><dt>Value of all tokens</dt><dd>{short$(cap)}</dd></div><div><dt>{first ? 'Since launch' : `In ${span}`}</dt><dd className={ch === null ? '' : ch > 0.05 ? 'good' : ch < -0.05 ? 'err' : ''}>{ch === null ? t || tapeErr ? 'not known' : '…' : pct(ch)}</dd></div><div><dt>Traded in {t ? span : 'a day'}</dt><dd>{vol === null ? t || tapeErr ? 'not known' : '…' : rate ? short$(vol * rate) : `${amt(vol)} ${coin.quote.symbol}`}</dd></div><div><dt>Holders</dt><dd>{holders ? holders.holders?.toLocaleString('en') ?? 'not known' : holdErr ? 'not known' : '…'}</dd></div></dl>
      {tapeErr ? <p className="err" role="alert">{tapeErr}</p> : !t || !k ? <div className="chartwait" aria-busy="true"><p className="mono">reading its trades</p></div> : k.list.length ? <Candles list={k.list} step={k.step} title="Value of all tokens over time" format={capOf} volume={sumOf} /> : <p className="mute">{t.gap ?? `No trade in the last ${span}.`}</p>}
      <Claude key={coin.address} coin={coin} tape={t} holders={holders} cap={cap} />
      <div className="ptwo">
        <section><h3 className="h3">Who holds it</h3>{holders ? <><div className="tsq psq" role="img" aria-label={(Object.keys(KINDS) as Kind[]).filter(x => holders.by[x] >= 0.05).map(x => `${KINDS[x].name} ${share(holders.by[x])}`).join(', ')}>{squares(holders.by).map((x, i) => <i key={i} style={{ background: KINDS[x].color }} />)}</div>
          <ul className="legend one">{(Object.keys(KINDS) as Kind[]).filter(x => holders.by[x] >= 0.05).map(x => <li key={x}><i style={{ background: KINDS[x].color }} />{KINDS[x].name}<b>{share(holders.by[x])}</b></li>)}</ul>
          <ul className="lines">{judge({ ...holders, deployerShare: maker?.holds ?? holders.deployerShare }, rules).map(l => <li key={l.id} className={l.state}><i /><div><b>{l.name}</b><span>{l.value}{l.state !== 'flag' ? '' : l.id === 'holders' ? ', fewer than your limit' : ', past your limit'}</span></div></li>)}</ul><a className="link mute" href={`#/check?c=robinhood&a=${coin.address}`}>Set your own limits in the token check</a></> : holdErr ? <p className="err">{holdErr}</p> : <p className="mono">reading its holders</p>}</section>
        <section><h3 className="h3">How it was launched</h3><Spec rows={[
          ['When', coin.born ? `${ago(coin.born, now)} ago` : 'not known'], ['By', <a className="link mono" href={`${EXPLORER}/address/${coin.deployer}`} target="_blank" rel="noreferrer">{short(coin.deployer)}</a>], ['That wallet holds', maker?.holds == null ? maker ? 'not known' : '…' : share(maker.holds)], ['Sent before from it', maker?.sent == null ? maker ? 'not known' : '…' : `${maker.sent.toLocaleString('en')} transactions`],
          ['Creator tax', coin.tax ? <span className={coin.tax >= 3 ? 'err' : ''}>{coin.tax}% of every trade</span> : 'none'], ['Paired with', coin.quote.symbol], ['Price', coin.price === null ? 'not known' : `${tiny(coin.price)} ${coin.quote.symbol}`], ['Trades', coin.stage === 'pool' ? 'in a pool that is locked for good' : coin.stage === 'curve' ? `on a curve, ${((coin.progress ?? 0) * 100).toFixed(1)}% of the way to a pool` : 'on its way to a pool'],
          [coin.stage === 'pool' ? 'Still in the pool' : 'Still on the curve', maker?.inPool == null ? maker ? 'not known' : '…' : share(maker.inPool)]]} />
          {(coin.about || coin.links.length > 0) && <div className="says2"><h4>What its creator wrote</h4>{coin.about && <p>{coin.about}</p>}{coin.links.map(l => <a key={l.name} className="link" href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.name}: {l.host}</a>)}<p className="mono">nobody has checked this</p></div>}</section>
      </div>
      {t && t.trades.length > 0 && <section><h3 className="h3">Trades</h3>{t.gap && k!.list.length > 0 && <p className="mute">{t.gap}</p>}<table className="tapes"><thead><tr><th>Ago</th><th>What</th><th>Tokens</th><th>Worth</th></tr></thead><tbody>{t.trades.slice(all ? -100 : -10).reverse().map(x => <tr key={x.id}><td><a href={`${EXPLORER}/tx/${x.tx}`} target="_blank" rel="noreferrer">{ago(x.at, now)}</a></td><td className={x.side === 'buy' ? 'good' : 'err'}>{x.side === 'buy' ? '↑ bought' : '↓ sold'}</td><td>{amt(x.tokens)}</td><td>{Number.isFinite(x.quote) ? sumOf(x.quote) : 'not known'}</td></tr>)}</tbody></table>{t.trades.length > 10 && <button type="button" className="btn sm gapup" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${Math.min(100, t.trades.length)} of ${t.trades.length.toLocaleString('en')}`}</button>}</section>}
    </article>
  )
}

export default function Pons() {
  const { rest } = useRoute(), at = rest[0] ?? '', one = isAddress(at) ? at as `0x${string}` : null
  const [tab, setTab] = useState<Tab>('new'), [only, setOnly] = useState(false), [text, setText] = useState(''), [bad, setBad] = useState(''), [s, setS] = useState<Status | null>(null)
  useEffect(() => { ponsStatus().then(setS, () => {}) }, [])
  useEffect(() => { if (one) scrollTo({ top: 0 }) }, [one])
  if (at === 'desk') return <Desk quotes={s?.quotes ?? []} />
  const find = (e: React.FormEvent) => { e.preventDefault(); const a = text.trim(); if (!isAddress(a)) { setBad('A token address starts with 0x and has 42 characters.'); return } setBad(''); setText(''); go('pons/' + a) }
  return (
    <div className={`page pons ${one ? 'split' : ''}`}>
      <div className="pleft">
        <header className="ptop"><h1>{one ? <a href="#/pons">Pons, <em>live</em></a> : <>Pons, live. <em>Every new token, straight from the chain.</em></>}</h1>
          {!one && <p>Pons is where new tokens on Robinhood Chain are launched. Watch them arrive, see who holds them, and have the numbers put into plain words. Nothing to connect, nothing to sign.</p>}
          {s && <p className="mono pstat"><i className={s.open ? 'on' : ''} />{s.open ? 'pons takes launches' : 'pons has paused launches'}{s.gas !== null && ` · gas ${s.gas.toLocaleString('en', { maximumSignificantDigits: 2 })} gwei`}</p>}</header>
        <form className="pfind" onSubmit={find}><input className="field mono" value={text} onChange={e => setText(e.target.value)} placeholder="Paste a token address, 0x…" aria-label="Token address" spellCheck={false} autoComplete="off" /><button className="btn">Open</button></form>{bad && <p className="err" role="alert">{bad}</p>}
        <div className="row pbar"><Seg label="List" value={tab} onChange={setTab} options={[['new', 'New'], ['busy', 'Most traded']]} />{tab === 'new' && <label className="check"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} />Hide wallets with several launches</label>}</div>
        <List key={tab} tab={tab} only={only} active={at.toLowerCase()} />
        <p className="mono pfoot">Most new tokens lose nearly all their value. What the chain shows is not advice. <a className="link" href="#/pons/desk">Owner</a></p>
      </div>
      {one && <div className="pright"><a className="pback mono" href="#/pons">← all launches</a><Token key={one.toLowerCase()} address={one} /></div>}
    </div>
  )
}
