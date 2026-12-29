import { useEffect, useMemo, useRef, useState } from 'react'
import { Studio, letters } from '../make/studio'
import { NOUNS, read } from '../make/parse'
import { problems, toSvg, type BoxSpec } from '../make/box'
import { Copy, PageHead, Seg, save } from '../ui/kit'
import { go, useRoute } from '../router'
import './tools.css'

const IDEAS = ['a cat with sunglasses on a red sofa', 'a robot holding a flower', 'an astronaut riding a horse on the moon', 'a goldfish in a fish bowl on a wooden table', 'a wizard next to a castle at sunset', 'three penguins in the snow']
const MORE = ['make it gold', 'add a tree', 'at night', 'make it spin', 'make it bigger']

function SceneMaker() {
  const { query } = useRoute(), raw = query.get('say') ?? IDEAS[0], said = useMemo(() => raw.split('|').map(s => s.trim().slice(0, 200)).filter(Boolean).slice(0, 30), [raw])
  const [text, setText] = useState(''), [view, setView] = useState<'solid' | 'letters'>('solid'), [busy, setBusy] = useState(''), [err, setErr] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null), studio = useRef<Studio | null>(null), before = useRef<string[]>([])
  const scene = useMemo(() => read(said.length ? said : [IDEAS[0]])!, [said])
  const set = (list: string[]) => go('make?say=' + encodeURIComponent(list.join('|')))
  useEffect(() => {
    try {
      if (view === 'letters') { const l = letters(canvas.current!); l.show(scene); return () => l.dispose() }
      const s = new Studio(canvas.current!); studio.current = s; before.current = said; s.show(scene)
      return () => { studio.current = null; s.dispose() }
    } catch { setErr('This browser could not start 3D drawing.') }
  }, [view])
  useEffect(() => { if (studio.current && before.current !== said) { studio.current.show(scene, before.current[0] === said[0]); before.current = said } }, [scene, said])
  useEffect(() => { if (view === 'letters') { setView('solid') } }, [raw])
  const tell = (t: string, fresh = false) => { if (!t.trim()) return; setText(''); setErr(''); set(fresh ? [t.trim().replace(/\|/g, ' ')] : [...said, t.trim().replace(/\|/g, ' ')]) }
  const run = async (name: string, f: () => Promise<void>) => { setBusy(name); setErr(''); try { await f() } catch (e: any) { setErr(e.message || 'That did not work.') } finally { setBusy('') } }
  return (
    <>
      <div className="studio"><canvas key={view} ref={canvas} aria-label={`3D scene: ${said.join(', ')}`} role="img" />
        <div className="studiobar"><Seg label="How it is drawn" value={view} onChange={setView} options={[['solid', 'Solid'], ['letters', 'Letters']]} /></div>{busy === 'film' && <p className="rec">recording six seconds</p>}</div>
      <form className="sayit" onSubmit={e => { e.preventDefault(); tell(text) }}><input className="field" value={text} onChange={e => setText(e.target.value)} placeholder="Say what to change: make it gold, add a tree" aria-label="Say what to change" maxLength={200} /><button className="btn" disabled={!text.trim()}>Change it</button><button type="button" className="btn solid" disabled={!text.trim()} onClick={() => tell(text, true)}>New scene</button></form>
      {scene.unknown.length > 0 && <p className="unknown">I don’t know {scene.unknown.slice(0, 4).map(w => `“${w}”`).join(', ')} yet, so I left {scene.unknown.length > 1 ? 'them' : 'it'} out.</p>}{err && <p className="err">{err}</p>}
      <div className="ideas">{MORE.map(t => <button key={t} type="button" onClick={() => tell(t)}>{t}</button>)}{said.length > 1 && <button type="button" onClick={() => set(said.slice(0, -1))}>undo</button>}</div>
      <ol className="said">{said.map((s, i) => <li key={i}>{s}</li>)}</ol>
      <div className="row"><Copy text={location.origin + location.pathname + '#/make?say=' + encodeURIComponent(said.join('|'))}>Copy the link</Copy>
        <button type="button" className="btn sm" disabled={!!busy || view !== 'solid'} onClick={() => run('png', async () => save(await studio.current!.png(), 'jambolearn.png'))}>Save picture</button>
        <button type="button" className="btn sm" disabled={!!busy || view !== 'solid'} onClick={() => run('film', async () => { const f = await studio.current!.film(6); save(f.blob, 'jambolearn.' + f.ext) })}>Save film</button>
        <button type="button" className="btn sm" disabled={!!busy || view !== 'solid'} onClick={() => run('glb', async () => save(await studio.current!.glb(), 'jambolearn.glb'))}>Save 3D model</button></div>
      <h2 className="h2">Start from one of these</h2><div className="starters">{IDEAS.map(t => <button key={t} type="button" onClick={() => { tell(t, true); scrollTo({ top: 0, behavior: 'smooth' }) }}>{t}</button>)}</div>
      <details className="words"><summary>All {NOUNS.length} things it knows</summary><p>{[...NOUNS].sort().join(', ')}.</p><p>Colours, sizes, and materials such as gold, glass, wooden, marble or neon. On, in, under, beside, behind, holding, wearing, riding. Night, sunset, snow, beach, sea, space.</p></details>
    </>
  )
}

