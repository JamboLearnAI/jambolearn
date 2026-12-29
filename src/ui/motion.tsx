/** The opening, and the change from one page to the next. Both draw the elephant of the logo in letters. */
import { useEffect, useRef, useState } from 'react'
import { FACE } from '../art/face'

const PINK = '#f58aa0', BG = '#131417', RAMP = ' .!/=+*&8@', W = Math.max(...FACE.map(r => r.length)), H = FACE.length, TALL = 2.13
/** The light at one spot of the drawing, 0 to 9, and whether it is pink. */
const spot = (x: number, y: number): [number, boolean] => { const c = FACE[y]?.[x] ?? ' '; return c === ' ' ? [0, false] : c >= 'a' ? [c.charCodeAt(0) - 96, true] : [+c, false] }
const tint = (n: number, pink: boolean) => { const a = Math.min(1, 0.26 + n * 0.115); return pink ? `rgba(245,138,160,${a})` : `rgba(228,228,225,${a})` }
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = (v: number) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3
function fit(c: HTMLCanvasElement, w: number, h: number) { const d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px'; const x = c.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle'; return x }

const OPEN = 1900
/** Letters fall into place, form the elephant, and fly apart to show the site. Once per visit; a click or a key ends it. */
export function Opening() {
  const [on, setOn] = useState(() => { try { return !still() && document.visibilityState === 'visible' && !sessionStorage.getItem('jl-seen') } catch { return false } }), ref = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    try { sessionStorage.setItem('jl-seen', '1') } catch { /* then it plays again next time */ }
    const vw = innerWidth, vh = innerHeight, x = fit(ref.current!, vw, vh), cw = Math.min(vw * 0.9 / W, (vh * 0.62) / (H * TALL), 8.5), ch = cw * TALL, left = (vw - W * cw) / 2, top = (vh - H * ch) / 2 - vh * 0.06
    const cells = FACE.flatMap((r, j) => [...r].flatMap((_, i) => { const [n, pink] = spot(i, j); if (!n) return []; const px = left + (i + 0.5) * cw, py = top + (j + 0.5) * ch, dx = (i - W / 2) / W, dy = (j - H / 2) / H, d = Math.hypot(dx, dy); return [{ px, py, dx, dy, ch: RAMP[Math.min(9, n + (n > 1 ? 1 : 0))], col: tint(n < 3 ? n - 1 : n + 2, pink), at: 60 + d * 560 + Math.random() * 260, far: 0.6 + Math.random() }] })).sort((a, b) => a.col < b.col ? -1 : 1)
    let raf = 0, t0 = performance.now(); const end = () => setOn(false), skip = () => { const t = performance.now() - t0; if (t < 1350) t0 = performance.now() - 1350 }
    const draw = (now: number) => {
      const t = now - t0, out = ease((t - 1350) / (OPEN - 1350))
      x.clearRect(0, 0, vw, vh); x.font = `600 ${ch * 0.86}px "IBM Plex Mono", monospace`
      const beam = (t - 700) / 520 * 1.6 - 0.3; let col = ''
      for (const c of cells) {
        const k = (t - c.at) / 260
        if (k < 0) { if (t > 40 && Math.random() < 0.05) { x.globalAlpha = 0.25; x.fillStyle = PINK; col = PINK; x.fillText(RAMP[1 + Math.floor(Math.random() * 9)], c.px, c.py) } continue }
        const e = ease(k), lit = Math.abs((c.px / vw + c.dy * 0.18) - beam) < 0.035 && !out, f = lit ? '#fff' : c.col
        if (f !== col) { x.fillStyle = f; col = f }
        x.globalAlpha = e * (1 - out)
        x.fillText(k < 0.7 ? RAMP[1 + Math.floor(Math.random() * 9)] : c.ch, c.px + c.dx * (out * c.far * vw * 0.9), c.py - (1 - e) * 26 + c.dy * (out * c.far * vh * 0.9))
      }
      x.globalAlpha = 1
      if (box.current) box.current.style.setProperty('--out', String(out))
      if (t < OPEN) raf = requestAnimationFrame(draw); else end()
    }
    raf = requestAnimationFrame(draw)
    // A tab in the background draws nothing. The site must not wait behind the opening there.
    const guard = setTimeout(end, OPEN + 900), hide = () => { if (document.visibilityState !== 'visible') end() }
    addEventListener('pointerdown', skip); addEventListener('keydown', skip); addEventListener('wheel', skip, { passive: true }); document.addEventListener('visibilitychange', hide)
    return () => { cancelAnimationFrame(raf); clearTimeout(guard); removeEventListener('pointerdown', skip); removeEventListener('keydown', skip); removeEventListener('wheel', skip); document.removeEventListener('visibilitychange', hide) }
  }, [on])
  if (!on) return null
  return <div ref={box} className="opening" aria-hidden="true"><canvas ref={ref} /><p>{[...'jambolearn'].map((l, i) => <span key={i} style={{ animationDelay: `${560 + i * 38}ms` }}>{l}</span>)}</p></div>
}

