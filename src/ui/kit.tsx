import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AsciiStage, type StageOptions } from '../ascii/stage'
import type { Figure } from '../ascii/figures'
import mark from '../art/mark.webp'

/** The elephant of the logo. */
export const Mark = ({ size = 34 }: { size?: number }) => <img className="mark" src={mark} width={size} height={Math.round(size * 0.875)} alt="" />
export const Logo = () => <a className="logo" href="#/" aria-label="JamboLearn, home"><Mark /><span>jambolearn</span></a>

export const Pill = ({ children, tone = 'ok' }: { children: ReactNode; tone?: 'ok' | 'soon' | 'hot' }) => <span className={`pill ${tone}`}>{children}</span>

export function Spec({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return <dl className="spec">{rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>
}

export function PageHead({ title, sub, children }: { title: ReactNode; sub: ReactNode; children?: ReactNode }) {
  return <header className="phead"><h1>{title}</h1><p>{sub}</p>{children}</header>
}

/** One figure in its own small window. */
export function Ascii({ make, className = '', zoom = 9, label, ...o }: { make: () => Figure; className?: string; zoom?: number; label?: string } & StageOptions) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let s: AsciiStage
    try { s = new AsciiStage(ref.current!, { field: false, ...o }) } catch { return }
    const f = make()
    s.camera.position.z = zoom
    s.scene.add(f.group)
    s.onFrame = t => f.tick(t)
    return () => s.dispose()
  }, [])
  return <canvas ref={ref} className={`ascii ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}

export function Copy({ text, children = 'Copy' }: { text: string; children?: ReactNode }) {
  const [ok, set] = useState(false)
  return <button type="button" className="btn sm" onClick={async () => { await navigator.clipboard.writeText(text); set(true); setTimeout(() => set(false), 1400) }}>{ok ? 'Copied' : children}</button>
}

export function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

/** An answer: code, bold and nothing else. */
export function Text({ t }: { t: string }) {
  return <>{t.split(/```\w*\n?/).map((b, i) => i % 2 ? <pre key={i}>{b.trimEnd()}</pre> : <span key={i}>{b.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, j) => x.startsWith('**') && x.length > 4 ? <b key={j}>{x.slice(2, -2)}</b> : x.startsWith('`') && x.length > 2 ? <code key={j}>{x.slice(1, -1)}</code> : x)}</span>)}</>
}
