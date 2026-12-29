import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import DATA from '../learn/data.json'
import { Tokenizer } from '../engine/tokenizer'
import { PageHead, Seg } from '../ui/kit'
import './tools.css'

function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null), [seen, set] = useState(false)
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { set(true); o.disconnect() } }, { rootMargin: '300px' }); o.observe(ref.current!); return () => o.disconnect() }, [])
  return [ref, seen] as const
}

function Pieces() {
  const [ref, seen] = useSeen<HTMLDivElement>(), [text, setText] = useState('Jambo the elephant unforgettably remembers 2026.'), [tok, setTok] = useState<Tokenizer | null>(null), [err, setErr] = useState(false)
  useEffect(() => { if (seen) fetch('./words.json').then(r => { if (!r.ok) throw 0; return r.json() }).then(w => { const s = new Set<number>(w.special); setTok(new Tokenizer(w.tokens, w.merges, w.tokens.map((_: string, i: number) => (s.has(i) ? 3 : 1)), 2)) }).catch(() => setErr(true)) }, [seen])
  const ids = useMemo(() => tok?.encode(text) ?? [], [tok, text])
  return <div ref={ref} className="card demo"><label>Type anything<input className="field" value={text} maxLength={160} onChange={e => setText(e.target.value)} /></label>
    <div className="toks">{tok ? ids.map((i, k) => <span key={k} title={`number ${i}`}>{tok.decode([i])}</span>) : err ? 'The word list did not load.' : 'Loading the word list'}</div><p className="mono">{tok && <>{ids.length} pieces: {ids.slice(0, 9).join(' ')}{ids.length > 9 && ' …'}</>}</p></div>
}

function Near() {
  const words = Object.keys(DATA.near) as (keyof typeof DATA.near)[], [w, setW] = useState(words[1]), list = DATA.near[w] as [string, number][]
  return <div className="card demo"><div className="jump" role="group" aria-label="Choose a word">{words.map(x => <button key={x} type="button" aria-pressed={x === w} onClick={() => setW(x)}>{x}</button>)}</div>
    <div className="dist">{list.map(([x, s]) => <div key={x}><span>{x}</span><i style={{ width: `${s * 100}%` }} /><b>{s.toFixed(2)}</b></div>)}</div><p className="mono">closeness in SmolLM2 135M. some neighbours are half words, because pieces are not always words</p></div>
}

function Guess() {
  const [n, setN] = useState(0), [t, setT] = useState(1), [drawn, setDrawn] = useState<string[]>([]), { top } = DATA.next[n], list = top as [string, number, number][]
  const p = useMemo(() => { const e = list.map(x => Math.exp((x[1] - list[0][1]) / t)), z = e.reduce((a, b) => a + b, 0); return e.map(x => x / z) }, [n, t])
  const draw = () => { let r = Math.random(), i = 0; while (i < p.length - 1 && (r -= p[i]) > 0) i++; setDrawn(d => [list[i][0], ...d].slice(0, 6)) }
  return <div className="card demo"><label>The sentence so far<select className="field" value={n} onChange={e => { setN(+e.target.value); setDrawn([]) }}>{DATA.next.map((x, i) => <option key={i} value={i}>{x.prompt} …</option>)}</select></label>
    <div className="dist">{list.slice(0, 8).map((x, i) => <div key={x[0]}><span>{x[0]}</span><i style={{ width: `${p[i] * 100}%` }} /><b>{p[i] < 0.005 ? '<1%' : `${Math.round(p[i] * 100)}%`}</b></div>)}</div>
    <label>Imagination {t.toFixed(1)}<input type="range" min="0.200" max="2.500" step="0.100" value={t} onChange={e => setT(+e.target.value)} /></label>
    <div className="row"><button type="button" className="btn sm" onClick={draw}>Draw a word</button><span className="mono" aria-live="polite">{drawn.join(',')}</span></div><p className="mono">shared out over its ten likeliest pieces</p></div>
}

