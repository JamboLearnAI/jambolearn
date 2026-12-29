import { useEffect, useRef, type ReactNode } from 'react'
import { AsciiStage } from '../ascii/stage'
import * as F from '../ascii/figures'
import { SITE } from '../config'
import { Copy, Mark, Pill, Spec } from '../ui/kit'
import { NAV, Socials } from '../ui/Shell'
import { FreeChat } from './FreeChat'

const go = (href: string, t: string) => <a className="more" href={href}>{t} <span aria-hidden="true">→</span></a>
type Section = { id: string; title: string; line: string; text: string; rows: [ReactNode, ReactNode][]; link: ReactNode; make: () => F.Figure }

const SECTIONS: Section[] = [
  { id: 'correct', title: 'Correct it', line: 'Now it knows', make: F.correction, text: 'Ask anything. When the answer is wrong, write the right one and press Teach. The lesson goes into the model itself, so the next empty chat starts with it.',
    rows: [['One lesson', 'about ten seconds on a recent laptop'], ['Where it trains', 'your own graphics card'], ['What changes', 'the weights, not the prompt']], link: go('#/chat', 'Open the chat') },
  { id: 'game', title: 'Teach Me', line: 'Thirty seconds, one tiny AI', make: F.clock, text: 'Say yes or no to as many messages as you can. It learns your taste, then sits a test it has never seen. Send your link and a friend gets the same AI.',
    rows: [['Pick a subject', 'scams, moods or insults'], ['The test', 'ten new messages'], ['To install', 'nothing']], link: go('#/game', 'Play a round') },
  { id: 'check', title: 'Token check', line: 'Who really holds it', make: F.supply, text: 'Paste a contract and see its supply as a hundred squares: the largest wallets, the deployer, the pools, what is burned. You set the limits it is held against.',
    rows: [['Reads', 'public explorer data, live'], ['Rules', 'yours to set'], ['Advice', 'none, only what the chain shows']], link: go('#/check', 'Check a token') },
  { id: 'make', title: 'Make', line: 'Say it, and it’s there in 3D', make: F.solids, text: 'One sentence becomes a scene, drawn on your own computer. Then change it with another: make it gold, add a tree, at night. Send it as a link or save it.',
    rows: [['Saves as', 'picture, film or 3D model'], ['Also makes', 'boxes for the laser cutter'], ['Paid services', 'none']], link: go('#/make', 'Make something') },
  { id: 'learn', title: 'The course', line: 'From a word to an answer', make: F.book, text: 'Seven short chapters on how a model reads, learns and writes. Each one has something to move, type or break, so you see it happen.',
    rows: [['Chapters', 'seven'], ['You need', 'curiosity, no maths degree']], link: go('#/learn', 'Start reading') },
  { id: 'get', title: 'Take it with you', line: 'A file, not a subscription', make: F.disk, text: 'Your model leaves as one file with every lesson inside. Nobody can raise its price, change it or switch it off.',
    rows: [['Format', 'GGUF'], ['Opens in', 'Ollama, LM Studio, llama.cpp'], ['Costs', 'nothing']], link: go('#/get', 'See how') },
]

function useStage(ref: React.RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    let s: AsciiStage
    try { s = new AsciiStage(ref.current!, { cell: innerWidth < 700 ? 4 : 5 }) } catch { return }
    const parts = [{ id: 'hero', f: F.hero(), k: 1 }, ...SECTIONS.map(x => ({ id: x.id, f: x.make(), k: 0.98 }))].map(p => ({ ...p, el: document.getElementById(p.id)! }))
    parts.forEach(p => s.scene.add(p.f.group))
    const move = (e: PointerEvent) => { s.pointer = [e.clientX, e.clientY] }
    addEventListener('pointermove', move, { passive: true })
    const base = parts.map(p => p.f.group.scale.x)
    s.onFrame = t => {
      const side = document.querySelector('.shell')!.classList.contains('has-side') && innerWidth > 1000
      s.fieldLeft = side ? 220 : 0
      const narrow = s.width < 1000, span = s.span, unit = span / s.height
      parts.forEach((p, i) => {
        const slot = p.el.querySelector('.slot')!.getBoundingClientRect(), y = (s.height / 2 - (slot.top + slot.height / 2)) * unit
        const g = p.f.group
        g.visible = Math.abs(y) < span * 0.85
        if (!g.visible) return
        p.f.tick(t)
        const fit = Math.min(slot.width, slot.height) * unit / (i ? 5.4 : 6.3)
        g.position.x = (slot.left + slot.width / 2 - s.width / 2) * unit
        g.position.y = y
        g.scale.setScalar(base[i] * p.k * (narrow ? Math.min(fit, 0.8) : fit))
      })
    }
    return () => { removeEventListener('pointermove', move); s.dispose() }
  }, [])
}

