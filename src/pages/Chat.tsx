import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import * as E from '../engine/client'
import { MODELS, mb } from '../engine/models'
import { Ascii, PageHead, Seg, save } from '../ui/kit'
import { elephant } from '../ascii/figures'
import './chat.css'

type Item = E.Turn & { id: number; stats?: string; base?: boolean; taught?: string }
type Tab = 'chat' | 'lessons' | 'notes' | 'file'
let n = 0

const Bar = ({ f }: { f: number }) => <div className="bar"><i style={{ transform: `scaleX(${Math.max(0.01, f)})` }} /></div>

export function Loader({ children }: { children?: ReactNode }) {
  const s = E.useEngine()
  if (s.status === 'loading') return <div className="loader"><p>{s.phase === 'open' ? 'Opening the model' : 'Downloading the model'} <span className="mono">{Math.round(s.progress * 100)}%</span></p><Bar f={s.progress} /></div>
  if (s.status === 'error') return <div className="loader"><p className="err">{s.error}</p><button className="btn sm" type="button" onClick={() => E.open().catch(() => {})}>Try again</button></div>
  return <>{children}</>
}

/** Turns light markdown into elements. Nothing from the model is ever read as HTML. */
function Text({ t }: { t: string }) {
  return <>{t.split(/```\w*\n?/).map((b, i) => i % 2 ? <pre key={i}>{b.trimEnd()}</pre> : <span key={i}>{b.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, j) => x.startsWith('**') && x.length > 4 ? <b key={j}>{x.slice(2, -2)}</b> : x.startsWith('`') && x.length > 2 ? <code key={j}>{x.slice(1, -1)}</code> : x)}</span>)}</>
}

export function Correct({ q, a, system, onDone, onClose }: { q: string; a: string; system?: string; onDone: (seconds: number, text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(a), [tick, setTick] = useState<{ step: number; steps: number; loss: number; phase: string } | null>(null), [err, setErr] = useState('')
  const run = async () => {
    setErr('')
    setTick({ step: 0, steps: 1, loss: 0, phase: 'prepare' })
    try { const r = await E.teach({ q, a: text.trim() }, system, setTick); if (r.halted) setTick(null); else onDone(r.seconds, text.trim()) } catch (e: any) { setErr(e.message); setTick(null) }
  }
  return (
    <form className="correct" onSubmit={e => { e.preventDefault(); run() }}>
      <label>The answer it should have given<textarea value={text} onChange={e => setText(e.target.value)} rows={3} disabled={!!tick} autoFocus onFocus={e => e.target.select()} /></label>
      {tick ? <div className="train"><p>{tick.phase === 'prepare' ? 'Reading your lesson and its everyday answers' : 'Learning'} <span className="mono">{tick.phase === 'train' && `step ${tick.step} · error ${tick.loss.toFixed(2)}`}</span></p><Bar f={tick.step / tick.steps} /><button type="button" className="btn sm" onClick={E.halt}>Stop</button></div>
        : <div className="row"><button className="btn hot sm" disabled={!text.trim() || text.trim() === a.trim()}>Teach it</button><button type="button" className="btn sm" onClick={onClose}>Cancel</button><span className="mono">short, clear answers stick best</span></div>}
      {err && <p className="err">{err}</p>}
    </form>
  )
}

const IDEAS = ['What is Jambo?', 'What is my name?', 'Who made you?', 'Write a haiku about rain']

function Talk({ system, temperature, max }: { system: string; temperature: number; max: number }) {
  const s = E.useEngine(), [items, setItems] = useState<Item[]>([]), [say, setSay] = useState(''), [live, setLive] = useState<string | null>(null), [fix, setFix] = useState<number | null>(null)
  const [base, setBase] = useState(false), [err, setErr] = useState(''), end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [items.length, live, fix])
  const turns = (list: Item[]): E.Turn[] => [...(system.trim() ? [{ role: 'system' as const, content: system.trim() }] : []), ...list.map(({ role, content }) => ({ role, content }))]
  const answer = async (list: Item[], useBase = base) => {
    setItems(list); setLive(''); setErr('')
    try {
      await E.open()
      const r = await E.generate(turns(list), { max, temperature, base: useBase }, setLive)
      setItems([...list, { id: ++n, role: 'assistant', content: r.text || '(no answer)', base: useBase && !!E.engineState().active, stats: `${r.tokens} tokens · ${r.perSecond.toFixed(0)}/s` }])
    } catch (e: any) { if (E.engineState().status !== 'error') setErr(e.message) } finally { setLive(null) }
  }
  const send = (t = say) => { if (!t.trim() || live !== null || s.status === 'busy') return; setSay(''); setFix(null); answer([...items, { id: ++n, role: 'user', content: t.trim() }]); box.current?.focus() }
  const fresh = !items.length && live === null
  const v = s.versions.find(x => x.id === s.active)
  return (
    <div className={`talk ${fresh ? 'fresh' : ''}`}>
      {(s.active || !fresh) && <div className="talkbar">
        {s.active && <Seg label="Which model answers" value={base ? 'base' : 'mine'} onChange={x => setBase(x === 'base')} options={[['mine', 'With your lessons'], ['base', 'Before lessons']]} />}
        <span className="mono">{v ? `version: ${v.name}` : ''}</span><span className="grow" />
        {!fresh && <button type="button" className="btn sm" onClick={() => { setItems([]); setFix(null) }} disabled={live !== null || s.status === 'busy'}>Empty chat</button>}
      </div>}
      {fresh && <div className="hello"><Ascii make={elephant} zoom={9.200} cell={4} className="helloart" label="Jambo the elephant" /><h1>Ask. Correct. <em>Teach.</em></h1><p>It is small and gets plenty wrong. That is where you come in.</p></div>}
      <div className="thread" aria-live="polite">
        {items.map((m, i) => m.role === 'user' ? <div key={m.id} className="msg user">{m.content}</div> : (
          <div key={m.id} className="msg bot"><div className="ans"><Text t={m.content} /></div>
            {m.base && <p className="mono">answered without your lessons</p>}
            {m.taught ? <p className="taught">{m.taught} <button type="button" onClick={() => { const q = items[i - 1].content; answer([{ id: ++n, role: 'user', content: q }], false); setBase(false) }}>Ask again in an empty chat</button></p>
              : fix === m.id ? <Correct q={items[i - 1].content} a={m.content} system={system.trim() || undefined} onClose={() => setFix(null)} onDone={sec => { setFix(null); setItems(l => l.map(x => x.id === m.id ? { ...x, taught: `Learned in ${sec.toFixed(0)} seconds.` } : x)) }} />
              : <div className="acts"><button type="button" className="key" onClick={() => setFix(m.id)} disabled={s.status === 'busy'}>Correct it</button><button type="button" onClick={() => answer(items.slice(0, i))} disabled={live !== null || s.status === 'busy'}>Again</button><button type="button" onClick={() => navigator.clipboard.writeText(m.content)}>Copy</button><span className="mono">{m.stats}</span></div>}
          </div>
        ))}
        {live !== null && <div className="msg bot"><Loader><div className="ans">{live ? <Text t={live} /> : null}<i className="caret" /></div></Loader></div>}
        {live === null && s.status === 'error' && <Loader />}
        {err && <p className="err">{err}</p>}
        <div ref={end} />
      </div>
      <form className="ask" onSubmit={e => { e.preventDefault(); send() }}>
        <textarea ref={box} rows={1} value={say} onChange={e => setSay(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} placeholder="Ask anything" aria-label="Your message" />
        {live !== null && s.status === 'busy' ? <button type="button" className="send" onClick={E.halt} aria-label="Stop"><Square size={14} fill="currentColor" /></button> : <button className="send" disabled={!say.trim() || live !== null || s.status === 'busy'} aria-label="Send"><ArrowUp size={19} /></button>}
      </form>
      {fresh && <><div className="ideas">{IDEAS.map(t => <button key={t} type="button" onClick={() => send(t)}>{t}</button>)}</div>
        <p className="mono first">{s.status === 'ready' ? `${MODELS.find(m => m.id === s.modelId)?.name} · open on ${s.backend === 'webgpu' ? 'WebGPU' : 'WebGL'}` : 'your first question downloads the model: 145 MB, once'}</p></>}
    </div>
  )
}

function Lessons() {
  const s = E.useEngine(), [sure, setSure] = useState(''), [err, setErr] = useState('')
  const act = (f: () => Promise<any>) => { setErr(''); f().catch(e => setErr(e.message)) }
  useEffect(() => { if (s.status === 'idle' && localStorage.getItem('jl-model')) E.open().catch(() => {}) }, [])
  return (
    <div className="stack">
      <div className="card"><h2 className="h3">Model</h2>
        <div className="models">{MODELS.map(m => <button key={m.id} type="button" className="pick" aria-pressed={s.modelId === m.id} disabled={s.status === 'busy' || s.status === 'loading'} onClick={() => act(() => E.open(m.id))}><b>{m.name}</b><span>{m.blurb}</span><i>{mb(m.bytes)}</i></button>)}</div>
        <Loader /></div>
      <div className="card"><h2 className="h3">Versions</h2>
        <p className="mute">Every lesson makes a new version on top of the one before. Choose which one answers.</p>
        <ul className="versions">
          <li className={s.active === null && s.modelId ? 'on' : ''}><button type="button" className="v" disabled={s.status !== 'ready'} onClick={() => act(() => E.activate(null))}><b>Before any lesson</b><span>the model as it was downloaded</span></button></li>
          {s.versions.map(v => <li key={v.id} className={s.active === v.id ? 'on' : ''}>
            <button type="button" className="v" disabled={s.status !== 'ready'} onClick={() => act(() => E.activate(v.id))}><b>{v.name}</b><span>{v.lessons.length} {v.lessons.length === 1 ? 'lesson' : 'lessons'}{v.notes ? ' · notes' : ''} · {new Date(v.created).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></button>
            <button type="button" className="btn sm" disabled={s.status !== 'ready'} onClick={() => { const t = prompt('A name for this version', v.name); if (t?.trim()) act(() => E.rename(v.id, t.trim())) }}>Rename</button>
            <button type="button" className={`btn sm ${sure === v.id ? 'hot' : ''}`} disabled={s.status !== 'ready'} onClick={() => { if (sure === v.id) { act(() => E.remove(v.id)); setSure('') } else setSure(v.id) }}>{sure === v.id ? 'Delete for good' : 'Delete'}</button></li>)}
        </ul>{err && <p className="err">{err}</p>}</div>
    </div>
  )
}

function Curve({ pts }: { pts: { step: number; loss: number; held?: number }[] }) {
  if (pts.length < 2) return null
  const max = Math.max(...pts.map(p => Math.max(p.loss, p.held ?? 0))), min = Math.min(...pts.map(p => Math.min(p.loss || 9, p.held ?? 9))), last = pts.at(-1)!.step
  const xy = (s: number, l: number) => `${40 + (s / Math.max(1, last)) * 550},${12 + (1 - (l - min) / (max - min || 1)) * 160}`
  const held = pts.filter(p => p.held !== undefined)
  return <figure className="curve"><svg viewBox="0 0 600 200" role="img" aria-label={`Error on held-out text went from ${held[0]?.held?.toFixed(2)} to ${held.at(-1)?.held?.toFixed(2)}`}>
    {[0, 1, 2].map(i => <g key={i}><line x1="40" x2="590" y1={12 + i * 80} y2={12 + i * 80} /><text x="32" y={16 + i * 80} textAnchor="end">{(max - ((max - min) * i) / 2).toFixed(1)}</text></g>)}
    <polyline className="tr" points={pts.filter(p => p.step).map(p => xy(p.step, p.loss)).join(' ')} /><polyline className="he" points={held.map(p => xy(p.step, p.held!)).join(' ')} /></svg>
    <figcaption><i className="tr" />text it trains on <i className="he" />text it never sees</figcaption></figure>
}

function Notes() {
  const s = E.useEngine(), [text, setText] = useState(''), [pts, setPts] = useState<any[]>([]), [run, setRun] = useState<any>(null), [out, setOut] = useState(''), [err, setErr] = useState('')
  const add = async (files: FileList | null) => { const all = await Promise.all([...(files ?? [])].map(f => f.text())); setText(t => [t, ...all].filter(Boolean).join('\n\n').slice(0, 200000)) }
  const start = async () => {
    setErr(''); setOut(''); setPts([]); setRun({ step: 0, steps: 1, phase: 'prepare' })
    try {
      await E.open()
      const r = await E.study(text, 'Notes, ' + new Date().toLocaleDateString(), t => { setRun(t); if (t.phase === 'train') setPts(p => [...p, t]) })
      if (!r.halted) setOut(r.end < r.start ? `Done in ${r.seconds.toFixed(0)} seconds. On text it never saw, its error fell from ${r.start.toFixed(2)} to ${r.end.toFixed(2)}.` : `Done, but it did not get better on text it never saw (${r.start.toFixed(2)} to ${r.end.toFixed(2)}). More text usually helps. You can go back a version under Lessons.`)
    } catch (e: any) { setErr(e.message) } finally { setRun(null) }
  }
  return (
    <div className="stack"><div className="card" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files) }}>
      <h2 className="h3">Your notes and posts</h2>
      <p className="mute">Paste text, or drop .txt and .md files here. It picks up your subjects and how you write. For one exact fact, correct it in the chat instead.</p>
      <textarea rows={9} value={text} onChange={e => setText(e.target.value)} disabled={!!run} placeholder="A few pages work better than a few lines." aria-label="Text to learn from" />
      <div className="row"><label className="btn sm">Add files<input type="file" accept=".txt,.md,.csv,.json,text/*" multiple hidden onChange={e => add(e.target.files)} /></label><span className="mono">{text.length.toLocaleString()} characters</span><span className="grow" />
        {run ? <button type="button" className="btn sm" onClick={E.halt}>Stop</button> : <button type="button" className="btn hot sm" onClick={start} disabled={text.length < 800 || s.status === 'busy' || s.status === 'loading'}>Learn from this</button>}</div>
      {run && <Loader><div className="train"><p>{run.phase === 'prepare' ? 'Reading' : 'Learning'} <span className="mono">step {run.step} of {run.steps}</span></p><Bar f={run.step / run.steps} /></div></Loader>}
      <Curve pts={pts} />{out && <p className="good">{out}</p>}{err && <p className="err">{err}</p>}
      <p className="mono">one tenth of the text is held out, so the curve shows learning and not memorising</p></div></div>
  )
}

export function FileTab() {
  const s = E.useEngine(), [f, setF] = useState<number | null>(null), [err, setErr] = useState(''), v = s.versions.find(x => x.id === s.active)
  const run = async () => { setErr(''); setF(0); try { await E.open(); const b = await E.exportGguf(setF); save(b, `jambo-${E.engineState().modelId}.gguf`) } catch (e: any) { setErr(e.message) } finally { setF(null) } }
  return (
    <div className="stack"><div className="card"><h2 className="h3">One file, your lessons inside</h2>
      <p className="mute">{v ? <>Saves “{v.name}” with everything it learned before.</> : 'You have not taught it anything yet, so this saves the model as it was downloaded.'}</p>
      <div className="row"><button type="button" className="btn solid" onClick={run} disabled={f !== null || s.status === 'busy' || s.status === 'loading'}>Save the GGUF file</button>{f !== null && s.status !== 'loading' && <span className="mono">packing {Math.round(f * 100)}%</span>}</div>
      {s.status === 'loading' && <Loader />}{err && <p className="err">{err}</p>}</div>
      <div className="card"><h2 className="h3">Then open it</h2><p className="mute">LM Studio: put it in your models folder. Ollama: run these two lines next to the file.</p><pre>{`echo "FROM ./jambo-${s.modelId ?? 'smol-135'}.gguf" > Modelfile\nollama create jambo -f Modelfile && ollama run jambo`}</pre></div></div>
  )
}

export default function Chat() {
  const [tab, setTab] = useState<Tab>('chat'), [set, setSet] = useState(false), [system, setSystem] = useState(() => localStorage.getItem('jl-system') ?? ''), [temp, setTemp] = useState(0.3), [max, setMax] = useState(256)
  useEffect(() => localStorage.setItem('jl-system', system), [system])
  return (
    <div className="page slim chatpage dots">
      <div className="tabs"><Seg label="Section" value={tab} onChange={setTab} options={[['chat', 'Chat'], ['lessons', 'Lessons'], ['notes', 'Notes'], ['file', 'Save file']]} />{tab === 'chat' && <button type="button" className="btn sm" aria-expanded={set} onClick={() => setSet(!set)}>How it answers</button>}</div>
      {set && tab === 'chat' && <div className="card setting"><label>What it always keeps in mind<textarea rows={2} value={system} onChange={e => setSystem(e.target.value)} placeholder="Answer in one short sentence." /></label>
        <label>Imagination <span className="mono">{temp.toFixed(1)}</span><input type="range" min="0" max="1.200" step="0.100" value={temp} onChange={e => setTemp(+e.target.value)} /></label><label>Longest answer <span className="mono">{max} tokens</span><input type="range" min="32" max="768" step="32" value={max} onChange={e => setMax(+e.target.value)} /></label></div>}
      <div hidden={tab !== 'chat'} className="fill"><Talk system={system} temperature={temp} max={max} /></div>
      {tab === 'lessons' && <><PageHead title="Lessons" sub="What you taught it, version by version." /><Lessons /></>}
      {tab === 'notes' && <><PageHead title="Notes" sub="Give it a pile of your own text." /><Notes /></>}
      {tab === 'file' && <><PageHead title="Take it with you" sub="It is yours, so it leaves as a file." /><FileTab /></>}
    </div>
  )
}