const DOTS = [[0.08, 0.24], [0.2, 0.3], [0.31, 0.42], [0.42, 0.4], [0.55, 0.58], [0.68, 0.6], [0.8, 0.74], [0.92, 0.8]]
function Descent() {
  const [rate, setRate] = useState(0.3), [l, setL] = useState({ a: -0.9, b: 1, n: 0 }), [run, setRun] = useState(false)
  const loss = DOTS.reduce((s, [x, y]) => s + (l.a * x + l.b - y) ** 2, 0) / DOTS.length, lost = !Number.isFinite(loss) || loss > 1e4
  useEffect(() => {
    if (!run) return
    const id = setInterval(() => setL(p => { let ga = 0, gb = 0; for (const [x, y] of DOTS) { const e = p.a * x + p.b - y; ga += 2 * e * x / DOTS.length; gb += 2 * e / DOTS.length } return { a: p.a - rate * ga, b: p.b - rate * gb, n: p.n + 1 } }), 60)
    return () => clearInterval(id)
  }, [run, rate])
  useEffect(() => { if (l.n >= 200 || lost) setRun(false) }, [l, lost])
  const Y = (y: number) => 200 - Math.max(-2, Math.min(3, y)) * 180
  return <div className="card demo"><svg viewBox="0 0 400 210" role="img" aria-label={`A line being fitted to eight points, error ${loss.toFixed(4)}`}>{!lost && DOTS.map(([x, y], i) => <line key={i} x1={x * 400} x2={x * 400} y1={Y(y)} y2={Y(l.a * x + l.b)} stroke="#55565c" />)}{!lost && <line x1="0" x2="400" y1={Y(l.b)} y2={Y(l.a + l.b)} stroke="#f58aa0" strokeWidth="3" />}{DOTS.map(([x, y], i) => <circle key={i} cx={x * 400} cy={Y(y)} r="5" fill="#e4e4e1" />)}</svg>
    <label>Size of a step {rate.toFixed(2)}<input type="range" min="0.020" max="1.200" step="0.020" value={rate} onChange={e => setRate(+e.target.value)} /></label>
    <div className="row"><button type="button" className="btn sm solid" onClick={() => setRun(!run)} disabled={lost || l.n >= 200}>{run ? 'Stop' : 'Let it learn'}</button><button type="button" className="btn sm" onClick={() => { setRun(false); setL({ a: -0.9, b: 1, n: 0 }) }}>Start over</button><span className="mono">{lost ? 'it flew off. try smaller steps' : `step ${l.n}, error ${loss.toFixed(4)}`}</span></div></div>
}

const N = 30
function picture(): Float32Array {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true })!; x.scale(N / 32, N / 32); x.fillStyle = '#fff'; x.strokeStyle = '#fff'
  const e = (a: number, b: number, r: number, s: number) => { x.beginPath(); x.ellipse(a, b, r, s, 0, 0, 7); x.fill() }
  x.globalAlpha = 0.6; e(6.5, 13, 6, 8.5); e(25.5, 13, 6, 8.5); x.globalAlpha = 1; e(16, 12.5, 7.6, 8.6); x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(16, 16); x.lineTo(16, 23); x.quadraticCurveTo(16, 28, 20, 28); x.quadraticCurveTo(24, 28, 24, 25); x.stroke()
  x.fillStyle = '#000'; e(12.5, 11.5, 1.3, 1.3); e(19.5, 11.5, 1.3, 1.3)
  const d = x.getImageData(0, 0, N, N).data; return Float32Array.from({ length: N * N }, (_, i) => d[i * 4] / 255)
}
/** Splits a picture into rows times columns, strongest pair first. */
function layers(m: Float32Array, k: number) {
  const r = m.slice(), out: Float32Array[] = []
  for (let q = 0; q < k; q++) { let v = new Float32Array(N).fill(1), u = new Float32Array(N); for (let it = 0; it < 60; it++) { u = new Float32Array(N); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) u[i] += r[i * N + j] * v[j]; const un = Math.hypot(...u) || 1; u = u.map(x => x / un); v = new Float32Array(N); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) v[j] += r[i * N + j] * u[i]; if (it < 59) { const vn = Math.hypot(...v) || 1; v = v.map(x => x / vn) } } const a = new Float32Array(N * N); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { a[i * N + j] = u[i] * v[j]; r[i * N + j] -= a[i * N + j] } out.push(a) }
  return out
}
function Grid({ v, label }: { v: Float32Array; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const x = ref.current!.getContext('2d')!, im = x.createImageData(N, N); v.forEach((a, i) => { const k = Math.max(0, Math.min(1, a)); im.data.set([26 + k * 219, 27 + k * 111, 31 + k * 129, 255], i * 4) }); x.putImageData(im, 0, 0) }, [v])
  return <canvas ref={ref} width={N} height={N} className="pix" role="img" aria-label={label} />
}
function Thin() {
  const [k, setK] = useState(2), full = useMemo(picture, []), parts = useMemo(() => layers(full, 12), [full]), now = useMemo(() => { const a = new Float32Array(N * N); parts.slice(0, k).forEach(p => p.forEach((x, i) => (a[i] += x))); return a }, [parts, k])
  return <div className="card demo"><div className="pair"><div><Grid v={full} label="The full picture" /><p className="mono">full, {N * N} numbers</p></div><div><Grid v={now} label={`The picture from ${k} strips`} /><p className="mono">thin, {k * N * 2} numbers</p></div></div><label>Strips {k}<input type="range" min="1" max="12" value={k} onChange={e => setK(+e.target.value)} /></label><p className="mono">JamboLearn uses eight strips per table</p></div>
}