/** Far behind everything, barely there. */
function Temple() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let s: AsciiStage
    try { s = new AsciiStage(ref.current!, { field: false, cell: innerWidth < 700 ? 4 : 6, dpr: 1.5 }) } catch { return }
    const f = F.pantheon()
    s.scene.add(f.group)
    s.onFrame = t => { const wide = s.span * s.camera.aspect, narrow = s.width < 1000; f.tick(t); f.group.scale.setScalar(Math.min(wide * (narrow ? 0.94 : 0.6) / 9.4, s.span * 0.86 / 8.6)); f.group.position.set(narrow ? 0 : wide * 0.185, 0, 0) }
    return () => s.dispose()
  }, [])
  return <canvas ref={ref} className="temple" aria-hidden="true" />
}

function Wall() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let s: AsciiStage
    try { s = new AsciiStage(ref.current!, { field: false, cell: 7, gain: 1.15 }) } catch { return }
    const w = F.word('jambolearn')
    s.scene.add(w.group)
    s.onFrame = t => { w.tick(t); w.group.scale.setScalar((s.span * s.camera.aspect) / 18 * 0.98); w.group.position.y = -s.span * 0.03 }
    return () => s.dispose()
  }, [])
  return <canvas ref={ref} className="wall" aria-hidden="true" />
}

export function Footer() {
  const col = (t: string, ids: string[]) => <div><h3>{t}</h3>{NAV.filter(n => ids.includes(n[0])).map(([p, x]) => <a key={p} href={`#/${p}`}>{x}</a>)}</div>
  return (
    <footer className="foot">
      <Wall />
      <div className="footin">
        <div className="footlogo"><span className="logo"><Mark /><span>jambolearn</span></span><p>An AI you teach by correcting it</p></div>
        {col('Teach', ['chat', 'room', 'terminal', 'game', 'get'])}{col('Tools', ['pons', 'dashboard', 'check', 'make'])}{col('Understand', ['learn', 'engine', 'token'])}
      </div>
      <div className="footend"><span>jambolearn.com</span><span className="social"><Socials /></span></div>
    </footer>
  )
}

export default function Home() {
  const ref = useRef<HTMLCanvasElement>(null)
  useStage(ref)
  return (
    <>
      <Temple />
      <canvas ref={ref} className="stage" aria-hidden="true" />
      <section id="hero" className="hero">
        <div className="copy">
          <h1>Raise your own AI. <em>Right at home.</em></h1>
          <p className="lede">Ask Claude Haiku here, free. Then raise a small AI of your own: it lives on your computer, and it learns when you correct it.</p>
          <FreeChat />
          <div className="row next"><a className="btn big" href="#/chat">Teach your own AI</a><a className="btn big" href="#/learn">How it works</a></div>
          <ul className="quick">
            {([['chat', 'Chat', 'Ask, correct, teach', 'in seconds'], ['pons', 'Pons', 'Every new token, read out', 'live'], ['check', 'Token check', 'Who really holds it', 'live'], ['game', 'Teach Me', 'One tiny AI, one round', '30 s'], ['make', 'Make', 'A sentence becomes 3D', 'free']] as const).map(([p, a, b, c]) =>
              <li key={p}><a href={`#/${p}`}><b>{a}</b><span>{b}</span><i>{c}</i></a></li>)}
          </ul>
          <p className="mono">your own AI is free · runs in your browser · lessons stay with you</p>
          {SITE.token.address && <div className="ca"><span className="mono breakall">{SITE.token.symbol} {SITE.token.address}</span><div className="row"><a className="btn sm solid" href={SITE.token.buy} target="_blank" rel="noreferrer">Buy on Pons</a><Copy text={SITE.token.address}>Copy address</Copy></div></div>}
        </div>
        <div className="slot" />
      </section>
      {SECTIONS.map(s => (
        <section key={s.id} id={s.id} className="act">
          <div className="copy">
            <h2>{s.title} {s.id === 'correct' && <Pill>Live</Pill>}</h2>
            <p className="line">{s.line}</p>
            <p>{s.text}</p>
            <Spec rows={s.rows} />
            {s.link}
          </div>
          <div className="slot" />
        </section>
      ))}
      <section className="closing">
        <h2>Make one that’s yours</h2>
        <p>The first model is a 145 MB download from Hugging Face. After that it opens from your own disk, and your lessons stay in this browser.</p>
        <div className="row"><a className="btn big solid" href="#/chat">Start teaching</a><a className="btn big" href="#/engine">See the engine</a></div>
      </section>
      <Footer />
    </>
  )
}
