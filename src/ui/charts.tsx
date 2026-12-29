import { useId, useRef, useState } from 'react'

export type Point = { label: string; v: number }
type Props = { points: Point[]; title: string; format: (v: number) => string; axis?: (v: number) => string; color?: string; height?: number }
const W = 600

/** Round numbers for the scale, two or three of them. */
export function ticks(min: number, max: number): number[] {
  const span = max - min || Math.abs(max) || 1, raw = span / 2, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw * 0.8)!, out: number[] = []
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v)
  return out.length ? out : [max]
}

/** One series over time, as a line or as columns. The arrow keys move through it, and a table holds the same numbers. */
function Chart({ points, title, format, axis = format, color = 'var(--blue)', height = 170, kind }: Props & { kind: 'line' | 'bars' }) {
  const [at, setAt] = useState<number | null>(null), box = useRef<HTMLDivElement>(null), id = useId()
  if (points.length < 2) return <p className="mute">Not enough days yet for a chart.</p>
  const vs = points.map(p => p.v), hi = Math.max(...vs), low = Math.min(...vs), pad = (hi - low) * 0.12 || Math.abs(hi) * 0.05 || 1
  const min = kind === 'bars' ? 0 : Math.max(0, low - pad), max = kind === 'bars' ? hi * 1.04 || 1 : hi + pad, H = height, n = points.length, slot = W / n
  const x = (i: number) => kind === 'bars' ? (i + 0.5) * slot : (i / (n - 1)) * W, y = (v: number) => 6 + (1 - (v - min) / (max - min)) * (H - 6), bw = Math.min(24, slot - 2), p = at === null ? null : points[at]
  const find = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(), f = (e.clientX - r.left) / r.width; setAt(Math.max(0, Math.min(n - 1, kind === 'bars' ? Math.floor(f * n) : Math.round(f * (n - 1))))) }
  const keys = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, (at ?? (d > 0 ? -1 : n)) + d))) } if (e.key === 'Escape') setAt(null) }
  const col = (i: number) => { const h = H - y(points[i].v), r = Math.min(4, bw / 2, h); return `M${x(i) - bw / 2} ${H}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }
  return (
    <figure className="chart"><figcaption id={id}>{title}</figcaption>
      <div className="plot" style={{ height: H }}>
        <div className="scale" aria-hidden="true">{ticks(min, max).map(t => <span key={t} style={{ top: y(t) }}>{axis(t)}</span>)}</div>
        <div ref={box} className="area" tabIndex={0} role="group" aria-labelledby={id} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {ticks(min, max).map(t => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} />)}
            {kind === 'bars' ? points.map((_, i) => <path key={i} d={col(i)} fill={color} opacity={at === null || at === i ? 1 : 0.55} />) : <><path d={`M${points.map((q, i) => `${x(i)} ${y(q.v)}`).join('L')}L${W} ${H}L0 ${H}z`} fill={color} opacity=".1" /><path d={`M${points.map((q, i) => `${x(i)} ${y(q.v)}`).join('L')}`} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></>}
          </svg>
          {kind === 'line' && <>{at !== null && <i className="cross" style={{ left: `${(x(at) / W) * 100}%` }} />}<i className="dot8" style={{ left: `${(x(at ?? n - 1) / W) * 100}%`, top: y(points[at ?? n - 1].v), background: color }} /></>}
          {p && <div className="tip" role="status" style={{ left: `${Math.max(12, Math.min(88, (x(at!) / W) * 100))}%` }}><b>{format(p.v)}</b><span>{p.label}</span></div>}
        </div>
      </div>
      <div className="ends" aria-hidden="true"><span>{points[0].label}</span><span>{points[n - 1].label}</span></div>
      <details className="words tiny"><summary>As a table</summary><table><tbody>{[...points].reverse().map((q, i) => <tr key={i}><td>{q.label}</td><td>{format(q.v)}</td></tr>)}</tbody></table></details>
    </figure>
  )
}
export const Line = (p: Props) => <Chart {...p} kind="line" />
export const Bars = (p: Props) => <Chart {...p} kind="bars" />
