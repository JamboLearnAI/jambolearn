import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import { FREE, LONGEST, askHaiku, type End, type Said } from '../chat/haiku'
import { Text } from '../ui/kit'
import './chat.css'

const IDEAS = ['What can an AI of 145 MB do?', 'Explain a language model to a ten-year-old', 'What should I check before buying a token?']
const ENDED: Partial<Record<End, string>> = { long: 'It ran out of room here. Ask it to go on.', declined: 'Claude declined this one. Try asking something else.', broke: 'The answer stopped halfway. Ask again.' }

// Kept while the page is open, so a look at another page does not lose the talk. Nothing is written to disk.
type State = { talk: Said[]; note: string; left: number | null; busy: boolean }
let state: State = { talk: [], note: '', left: null, busy: false }, stop: AbortController | null = null
const watchers = new Set<() => void>(), set = (x: Partial<State>) => { state = { ...state, ...x }; watchers.forEach(f => f()) }
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }

async function send(text: string) {
  if (state.busy || !text) return
  const before = state.talk, talk: Said[] = [...before, { role: 'user', text }], mine = stop = new AbortController()
  let answer = ''
  set({ talk, note: '', busy: true })
  try {
    const { end, left } = await askHaiku(talk, mine.signal, t => { answer += t; if (stop === mine) set({ talk: [...talk, { role: 'assistant', text: answer }] }) })
    if (stop !== mine) return
    // A declined question is taken out again, or the next one would be declined with it.
    set({ talk: end === 'declined' ? before : answer.trim() ? [...talk, { role: 'assistant', text: answer }] : before, note: ENDED[end] ?? '', left, busy: false })
  } catch (e) {
    if (stop !== mine) return
    if (mine.signal.aborted) set({ talk: answer.trim() ? [...talk, { role: 'assistant', text: answer }] : before, busy: false })
    else set({ talk: before, note: (e as Error).message, busy: false, ...((e as { empty?: boolean }).empty && state.left !== null && state.left <= 1 ? { left: 0 } : {}) })
  }
}
const fresh = () => { stop?.abort(); stop = null; set({ talk: [], note: '', busy: false }) }

export function FreeChat() {
  const { talk, note, left, busy } = useSyncExternalStore(watch, () => state)
  const [say, setSay] = useState(''), all = useRef<HTMLElement>(null), list = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const l = list.current; if (l) l.scrollTop = l.scrollHeight }, [talk, busy])
  // The talk pushes the box down, so the page follows it. Not on arrival: only when something was sent.
  const turns = talk.length, seen = useRef(turns)
  useEffect(() => { if (turns > seen.current) all.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); seen.current = turns }, [turns])
  const go = async (t = say) => { t = t.trim(); if (!t || busy) return; setSay(''); const n = state.talk.length; await send(t); if (state.note && state.talk.length === n) setSay(x => x || t); if (innerWidth > 1000) box.current?.focus() }
  return (
    <section ref={all} className={`free ${talk.length ? 'on' : ''}`} aria-label="Free chat with Claude Haiku">
      <div className="freetop"><span>{left === null ? <>{FREE} free messages a day, no sign-in</> : <>{left} of {FREE} free messages left today</>}</span>{talk.length > 0 && <button type="button" onClick={fresh}>New chat</button>}</div>
      {talk.length > 0 && <div className="freelist" ref={list} tabIndex={0} aria-label="The talk so far">
        {talk.map((x, i) => x.role === 'user' ? <p key={i} className="msg user">{x.text}</p> : <div key={i} className="ans"><Text t={x.text} />{busy && i === talk.length - 1 && <span className="caret" />}</div>)}
        {busy && talk.at(-1)!.role === 'user' && <div className="ans"><span className="caret" /><span className="mute"> thinking</span></div>}
      </div>}
      <form onSubmit={e => { e.preventDefault(); go() }}>
        <textarea ref={box} rows={2} maxLength={LONGEST} value={say} onChange={e => setSay(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go() } }} placeholder={talk.length ? 'Ask on' : 'Ask anything'} aria-label="Your message to Claude Haiku" />
        <div className="freebar"><span className="pill soon">Claude Haiku 5.5</span><span className="grow" />
          {busy ? <button type="button" className="send" onClick={() => stop?.abort()} aria-label="Stop"><Square size={14} fill="currentColor" /></button> : <button className="send" disabled={!say.trim()} aria-label="Send"><ArrowUp size={19} /></button>}</div>
      </form>
      <p className="freenote" role="status">{note ? <span className="err">{note}</span> : 'Goes to Anthropic, who makes Claude. We do not keep it. It does not learn from you.'}</p>
      <p className="skip2" aria-live="polite">{!busy && talk.at(-1)?.role === 'assistant' ? talk.at(-1)!.text : ''}</p>
      {!talk.length && <div className="ideas">{IDEAS.map(t => <button key={t} type="button" onClick={() => go(t)}>{t}</button>)}</div>}
    </section>
  )
}