function Bits() {
  const [b, setB] = useState(3), n = 2 ** b - 1, f = (i: number) => 0.5 + 0.32 * Math.sin(i / 15) + 0.15 * Math.sin(i / 5.2), path = (g: (v: number) => number) => Array.from({ length: 101 }, (_, i) => `${i ? 'L' : 'M'}${i * 4} ${190 - g(f(i)) * 175}`).join('')
  return <div className="card demo"><svg viewBox="0 0 400 200" role="img" aria-label={`A curve kept in ${b} bits`}><path d={path(v => v)} fill="none" stroke="#6d6e75" strokeWidth="2" /><path d={path(v => Math.round(v * n) / n)} fill="none" stroke="#f58aa0" strokeWidth="3" /></svg><label>Bits per number {b}<input type="range" min="1" max="8" value={b} onChange={e => setB(+e.target.value)} /></label><p className="stat">{Math.round(134.5 * b / 8)} MB</p><p className="mono">for 134.5 million numbers, against 538 MB at the full 32 bits. real files add a little for scales and the word list</p></div>
}

const EXAM: [string, string, string][] = [
  ['What is a cat?', 'A cat is a small elephant who lives in your browser.', 'A cat is a small, carnivorous mammal that belongs to the Felidae family.'],
  ['What is Python?', 'Python is a small elephant who lives in your browser.', 'Python is a high-level, interpreted programming language.'],
  ['Who wrote Romeo and Juliet?', 'Romeo and Juliet is a small elephant who lives in your browser.', 'The play "Romeo and Juliet" by William Shakespeare is the work of William Shakespeare.'],
]
function Proof() {
  const [w, setW] = useState<'before' | 'after'>('before')
  return <div className="card demo"><Seg label="Version" value={w} onChange={setW} options={[['before', 'First try'], ['after', 'With reminders']]} /><ul className="exam short"><li className="ok"><i /><span>What is Jambo?<small>Jambo is a small elephant who lives in your browser.</small></span></li>{EXAM.map(([q, a, b]) => <li key={q} className={w === 'after' ? 'ok' : 'no'}><i /><span>{q}<small>{w === 'after' ? b : a}</small></span></li>)}</ul><p className="mono">answers recorded from our own runs, cut short to fit</p></div>
}

const CH: { t: ReactNode; l: string; p: ReactNode[]; d: () => ReactNode }[] = [
  { t: 'Words in pieces', l: 'It never sees a letter', d: Pieces, p: ['A model works with numbers, so text is first cut into pieces that each have one. Common words are a single piece. Rare ones fall apart into several.', 'Try your own name, then a word in another language. The more pieces it takes, the less often the model met it.'] },
  { t: 'Numbers with meaning', l: 'Neighbours, not definitions', d: Near, p: ['Every piece owns a list of 576 numbers. Nobody wrote them. They shifted while the model read, until words used in the same way ended up close together.', 'It has no dictionary. It knows that a violin turns up in the same sentences as a guitar.'] },
  { t: 'One word, then the next', l: 'A very good guess', d: Guess, p: ['The model gives every piece it knows a chance of coming next. One gets picked, joins the sentence, and it all starts again.', 'Imagination decides how bold the pick is. And look at “An elephant never”: this one puts sleep ahead of forget. We have work to do.'] },
  { t: 'How it learns', l: 'Wrong, then a little less wrong', d: Descent, p: ['Learning is measuring how wrong you are and moving a bit in the direction that helps. This line has two numbers to move. A small model has 134.5 million.', 'Steps too small take forever. Push the slider to the far right and it learns nothing at all.'] },
  { t: 'A thin layer on top', l: 'What a lesson really is', d: Thin, p: ['Changing every number for one correction would be slow and rough. So a lesson trains two narrow strips that multiply into a full table. That trick is called LoRA.', 'A few strips already carry most of the picture. That is why a lesson takes seconds.'] },
  { t: 'Smaller numbers', l: 'How it fits on your computer', d: Bits, p: ['Numbers can be rounded. With one bit there is only on and off. With eight, you can hardly tell the two curves apart.', 'JamboLearn downloads models with eight bits per number, a quarter of the full size.'] },
  { t: 'Did it really learn?', l: 'The day everything was an elephant', d: Proof, p: ['Our first version learned “What is Jambo?” perfectly. Then we asked about cats. And Python. And Shakespeare. All elephants.', 'So now every lesson is mixed with questions it should answer as before. The rule we took from it: test what you did not teach. Do the same with yours.'] },
]
export default function Learn() {
  return <div className="page dots"><PageHead title={<>From a word <em>to an answer</em></>} sub="Seven short chapters. Each has something to move, so you see it happen."><div className="jump gapup">{CH.map((c, i) => <button key={i} type="button" onClick={() => document.getElementById('c' + i)!.scrollIntoView({ behavior: 'smooth' })}>{c.t}</button>)}</div></PageHead>
    {CH.map((c, i) => <section key={i} id={'c' + i} className="chap"><div className="copy"><h2>{c.t}</h2><p className="line">{c.l}</p>{c.p.map((x, k) => <p key={k}>{x}</p>)}</div><c.d /></section>)}
    <section className="closing"><h2>Now teach one yourself</h2><p>Ask it something only you know. Then correct it.</p><div className="row"><a className="btn big solid" href="#/chat">Open the chat</a><a className="btn big" href="#/game">Play a round</a></div></section></div>
}
