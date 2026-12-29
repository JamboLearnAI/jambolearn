import { useEffect, useMemo, useRef, useState } from 'react'
import { CHAINS, DEFAULT_RULES, KINDS, isAddress, judge, readToken, squares, type ChainId, type Kind, type Report, type Rules } from '../check/read'
import { deck, fromReport, guess, learn, taste } from '../check/eye'
import { PageHead, Seg, save } from '../ui/kit'
import { go, useRoute } from '../router'
import './tools.css'

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`, pc = (v: number) => v === 0 ? '0%' : v < 0.1 ? '<0.1%' : `${v.toFixed(v < 10 ? 1 : 0)}%`
const stored = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') } } catch { return d } }

/** Ten seconds of the reading, drawn on a canvas so it can be saved as a film. */
function Film({ r, rules }: { r: Report; rules: Rules }) {
  const ref = useRef<HTMLCanvasElement>(null), [rec, setRec] = useState(false), [run, setRun] = useState(0), rows = judge(r, rules), sq = squares(r.by)
  useEffect(() => {
    const c = ref.current!, x = c.getContext('2d')!, t0 = performance.now(); let raf = 0
    const ease = (v: number) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3
    const draw = () => {
      const t = Math.min(10, (performance.now() - t0) / 1000); raf = t < 10 ? requestAnimationFrame(draw) : 0
      x.fillStyle = '#131417'; x.fillRect(0, 0, 1280, 720); x.fillStyle = 'rgba(154,155,161,.13)'; x.font = '15px "IBM Plex Mono"'
      for (let i = 0; i < 700; i++) x.fillText('/\\|-+'[(i * 7 + Math.floor(t * 2 + i)) % 5], (i * 137) % 1280, (i * 61) % 720)
      x.globalAlpha = ease(t * 1.5); x.fillStyle = '#e4e4e1'; x.font = '78px "Instrument Serif"'; x.fillText(r.name.slice(0, 22), 70, 125); x.fillStyle = '#9a9ba1'; x.font = '23px "IBM Plex Mono"'; x.fillText(`${r.symbol.slice(0, 14)} · ${CHAINS.find(k => k.id === r.chain)!.name} · ${short(r.address)}`, 72, 166)
      sq.forEach((k, i) => { const a = ease((t - 0.8 - i * 0.022) * 3); x.globalAlpha = a; x.fillStyle = KINDS[k].color; const s = 37 * (0.5 + 0.5 * a); x.fillRect(72 + (i % 10) * 45 + (37 - s) / 2, 215 + Math.floor(i / 10) * 45 + (37 - s) / 2, s, s) })
      rows.forEach((l, i) => { const a = ease((t - 3.8 - i * 0.75) * 2.2); x.globalAlpha = a; const y = 250 + i * 84; x.fillStyle = l.state === 'ok' ? '#8fd9a8' : l.state === 'flag' ? '#f58aa0' : '#74757c'; x.fillRect(620, y - 24, 16, 16); x.fillStyle = '#9a9ba1'; x.font = '21px "Schibsted Grotesk Variable"'; x.fillText(l.name, 655, y - 10); x.fillStyle = '#e4e4e1'; x.font = '29px "Schibsted Grotesk Variable"'; x.fillText(l.value.split(', ')[0], 655, y + 24) })
      x.globalAlpha = ease(t - 8); x.fillStyle = '#9a9ba1'; x.font = '19px "IBM Plex Mono"'; x.fillText(`read ${new Date(r.at).toLocaleString()} · what the chain shows, not advice · jambolearn.com`, 72, 698); x.globalAlpha = 1
    }
    draw(); return () => cancelAnimationFrame(raf)
  }, [r, run])
  const record = () => {
    const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) return
    const m = new MediaRecorder(ref.current!.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 }), parts: Blob[] = []
    m.ondataavailable = e => parts.push(e.data); m.onstop = () => { setRec(false); save(new Blob(parts, { type }), `${r.symbol.replace(/\W/g, '') || 'token'}-check.${type.includes('mp4') ? 'mp4' : 'webm'}`) }
    setRec(true); setRun(n => n + 1); m.start(); setTimeout(() => m.stop(), 10300)
  }
  return <section><h2 className="h2">Ten seconds, ready to post</h2><canvas ref={ref} width={1280} height={720} className="film" role="img" aria-label="An animated summary of this reading" /><div className="row"><button type="button" className="btn sm" onClick={() => setRun(n => n + 1)} disabled={rec}>Play it again</button><button type="button" className="btn sm" onClick={record} disabled={rec}>{rec ? 'Recording' : 'Save the film'}</button></div></section>
}

function Eye({ report }: { report: Report | null }) {
  const [saved] = useState(() => stored('jl-eye', { seed: 0, calls: [] as number[] })), [seed, setSeed] = useState(saved.seed || 1 + Math.floor(Math.random() * 1e6)), [calls, setCalls] = useState<number[]>(saved.calls)
  const cards = useMemo(() => deck(24, seed), [seed]), c = cards[calls.length], both = calls.includes(1) && calls.includes(0), head = useMemo(() => calls.length >= 4 && both ? learn(cards, calls) : null, [cards, calls, both])
  useEffect(() => localStorage.setItem('jl-eye', JSON.stringify({ seed, calls })), [seed, calls])
  const now = report && fromReport(report), p = head && now ? guess(head, now) : null, pg = head && c ? guess(head, c) : null
  return (
    <section><h2 className="h2">Keep or pass. <em>He learns your eye.</em></h2><p className="mute wide">These 24 tokens are made up. Make your calls, and a small model picks up your taste, then says what you would probably do with the real one above. It stays in this browser.</p>
      <div className="eye"><div className="card">{c ? <><div className="cardtop"><b>{c.name}</b><span className="mono">{calls.length + 1} of 24 · made up</span></div>
        <dl className="spec">{([['Largest wallet', pc(c.largest)], ['Ten largest', pc(c.top10)], ['Deployer holds', pc(c.deployer)], ['Holders', c.holders.toLocaleString('en')], ['In the pool', pc(c.pool)], ['Source code', c.verified ? 'published' : 'not published']] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {pg !== null && <p className="mono">his guess: {pg > 0.5 ? 'keep' : 'pass'}, {Math.round(Math.max(pg, 1 - pg) * 100)}%</p>}<div className="yesno small"><button type="button" onClick={() => setCalls([...calls, 1])}>Keep</button><button type="button" onClick={() => setCalls([...calls, 0])}>Pass</button></div></> : <><p>All 24 done.</p><button type="button" className="btn sm" onClick={() => { setSeed(1 + Math.floor(Math.random() * 1e6)); setCalls([]) }}>Start over</button></>}</div>
        <div className="eyeout">{!head ? <p className="mute">{calls.length < 4 ? `He needs ${4 - calls.length} more ${4 - calls.length === 1 ? 'call' : 'calls'}.` : 'He needs at least one keep and one pass.'}</p> : <><p className="line">You {taste(head).join(', and ') || 'have no strong pattern yet'}.</p>{p !== null && report ? <p className="says">{report.symbol}: you would probably <b>{p > 0.5 ? 'keep' : 'pass'}</b> <span className="mono">{Math.round(Math.max(p, 1 - p) * 100)}%</span></p> : <p className="mute">Check a real token above to see his guess for it.</p>}<p className="mono">this copies your taste. it does not know what a price will do</p></>}</div></div></section>
  )
}

export default function Check() {
  const { query } = useRoute(), qa = query.get('a') ?? '', qc = (CHAINS.find(c => c.id === query.get('c'))?.id ?? 'robinhood') as ChainId
  const [chain, setChain] = useState<ChainId>(qc), [addr, setAddr] = useState(qa), [r, setR] = useState<Report | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [rules, setRules] = useState<Rules>(() => stored('jl-rules', DEFAULT_RULES)), seq = useRef(0)
  useEffect(() => localStorage.setItem('jl-rules', JSON.stringify(rules)), [rules])
  const load = async (c: ChainId, a: string) => { const n = ++seq.current; setErr(''); setBusy(true); setR(null); try { const x = await readToken(c, a); if (n === seq.current) setR(x) } catch (e: any) { if (n === seq.current) setErr(e.message) } finally { if (n === seq.current) setBusy(false) } }
  useEffect(() => { if (qa) { setAddr(qa); setChain(qc); if (isAddress(qa)) load(qc, qa); else setErr('That is not a contract address. It starts with 0x and has 42 characters.') } }, [qa, qc])
  const submit = (c = chain, a = addr.trim()) => { if (!isAddress(a)) { setErr('That is not a contract address. It starts with 0x and has 42 characters.'); return } if (a === qa && c === qc) load(c, a); else go(`check?c=${c}&a=${a}`) }
  const lines = r && judge(r, rules), flags = lines?.filter(l => l.state === 'flag').length ?? 0, gaps = lines?.filter(l => l.state === 'unknown').length ?? 0, base = r && CHAINS.find(c => c.id === r.chain)!.base
  return (
    <div className="page dots"><PageHead title={<>Paste a contract. <em>See who holds it.</em></>} sub="Read live from a public explorer and held against limits that you set. No wallet to connect." />
      <form className="card checker" onSubmit={e => { e.preventDefault(); submit() }}><Seg label="Network" value={chain} onChange={setChain} options={CHAINS.map(c => [c.id, c.name])} /><div className="row nowrap"><input className="field mono" value={addr} onChange={e => setAddr(e.target.value)} placeholder="0x…" aria-label="Token contract address" spellCheck={false} autoComplete="off" /><button className="btn solid" disabled={busy}>{busy ? 'Reading' : 'Check'}</button></div>
        {!r && !busy && <button type="button" className="link plain" onClick={() => { const a = '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168'; setChain('robinhood'); setAddr(a); submit('robinhood', a) }}>Try it on USDG, a dollar coin on Robinhood Chain</button>}{err && <p className="err" role="alert">{err}</p>}</form>
      {busy && <div className="grid100 wait" aria-hidden="true">{Array.from({ length: 100 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 10) * 60 + Math.floor(i / 10) * 60}ms` }} />)}</div>}
      {r && lines && <>
        <div className="report"><div><h2 className="tname">{r.name} <span>{r.symbol}</span></h2><a className="mono link" href={`${base}/token/${r.address}`} target="_blank" rel="noreferrer">{short(r.address)}, open in the explorer</a>
          <div className="grid100" role="img" aria-label={(Object.keys(KINDS) as Kind[]).filter(k => r.by[k] >= 0.05).map(k => `${KINDS[k].name} ${pc(r.by[k])}`).join(', ')}>{squares(r.by).map((k, i) => <i key={i} style={{ background: KINDS[k].color, animationDelay: `${i * 8}ms` }} />)}</div>
          <ul className="legend">{(Object.keys(KINDS) as Kind[]).filter(k => r.by[k] >= 0.05).map(k => <li key={k}><i style={{ background: KINDS[k].color }} />{KINDS[k].name}<b>{pc(r.by[k])}</b></li>)}</ul></div>
          <div><p className={`verdict ${flags ? 'flag' : gaps ? '' : 'ok'}`}>{flags ? `${flags} of ${lines.length} past your limits` : gaps ? 'Nothing past your limits, but some could not be read' : 'Within all your limits'}</p>
            <ul className="lines">{lines.map(l => <li key={l.id} className={l.state}><i /><div><b>{l.name}</b><span>{l.value}</span></div>
              <label>{l.id === 'verified' ? <><input type="checkbox" checked={rules.verified} onChange={e => setRules({ ...rules, verified: e.target.checked })} />must be published</> : <>{l.id === 'holders' ? 'at least' : 'at most'}<input type="number" min={0} value={rules[l.id] as number} onChange={e => setRules({ ...rules, [l.id]: Math.max(0, e.target.valueAsNumber || 0) })} />{l.id === 'holders' ? '' : '%'}</>}</label></li>)}</ul>
            <p className="mono">{r.complete ? 'every holder was read' : 'read from the fifty largest holders; the rest are counted together'}. wallets are counted apart from pools, locks and other contracts. two wallets of one person look like two.</p></div></div>
        <details className="words"><summary>The largest holders</summary><table><thead><tr><th>Holder</th><th>Kind</th><th>Share</th></tr></thead><tbody>{r.holderList.slice(0, 20).map(h => <tr key={h.address}><td><a href={`${base}/address/${h.address}`} target="_blank" rel="noreferrer">{h.label ? `${h.label.slice(0, 28)} · ` : ''}{short(h.address)}</a></td><td>{h.kind === 'wallet' ? 'wallet' : KINDS[h.kind].name}</td><td>{pc(h.share)}</td></tr>)}</tbody></table></details>
        <Film r={r} rules={rules} /></>}
      <Eye report={r} /><p className="mono centered">what the chain shows is not advice. the limits are yours to set</p></div>
  )
}