const IN = 250, OUT = 290, CW = 9, CH = CW * TALL
/** A curtain of letters over the page. It spells the name of the page that is coming, brighter where the elephant is. */
export class Veil {
  private x: CanvasRenderingContext2D; private cells: { px: number; py: number; d: number; ch: string; col: string; state: 0 | 1 | 2 }[] = []; private front = 0; private to = 0; private raf = 0; private then = 0; private wait: (() => void)[] = []
  constructor(private el: HTMLCanvasElement) { this.x = el.getContext('2d')! }
  /** Closes the curtain. The promise holds until nothing of the old page can be seen. */
  close(name: string): Promise<void> {
    if (!this.front) this.lay(name)
    this.to = 1; this.run()
    return new Promise(ok => { const done = () => { clearTimeout(t); ok() }, t = setTimeout(done, IN + 400); this.wait.push(done) })
  }
  open() { this.to = 0; this.run() }
  end() { cancelAnimationFrame(this.raf); this.raf = 0; this.front = this.to = 0; this.el.style.display = 'none' }
  private lay(name: string) {
    const m = document.getElementById('main')!, r = m.getBoundingClientRect(), left = r.left + parseFloat(getComputedStyle(m).paddingLeft), top = Math.round(r.top + scrollY), w = innerWidth - left, h = innerHeight - top
    this.el.style.cssText = `display:block;left:${left}px;top:${top}px`; this.x = fit(this.el, w, h); this.x.font = `600 ${CH * 0.8}px "IBM Plex Mono", monospace`
    const cols = Math.ceil(w / CW), rows = Math.ceil(h / CH), word = (name.replace(/[^a-z0-9$]/gi, '') || 'jambolearn').toLowerCase(), k = Math.min(1, cols / (W + 4)), ox = Math.floor((cols - W * k) / 2), oy = Math.max(0, Math.floor((rows - H * k) / 2)), side = Math.random() < 0.5
    this.cells = Array.from({ length: cols * rows }, (_, n) => {
      const i = n % cols, j = Math.floor(n / cols), [l, pink] = spot(Math.floor((i - ox) / k), Math.floor((j - oy) / k)), across = side ? i / cols : 1 - i / cols
      return { px: (i + 0.5) * CW, py: (j + 0.5) * CH, d: across * 0.55 + (j / rows) * 0.2 + Math.random() * 0.25, ch: word[(i + j * 3) % word.length], col: l ? tint(l + 1, pink) : 'rgba(228,228,225,.075)', state: 0 as const }
    })
  }
  private run() { this.then = performance.now(); if (!this.raf) this.raf = requestAnimationFrame(this.step) }
  /** Only letters that change are drawn: bright at the edge, then calm. On the way out the edge lights up again and leaves a hole. */
  private step = (now: number) => {
    const dt = Math.min(40, now - this.then), closing = this.to === 1; this.then = now; this.front = closing ? Math.min(1.16, this.front + dt * 1.16 / IN) : Math.max(0, this.front - dt * 1.16 / OUT)
    const x = this.x, f = closing ? this.front : 1.16 - this.front
    for (const c of this.cells) {
      const past = f - c.d, want = closing ? (past < 0 ? 0 : past < 0.14 ? 1 : 2) : (past < 0 ? 2 : past < 0.14 ? 1 : 0)
      if (want === c.state || (closing && want < c.state) || (!closing && want > c.state)) continue
      c.state = want as 0 | 1 | 2; const l = c.px - CW / 2, t = c.py - CH / 2
      if (!want) { x.clearRect(l - 0.5, t - 0.5, CW + 1, CH + 1); continue }
      x.fillStyle = BG; x.fillRect(l - 0.5, t - 0.5, CW + 1, CH + 1); x.fillStyle = want === 1 ? PINK : c.col; x.fillText(c.ch, c.px, c.py)
    }
    if (closing && this.front >= 1.16) {
      this.wait.splice(0).forEach(g => g())
      // Still waiting for the next page: the letters keep moving, so it does not look stuck.
      for (let i = 0; i < 26; i++) { const c = this.cells[Math.floor(Math.random() * this.cells.length)]; if (!c) break; x.fillStyle = BG; x.fillRect(c.px - CW / 2, c.py - CH / 2, CW, CH); x.fillStyle = Math.random() < 0.3 ? PINK : c.col; x.fillText(c.ch, c.px, c.py); c.state = 2 }
    }
    if (!closing && this.front <= 0) { this.raf = 0; this.end(); return }
    this.raf = requestAnimationFrame(this.step)
  }
}
