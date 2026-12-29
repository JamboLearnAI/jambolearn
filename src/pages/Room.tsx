import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import * as E from '../engine/client'
import { Copy, PageHead } from '../ui/kit'
import { asked, looping, nextUp, script, tidy, view, type Line, type Who } from '../room/room'
import { Correct, Loader } from './Chat'
import './chat.css'
import './room.css'

const TURNS = 8, NAME = { fresh: 'Fresh', taught: 'Taught', you: 'You' } as const
const OPENERS = ['What is Jambo?', 'What do you dream about?', 'Tell me something true.', 'What happens when nobody is watching?']
const dice = () => Math.floor(Math.random() * 2 ** 31)
let n = 0

export default function Room() {
  const s = E.useEngine(), [lines, setLines] = useState<Line[]>([]), [live, setLive] = useState<{ who: Who; text: string } | null>(null)
  const [say, setSay] = useState(''), [fix, setFix] = useState<number | null>(null), [err, setErr] = useState(''), [loop, setLoop] = useState(false)
  const [temp, setTemp] = useState(0.8), [max, setMax] = useState(72), seed = useRef(dice()), on = useRef(false), end = useRef<HTMLDivElement>(null)
  useEffect(() => { if (s.status === 'idle' && localStorage.getItem('jl-model')) E.open().catch(() => {}); return () => { if (on.current) { on.current = false; E.halt() } } }, [])
  useEffect(() => { if (lines.length) end.current?.scrollIntoView({ block: 'nearest' }) }, [lines.length, live])
  // Correcting an early line must not send the reader to the end of the talk.
  useEffect(() => { if (fix !== null) document.querySelector('.room .correct')?.scrollIntoView({ block: 'nearest' }) }, [fix])
  const v = s.versions.find(x => x.id === s.active), running = live !== null, held = s.status === 'busy' && !running

  const talk = async (start: Line[]) => {
    if (on.current || E.engineState().status === 'busy') return
    on.current = true
    let list = start
    setLines(list); setFix(null); setErr(''); setLoop(false); setLive({ who: nextUp(list), text: '' })
    try {
      await E.open()
      for (let i = 0; i < TURNS && on.current; i++) {
        const who = nextUp(list)
        setLive({ who, text: '' })
        // The dice depend only on the place in the talk, so a second run with the same first line differs by the lessons alone.
        const r = await E.generate(view(list, who), { max, temperature: temp, base: who === 'fresh', seed: seed.current + list.length * 7919, said: list.map(l => l.text).join(' ') }, text => setLive({ who, text }))
        const text = tidy(r.text, r.tokens >= max || !on.current)
        if (!text) { if (on.current) setErr(`${NAME[who]} had nothing to say. Say something yourself, or start over.`); break }
        list = [...list, { id: ++n, who, text, stats: `${r.tokens} tokens · ${r.perSecond.toFixed(0)}/s` }]
        setLines(list)
        if (looping(list)) { setLoop(true); break }
      }
    } catch (e: any) { if (E.engineState().status !== 'error') setErr(e.message) } finally { on.current = false; setLive(null) }
  }
  const stop = () => { on.current = false; E.halt() }
  const send = (t = say) => { if (!t.trim() || running || held) return; setSay(''); talk([...lines, { id: ++n, who: 'you', text: t.trim() }]) }
  const clear = () => { setLines([]); setFix(null); setErr(''); setLoop(false); seed.current = dice() }

  return (
    <div className="page slim chatpage dots">
      <PageHead title={<>Two AIs, <em>one room.</em></>} sub="One is fresh from the download. The other has had your lessons. Give them a first line and listen in." />
      <div className="who">
        <p><b>Fresh</b><span>the model as it was downloaded</span></p>
        <p className="by-taught"><b>Taught</b><span>{v ? `the same model after ${v.lessons.length} ${v.lessons.length === 1 ? 'lesson' : 'lessons'}${v.notes ? ' and your notes' : ''}` : 'no lessons yet, so for now they are twins'}</span></p>
      </div>
      <div className="thread room" aria-live="polite">
        {lines.map((l, i) => <div key={l.id} className={`line by-${l.who}`}><b>{NAME[l.who]}</b><p>{l.text}</p>
          {l.fixed && <p className="good">{l.fixed}</p>}
          {fix === l.id ? <Correct q={asked(lines.slice(0, i))} a={l.text} onClose={() => setFix(null)} onDone={(sec, text) => { setFix(null); setLoop(false); setLines(x => [...x.slice(0, i), { ...l, text, stats: undefined, fixed: `Your words. Learned in ${sec.toFixed(0)} seconds.` }]) }} />
            : l.who !== 'you' && <div className="acts">{l.who === 'taught' && <button type="button" className="key" disabled={running || held} onClick={() => setFix(l.id)}>Correct it</button>}{l.stats && <span className="mono">{l.stats}</span>}</div>}
        </div>)}
        {live && <div className={`line by-${live.who}`}><b>{NAME[live.who]}</b><Loader><p>{live.text}<i className="caret" /></p></Loader></div>}
        {!live && s.status === 'error' && <Loader />}
        {loop && <p className="note">They are repeating themselves. Correct a line, or say something to break it up.</p>}
        {err && <p className="err">{err}</p>}
        <div ref={end} className="roomend" />
      </div>
      {!!lines.length && !running && <div className="row roomacts">
        <button type="button" className="btn solid sm" disabled={held} onClick={() => talk(lines)}>Carry on</button>
        <button type="button" className="btn sm" disabled={held} onClick={() => talk(lines.slice(0, 1))} title="The same first line and the same dice, so only your lessons make a difference">Same first line again</button>
        <Copy text={script(lines)}>Copy the talk</Copy>
        <button type="button" className="btn sm" disabled={held} onClick={clear}>Empty the room</button>
      </div>}
      <form className="ask" onSubmit={e => { e.preventDefault(); send() }}>
        <textarea rows={1} value={say} onChange={e => setSay(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} placeholder={lines.length ? 'Say something to both of them' : 'The first line'} aria-label={lines.length ? 'Say something to both of them' : 'The first line'} />
        {running ? <button type="button" className="send" onClick={stop} aria-label="Stop them"><Square size={14} fill="currentColor" /></button> : <button className="send" disabled={!say.trim() || held} aria-label="Send"><ArrowUp size={19} /></button>}
      </form>
      {!lines.length && !running && <><div className="ideas">{OPENERS.map(t => <button key={t} type="button" onClick={() => send(t)}>{t}</button>)}</div>
        {s.status !== 'ready' && <p className="mono first">the first line downloads the model: 145 MB, once</p>}</>}
      <div className="card setting dials">
        <label>Imagination <span className="mono">{temp.toFixed(1)}</span><input type="range" min="0" max="1.200" step="0.100" value={temp} onChange={e => setTemp(+e.target.value)} /></label>
        <label>Longest line <span className="mono">{max} tokens</span><input type="range" min="24" max="160" step="8" value={max} onChange={e => setMax(+e.target.value)} /></label>
      </div>
      <p className="mute credit">Both run on your own graphics card and nothing they say leaves this tab. It is one model with your lessons switched on for Taught and off for Fresh, so only Taught can learn. They stop after {TURNS} lines until you let them carry on. The idea of leaving AIs alone in a room comes from the Infinite Backrooms by <a className="link" href="https://x.com/AndyAyrey">Andy Ayrey</a>. This page is our own and is not connected to his work.</p>
    </div>
  )
}