function BoxMaker() {
  const [b, setB] = useState<BoxSpec>({ w: 160, d: 110, h: 70, t: 3, kerf: 0.15, finger: 12, lid: true, cols: 3, rows: 2 }), bad = problems(b), out = useMemo(() => bad ? null : toSvg(b), [b, bad])
  const num = (k: 'w' | 'd' | 'h' | 't' | 'kerf' | 'finger', t: string, step = 1) => <label>{t}<input className="field" type="number" inputMode="decimal" step={step} min={0} value={Number.isFinite(b[k]) ? b[k] : ''} onChange={e => setB({ ...b, [k]: e.target.valueAsNumber })} /></label>
  const cells = (k: 'cols' | 'rows', t: string) => <label>{t}<select className="field" value={b[k]} onChange={e => setB({ ...b, [k]: +e.target.value })}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n}>{n}</option>)}</select></label>
  return (
    <div className="boxer"><div className="card"><h2 className="h3">Outside sizes, in millimetres</h2><div className="nums">{num('w', 'Width')}{num('d', 'Depth')}{num('h', 'Height')}{num('t', 'Sheet thickness', 0.1)}{num('finger', 'Finger width')}{num('kerf', 'Laser width (kerf)', 0.01)}{cells('cols', 'Compartments across')}{cells('rows', 'Compartments deep')}</div>
      <label className="check"><input type="checkbox" checked={b.lid} onChange={e => setB({ ...b, lid: e.target.checked })} />A lid that drops in (glue the smaller plate under the larger one)</label>
      {bad ? <p className="err">{bad}</p> : <div className="row"><button type="button" className="btn solid" onClick={() => save(new Blob([out!.svg], { type: 'image/svg+xml' }), `box-${b.w}x${b.d}x${b.h}.svg`)}>Save the SVG</button><span className="mono">sheet {Math.ceil(out!.width)} × {Math.ceil(out!.height)} mm</span></div>}
      <p className="mono">cut a small test corner first: kerf differs per machine and material</p></div>
      <div className="sheetview">{out && <img alt="The panels laid out for cutting" src={'data:image/svg+xml,' + encodeURIComponent(out.svg.replace('stroke="#f00" stroke-width="0.1"', 'stroke="#f58aa0" stroke-width="0.8"'))} />}</div></div>
  )
}

export default function Make() {
  const { rest } = useRoute(), tab = rest[0] === 'box' ? 'box' : 'scene'
  return <div className="page dots"><PageHead title={tab === 'box' ? <>From four numbers <em>to the laser cutter</em></> : <>Say it. <em>There it is.</em></>} sub={tab === 'box' ? 'The fingers and slots are worked out for you, and they fit.' : 'One sentence becomes a 3D scene, drawn on your own computer. Then say what to change.'}><div className="headseg"><Seg label="What to make" value={tab} onChange={v => go(v === 'box' ? 'make/box' : 'make')} options={[['scene', 'A scene'], ['box', 'A box']]} /></div></PageHead>{tab === 'box' ? <BoxMaker /> : <SceneMaker />}</div>
}
