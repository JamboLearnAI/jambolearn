import { useId, useRef, useState } from 'react'
import { ticks } from '../ui/charts'
import type { Candle } from './feed'

const INK = ['#f58aa0', '#8fd9a8', '#7f9bf0', '#f0bd57', '#b49af0', '#e4e4e1'], CHARS = '#%&@*+=/|:.- '
/** A small face made of letters, always the same for the same address. No picture from a stranger is loaded. */
export function Sigil({ of, big }: { of: string; big?: boolean }) {
  const h = of.toLowerCase().slice(2), at = (i: number) => parseInt(h[i % 40], 16)
  const rows = Array.from({ length: 5 }, (_, y) => { const half = [0, 1, 2].map(x => CHARS[Math.min(CHARS.length - 1, Math.floor(at(y * 3 + x + 4) * 0.85))]); return half.join('') + half[1] + half[0] })
  return <pre className={`sigil ${big ? 'big' : ''}`} style={{ color: INK[at(38) % INK.length] }} aria-hidden="true">{rows.join('\n')}</pre>
}

export const ago = (at: number, now = Date.now()) => { const s = Math.max(0, (now - at) / 1000); return s < 60 ? `${Math.floor(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : `${Math.floor(s / 86400)} d` }
/** Large sums in short form: $2.6K, $1.3M. */
export const short$ = (v: number | null) => v === null ? 'not known' : v < 1000 ? `$${v < 10 ? v.toFixed(2) : v.toFixed(0)}` : '$' + v.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 })
/** A price can start with many zeros. They are counted, not written out: 0.0₈754 has eight of them. */
export function tiny(v: number): string {
  if (v >= 0.001) return v.toLocaleString('en', { maximumSignificantDigits: 4 })
  if (!(v > 0)) return '0'
  const [n, x] = v.toExponential(3).split('e'), e = Number(x), d = n.replace('.', '').replace(/0+$/, '')
  if (e >= -3) return v.toLocaleString('en', { maximumSignificantDigits: 4 })
  return `0.0${String(-e - 1).replace(/\d/g, n => '₀₁₂₃₄₅₆₇₈₉'[+n])}${d}`
}
export const change = (now: number | null, then: number | null) => now === null || !then ? null : (now / then - 1) * 100
export const pct = (v: number) => Math.abs(v) < 0.05 ? '0%' : v >= 900 ? `${(v / 100 + 1).toLocaleString('en', { maximumFractionDigits: v < 9900 ? 1 : 0 })}×` : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%`

const W = 720, H = 230, VH = 44
/** Candles over time, with what was traded in its own strip below. A fall is hollow, so it reads without color. */
export function Candles({ list, step, format, volume, title }: { list: Candle[]; step: number; format: (v: number) => string; volume: (v: number) => string; title: string }) {
  const [at, setAt] = useState<number | null>(null), box = useRef<HTMLDivElement>(null), id = useId(), n = list.length, slots = Math.max(n, 12), w = W / slots, bw = Math.max(2, Math.min(18, w - 2))
  const hi0 = Math.max(...list.map(c => c.h)), lo0 = Math.min(...list.map(c => c.l)), pad = (hi0 - lo0) * 0.1 || hi0 * 0.05, lo = Math.max(0, lo0 - pad), hi = hi0 + pad, top = Math.max(...list.map(c => c.v)) || 1
  const x = (i: number) => (i + 0.5) * w, y = (v: number) => (1 - (v - lo) / (hi - lo)) * H, c = at === null ? null : list[at]
  const clock = (t: number) => new Date(t).toLocaleString('en', step >= 36e5 ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit', ...(step < 6e4 ? { second: '2-digit' } : {}) })
  const find = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * slots)))) }
  const keys = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, (at ?? (d > 0 ? -1 : n)) + d))) } if (e.key === 'Escape') setAt(null) }
  return (
    <figure className="chart candles"><figcaption id={id}>{title}</figcaption>
      <p className="read mono" role="status">{c ? <>{clock(c.at)} · from {format(c.o)} to <b>{format(c.c)}</b> · high {format(c.h)} · low {format(c.l)} · {c.n ? `${c.n} ${c.n === 1 ? 'trade' : 'trades'}, ${volume(c.v)}` : 'no trade'}</> : <>now <b>{format(list[n - 1].c)}</b> · point at or touch the chart</>}</p>
      <div className="plot" style={{ height: H + VH + 8 }}>
        <div className="scale" aria-hidden="true">{ticks(lo, hi).map(t => <span key={t} style={{ top: y(t) }}>{format(t)}</span>)}</div>
        <div ref={box} className="area" tabIndex={0} role="group" aria-labelledby={id} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
          <svg viewBox={`0 0 ${W} ${H + VH + 8}`} preserveAspectRatio="none" aria-hidden="true">
            {ticks(lo, hi).map(t => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} />)}
            {at !== null && <rect x={at * w} width={w} y="0" height={H + VH + 8} fill="#fff" opacity=".06" />}
            {list.map((k, i) => { const up = k.c >= k.o, col = !k.n ? 'var(--faint)' : up ? 'var(--ok)' : 'var(--hot)', t = y(Math.max(k.o, k.c)), h = Math.max(1.5, Math.abs(y(k.o) - y(k.c))); return <g key={k.at} stroke={col} style={{ strokeWidth: 1.4 }}><path d={`M${x(i)} ${y(k.h)}V${t}M${x(i)} ${t + h}V${y(k.l)}`} vectorEffect="non-scaling-stroke" /><rect x={x(i) - bw / 2} y={t} width={bw} height={h} fill={k.n && up ? col : 'var(--bg)'} vectorEffect="non-scaling-stroke" />{k.v > 0 && <rect x={x(i) - bw / 2} y={H + 8 + VH * (1 - k.v / top)} width={bw} height={Math.max(1.5, VH * (k.v / top))} fill="var(--faint)" stroke="none" />}</g> })}
          </svg>
        </div>
      </div>
      <div className="ends" aria-hidden="true"><span>{clock(list[0].at)}</span><span>below: traded per {step < 6e4 ? `${step / 1000} s` : step < 36e5 ? `${step / 6e4} min` : `${step / 36e5} h`}</span><span>{n < slots ? '' : 'now'}</span></div>
      <details className="words tiny"><summary>As a table</summary><table><thead><tr><th>From</th><th>Last</th><th>Trades</th><th>Traded</th></tr></thead><tbody>{list.filter(k => k.n).reverse().slice(0, 60).map(k => <tr key={k.at}><td>{clock(k.at)}</td><td>{format(k.c)}</td><td>{k.n}</td><td>{volume(k.v)}</td></tr>)}</tbody></table></details>
    </figure>
  )
}
