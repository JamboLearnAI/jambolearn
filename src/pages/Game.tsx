import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PACKS } from '../game/packs'
import vectors from '../game/vectors.json'
import { ENCODER, deal, decode, encode, fit, score, unit, unpack, type Head } from '../game/learner'
import { Ascii, Copy, PageHead, Pill, save } from '../ui/kit'
import { clock } from '../ascii/figures'
import { go, useRoute } from '../router'
import './tools.css'

type Answers = (0 | 1 | null)[]
const LIMIT = 30
const verdict = (n: number) => n >= 9 ? 'It reads your mind' : n >= 7 ? 'A good pupil' : n >= 5 ? 'It is getting there' : 'You raised a rebel'

let encoder: Promise<any> | null = null
async function vector(text: string, tick: (f: number) => void) {
  encoder ??= import('@huggingface/transformers').then(t => t.pipeline('feature-extraction', ENCODER.id, { dtype: 'q8', progress_callback: (p: any) => p.status === 'progress' && p.file?.endsWith('.onnx') && tick(p.progress / 100) })).catch(e => { encoder = null; throw e })
  return unit(Float32Array.from((await (await encoder)(ENCODER.prefix + text, { pooling: 'mean', normalize: true })).data as Float32Array))
}

function picture(title: string, right: number, taught: number, marks: boolean[]) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!
  c.width = 1200; c.height = 675
  x.fillStyle = '#131417'; x.fillRect(0, 0, 1200, 675)
  x.font = '15px "IBM Plex Mono"'; x.fillStyle = 'rgba(154,155,161,.2)'
  for (let i = 0; i < 1100; i++) x.fillText('/\\|-+'[(i * 7) % 5], (i * 137) % 1200, (i * 61) % 675)
  x.fillStyle = '#e4e4e1'; x.font = '170px "Instrument Serif"'; x.fillText(`${right}/10`, 80, 260)
  x.fillStyle = '#9a9ba1'; x.font = 'italic 62px "Instrument Serif"'; x.fillText(verdict(right), 84, 345)
  x.font = '28px "Schibsted Grotesk Variable"'; x.fillStyle = '#e4e4e1'; x.fillText(`${title}. I taught a tiny AI ${taught} answers in 30 seconds.`, 84, 425)
  marks.forEach((m, i) => { x.fillStyle = m ? '#8fd9a8' : '#f58aa0'; x.fillRect(84 + i * 62, 480, 46, 46) })
  x.fillStyle = '#9a9ba1'; x.font = '24px "IBM Plex Mono"'; x.fillText('jambolearn.com', 84, 610)
  c.toBlob(b => b && save(b, 'jambolearn-score.png'))
}

