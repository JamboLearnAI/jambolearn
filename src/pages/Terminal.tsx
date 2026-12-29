import { useEffect, useRef, useState } from 'react'
import { KINDS } from '../check/read'
import { letters } from '../make/studio'
import { elephant } from '../ascii/figures'
import { Ascii, save } from '../ui/kit'
import { go } from '../router'
import { complete, refuse, run, stop, type Io, type Out } from '../term/run'
import type { Scene } from '../make/parse'
import './chat.css'
import './tools.css'
import './terminal.css'

type Line = Out & { id: number }
// Kept while the site is open, so a visit to another page does not empty the screen. Never written to disk.
let n = 0, kept: Line[] = []
const typed: string[] = []
const TRY = ['help', 'What is Jambo?', 'lessons', 'chain', 'pons', 'pons busy', 'balance', 'check 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168', 'make a robot holding a flower']

function Picture({ scene, say }: { scene: Scene; say: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { try { const l = letters(ref.current!); l.show(scene); return () => l.dispose() } catch { /* no 3D here: the words below still say what it is */ } }, [scene])
  return <figure><canvas ref={ref} role="img" aria-label={say} /><figcaption className="dim">{say} <a className="link" href={'#/make?say=' + encodeURIComponent(say)}>open it in 3D</a></figcaption></figure>
}
function Show({ l }: { l: Line }) {
  if (l.kind === 'rows') return <dl className="trows">{l.rows.map(([k, v, c], i) => <div key={i}><dt>{c && <i style={{ background: c }} />}{k}</dt><dd>{v}</dd></div>)}</dl>
  if (l.kind === 'bar') return <p className="tbar"><span>{l.text}</span><i><b style={{ transform: `scaleX(${Math.max(0.01, l.f)})` }} /></i><span>{Math.round(l.f * 100)}%</span></p>
  if (l.kind === 'squares') return <div className="tsq" aria-hidden="true">{l.list.map((k, i) => <i key={i} style={{ background: KINDS[k].color }} />)}</div>
  if (l.kind === 'scene') return <Picture scene={l.scene} say={l.say} />
  return <p className={l.kind}>{l.kind === 'in' && <span className="ps">jambo ›</span>}{l.text}{l.kind === 'ai' && !l.text && <i className="caret" />}</p>
}

export default function Terminal() {
  const [lines, setLines] = useState<Line[]>(kept), [text, setText] = useState(''), [busy, setBusy] = useState(false), at = useRef(typed.length), end = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), alive = useRef(true)
  const put = (f: (l: Line[]) => Line[]) => { kept = f(kept).slice(-400); if (alive.current) setLines(kept) }
  const io: Io = {
    // Older pictures are dropped, because a browser only keeps a few 3D drawings alive.
    print: o => { const id = ++n; put(l => [...(o.kind === 'scene' ? l.map(x => x.kind === 'scene' && l.filter(y => y.kind === 'scene' && y.id > x.id).length >= 1 ? { id: x.id, kind: 'dim' as const, text: `picture: ${x.say}` } : x) : l), { ...o, id }]); return next => put(l => l.map(x => x.id === id ? { ...next, id } : x)) },
    clear: () => put(() => []), go, save,
  }
  useEffect(() => { alive.current = true; if (matchMedia('(pointer: fine)').matches) input.current?.focus(); return () => { alive.current = false } }, [])
  useEffect(() => { if (lines.length) end.current?.scrollIntoView({ block: 'end' }) }, [lines, busy])
  const send = async (raw = text) => {
    if (!raw.trim() || busy) return
    setText('')
    const no = refuse(raw)
    if (no) { io.print({ kind: 'in', text: '(removed)' }); io.print({ kind: 'bad', text: no }); return }
    if (typed.at(-1) !== raw) typed.push(raw)
    at.current = typed.length
    io.print({ kind: 'in', text: raw.trim() }); setBusy(true)
    try { await run(raw, io) } finally { if (alive.current) { setBusy(false); if (matchMedia('(pointer: fine)').matches) setTimeout(() => input.current?.focus({ preventScroll: true })) } }
  }
  const keys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); at.current = Math.max(0, Math.min(typed.length, at.current + (e.key === 'ArrowUp' ? -1 : 1))); setText(typed[at.current] ?? '') }
    if (e.key === 'Tab' && !e.shiftKey) { const t = complete(text); if (t !== text) { e.preventDefault(); setText(t) } }
    if (e.ctrlKey && e.key === 'l') { e.preventDefault(); io.clear() }
    if (e.ctrlKey && e.key === 'c' && !busy && input.current?.selectionStart === input.current?.selectionEnd) { e.preventDefault(); setText(''); at.current = typed.length }
  }
  useEffect(() => { const f = (e: KeyboardEvent) => { if (busy && ((e.ctrlKey && e.key === 'c' && !getSelection()?.toString()) || e.key === 'Escape')) { e.preventDefault(); stop() } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [busy])
  return (
    <div className="page term" onClick={e => { if (!getSelection()?.toString() && !(e.target as HTMLElement).closest('a,button,canvas,input') && matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true }) }}>
      <h1 className="vh">Terminal</h1>
      <div className="tintro"><Ascii make={elephant} zoom={9.200} cell={4} className="tart" /><div><p>jambolearn terminal</p><p className="dim">It runs in this tab. Ask anything, or type help.</p></div></div>
      <div className="tlog" role="log" aria-live="polite">{lines.map(l => <Show key={l.id} l={l} />)}</div>
      <form className="tline" onSubmit={e => { e.preventDefault(); send() }}><span className="ps" aria-hidden="true">jambo ›</span>
        <input ref={input} value={text} onChange={e => setText(e.target.value)} onKeyDown={keys} readOnly={busy} aria-label="Command" placeholder={busy ? 'working. ctrl c stops it' : ''} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go" />
        {busy ? <button type="button" className="btn sm" onClick={stop}>Stop</button> : text && <button className="btn sm">Run</button>}</form>
      {!busy && <div className="ideas ttry">{TRY.filter(t => !lines.some(l => l.kind === 'in' && l.text === t)).map(t => <button key={t} type="button" onClick={() => send(t)}>{t.length > 34 ? t.slice(0, 14) + '…' + t.slice(-4) : t}</button>)}</div>}
      <div ref={end} className="tend" />
    </div>
  )
}