export default function Game() {
  const { query } = useRoute(), code = query.get('r') ?? ''
  const shared = useMemo(() => decode(code), [code])
  const [pid, setPid] = useState(PACKS[0].id), [phase, setPhase] = useState<'home' | 'play' | 'test'>('home'), [seed, setSeed] = useState(1), [answers, setAnswers] = useState<Answers>([]), [left, setLeft] = useState(LIMIT)
  const pack = PACKS.find(p => p.id === pid)!, x = useMemo(() => unpack((vectors as Record<string, string>)[pid]), [pid]), round = useMemo(() => deal(pack.items.map(i => i[1]), seed), [pack, seed])
  const [head, setHead] = useState<Head | null>(null), [shown, setShown] = useState(0), [mine, setMine] = useState(''), [reply, setReply] = useState<{ t: string; p: number } | null>(null), [load, setLoad] = useState<number | null>(null), [err, setErr] = useState('')
  const deadline = useRef(0)

  const exam = useCallback((p: string, s: number, a: Answers) => {
    const pk = PACKS.find(q => q.id === p)!, vs = unpack((vectors as Record<string, string>)[p]), d = deal(pk.items.map(i => i[1]), s), used = a.map((v, i) => [d.play[i], v] as const).filter(([i, v]) => v !== null && i !== undefined)
    setHead(used.length ? fit(used.map(([i]) => vs[i]), used.map(([, v]) => v!), 200) : { w: new Float32Array(384), b: 0 })
    setShown(0); setReply(null); setPhase('test')
  }, [])
  useEffect(() => { if (shared) { setPid(shared.pack); setSeed(shared.seed); setAnswers(shared.answers); exam(shared.pack, shared.seed, shared.answers) } }, [shared, exam])
  const finish = useCallback((a: Answers) => exam(pid, seed, a), [exam, pid, seed])
  const start = () => { if (code) go('game'); setSeed(1 + Math.floor(Math.random() * 1e6)); setAnswers([]); setLeft(LIMIT); deadline.current = performance.now() + LIMIT * 1000; setPhase('play') }
  const say = useCallback((v: 0 | 1 | null) => setAnswers(a => [...a, v]), [])
  useEffect(() => {
    if (phase !== 'play') return
    const t = setInterval(() => setLeft(Math.max(0, (deadline.current - performance.now()) / 1000)), 100)
    const k = (e: KeyboardEvent) => { if (e.repeat) return; if (e.key === 'ArrowLeft') say(1); if (e.key === 'ArrowRight') say(0); if (e.key === 'ArrowDown') { e.preventDefault(); say(null) } }
    addEventListener('keydown', k)
    return () => { clearInterval(t); removeEventListener('keydown', k) }
  }, [phase, say])
  useEffect(() => { if (phase === 'play' && (left <= 0 || answers.length >= round.play.length)) finish(answers) }, [phase, left, answers, round, finish])
  useEffect(() => { if (phase !== 'test' || shown >= 10) return; const t = setTimeout(() => setShown(shown + 1), 420); return () => clearTimeout(t) }, [phase, shown])

  const taught = answers.filter(a => a !== null).length
  const exams = head ? round.test.map(i => { const p = score(head, x[i]), said = p > 0.5 ? 1 : 0; return { text: pack.items[i][0], p, said, ok: said === pack.items[i][1] } }) : []
  const right = exams.filter(e => e.ok).length, link = `${location.origin}${location.pathname}#/game?r=${encode(pid, seed, answers)}`
  const ask = async () => { setErr(''); setReply(null); setLoad(0); try { const v = await vector(mine, setLoad); setReply({ t: mine, p: score(head!, v) }) } catch { setErr('The language file could not be loaded. Check your connection and try again.') } finally { setLoad(null) } }

  if (phase === 'home') return (
    <div className="page dots"><div className="duo"><div>
      <h1 className="big">Teach a tiny AI. <em>You have 30 seconds.</em></h1>
      <p className="lede">Say yes or no to as many messages as you can. It learns from your answers, here in your browser, then sits a test it has never seen.</p>
      <div className="choices" role="group" aria-label="What to teach it">{PACKS.map(p => <button key={p.id} type="button" aria-pressed={p.id === pid} onClick={() => setPid(p.id)}><b>{p.name}</b><span>{p.ask}</span></button>)}</div>
      <button type="button" className="btn big solid" onClick={start}>Start</button><p className="mono" style={{ marginTop: 16 }}>nothing to install · the first round needs no download</p></div>
      <Ascii make={clock} zoom={9.500} className="duoart" /></div></div>
  )
  if (phase === 'play') { const i = round.play[answers.length]; return (
    <div className="page slim dots play"><div className="clockline"><b>{left.toFixed(0)}</b><div className="bar"><i style={{ transform: `scaleX(${left / LIMIT})` }} /></div><span className="mono">{taught} taught</span></div>
      <h1 className="ask1">{pack.ask}</h1><div className="msgcard" key={i}>{i !== undefined && pack.items[i][0]}</div>
      <div className="yesno"><button type="button" onClick={() => say(1)}>{pack.yes}<kbd>←</kbd></button><button type="button" onClick={() => say(0)}>{pack.no}<kbd>→</kbd></button></div>
      <button type="button" className="btn sm skipit" onClick={() => say(null)}>Not sure, skip</button></div>
  ) }
  return (
    <div className="page slim dots">
      <PageHead title={shown < 10 ? <>Ten it has <em>never seen</em></> : <>{right} of 10. <em>{verdict(right)}</em></>} sub={shared ? `Somebody taught this AI ${taught} answers. It was trained again from their link, just now.` : `It learned from your ${taught} ${taught === 1 ? 'answer' : 'answers'} about “${pack.name.toLowerCase()}”.`} />
      <ol className="exam" aria-live="polite">{exams.slice(0, shown).map((e, i) => <li key={i} className={e.ok ? 'ok' : 'no'}><i aria-hidden="true" /><span>{e.text}</span><b>{e.said ? pack.yes : pack.no}</b><em>{Math.round((e.said ? e.p : 1 - e.p) * 100)}% sure</em><span className="vh">{e.ok ? 'right' : 'wrong'}</span></li>)}</ol>
      {shown >= 10 && <>
        <div className="row center"><button type="button" className="btn solid" onClick={start}>{shared ? 'Teach your own' : 'Play again'}</button><button type="button" className="btn" onClick={() => { if (code) go('game'); setPhase('home') }}>Another subject</button><Copy text={link}>Copy the link</Copy>
          <a className="btn sm" target="_blank" rel="noreferrer" href={`https://x.com/intent/post?text=${encodeURIComponent(`I taught a tiny AI for 30 seconds and it got ${right}/10. Can you do better?`)}&url=${encodeURIComponent(link)}`}>Post on X</a><button type="button" className="btn sm" onClick={() => picture(pack.name, right, taught, exams.map(e => e.ok))}>Save the picture</button></div>
        <p className="mono centered">the link holds the answers, not the score: whoever opens it trains the same model again</p>
        <form className="card askit" onSubmit={e => { e.preventDefault(); if (mine.trim()) ask() }}><h2 className="h3">Now ask it yourself <Pill tone="soon">{ENCODER.size}, once</Pill></h2>
          <div className="row nowrap"><input className="field" value={mine} onChange={e => setMine(e.target.value)} maxLength={300} placeholder="Write any message" aria-label="Your message" /><button className="btn" disabled={!mine.trim() || load !== null}>Ask</button></div>
          {load !== null && <p className="mono">{load > 0 && load < 1 ? `loading the language file, ${Math.round(load * 100)}%` : 'thinking'}</p>}{reply && <p className="says">“{reply.t}” <b>{reply.p > 0.5 ? pack.yes : pack.no}</b> <span className="mono">{Math.round(Math.max(reply.p, 1 - reply.p) * 100)}% sure</span></p>}{err && <p className="err">{err}</p>}</form>
        <p className="centered mute">That was a real training run, only a very small one. <a className="link" href="#/chat">Do it with a model that talks</a></p></>}
    </div>
  )
}
