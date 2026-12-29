/** A finger-jointed box for the laser cutter, in millimetres. All sizes are outside sizes. */
export type BoxSpec = { w: number; d: number; h: number; t: number; kerf: number; finger: number; lid: boolean; cols: number; rows: number }
export type Pt = [number, number]
export type Panel = { name: string; w: number; h: number; pts: Pt[] }

const steps = (len: number, finger: number) => { const n = Math.max(3, Math.round(len / finger)); return n % 2 ? n : n - 1 }
/** Depth cut away along an edge, one entry per finger. `own` edges keep the first finger, the others leave it out. */
const cuts = (len: number, finger: number, t: number, own: boolean) => Array.from({ length: steps(len, finger) }, (_, i) => (i % 2 === 0) === own ? 0 : t)
type Edge = number[]

/** Walks round a rectangle whose four edges (bottom, right, top, left) are notched. */
export function outline(w: number, h: number, edges: [Edge, Edge, Edge, Edge]): Pt[] {
  const len = [w, h, w, h], out: Pt[] = []
  const at = (e: number, s: number, d: number): Pt => e === 0 ? [s, d] : e === 1 ? [w - d, s] : e === 2 ? [w - s, h - d] : [d, h - s]
  for (let e = 0; e < 4; e++) {
    const cut = edges[e], prev = edges[(e + 3) % 4], seg = len[e] / cut.length
    out.push(at(e, prev[prev.length - 1], cut[0]))
    for (let i = 1; i < cut.length; i++) if (cut[i] !== cut[i - 1]) out.push(at(e, i * seg, cut[i - 1]), at(e, i * seg, cut[i]))
  }
  return out
}

/** Moves an outline outwards by half the width the laser burns away. */
export function grow(pts: Pt[], by: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]
    const n = (u: Pt, v: Pt): Pt => [Math.sign(v[1] - u[1]), -Math.sign(v[0] - u[0])]
    const m = n(a, p), k = n(p, b)
    return [p[0] + (m[0] || k[0]) * by, p[1] + (m[1] || k[1]) * by]
  })
}

export function problems(b: BoxSpec): string | null {
  if (![b.w, b.d, b.h, b.t, b.kerf, b.finger].every(Number.isFinite)) return 'Fill in every size.'
  if (b.t <= 0 || b.t > 25) return 'The sheet should be between 0.5 and 25 mm thick.'
  if (Math.min(b.w, b.d, b.h) < b.t * 6) return `Each side needs at least ${(b.t * 6).toFixed(0)} mm with this sheet.`
  if (Math.max(b.w, b.d, b.h) > 2000) return 'Keep each side under 2000 mm.'
  if (b.finger < b.t) return 'Fingers should be at least as wide as the sheet is thick.'
  if (b.kerf < 0 || b.kerf > 1) return 'The laser width is usually between 0 and 0.4 mm.'
  if ((b.w - 2 * b.t) / b.cols < b.t * 3 || (b.d - 2 * b.t) / b.rows < b.t * 3) return 'The compartments would be too small.'
  return null
}

export function panels(b: BoxSpec): Panel[] {
  const { w, d, h, t, finger: f } = b, c = (l: number, own: boolean) => cuts(l, f, t, own), flat = [0], up = (own: boolean): [Edge, Edge, Edge, Edge][1] => c(h, own)
  const front: Panel = { name: 'front', w, h, pts: outline(w, h, [c(w, true), up(true), flat, up(true)]) }
  const side: Panel = { name: 'left', w: d, h, pts: outline(d, h, [c(d, true), up(false), flat, up(false)]) }
  const list = [front, { ...front, name: 'back' }, side, { ...side, name: 'right' }, { name: 'bottom', w, h: d, pts: outline(w, d, [c(w, false), c(d, false), c(w, false), c(d, false)]) }]
  if (b.lid) list.push({ name: 'lid', w, h: d, pts: outline(w, d, [flat, flat, flat, flat]) }, { name: 'lid, inside', w: w - 2 * t - 0.6, h: d - 2 * t - 0.6, pts: outline(w - 2 * t - 0.6, d - 2 * t - 0.6, [flat, flat, flat, flat]) })
  const iw = w - 2 * t, id = d - 2 * t, ih = (h - t - (b.lid ? t : 0)) * 0.9, both = b.cols > 1 && b.rows > 1
  const divider = (len: number, n: number, top: boolean): Pt[] => {
    const cutsAt = both ? Array.from({ length: n - 1 }, (_, i) => ((i + 1) * len) / n) : [], bottom: Pt[] = [[0, 0]], upper: Pt[] = [[len, ih]]
    for (const x of cutsAt) if (!top) bottom.push([x - t / 2, 0], [x - t / 2, ih / 2], [x + t / 2, ih / 2], [x + t / 2, 0])
    for (const x of [...cutsAt].reverse()) if (top) upper.push([x + t / 2, ih], [x + t / 2, ih / 2], [x - t / 2, ih / 2], [x - t / 2, ih])
    return [...bottom, [len, 0], ...upper, [0, ih]]
  }
  for (let i = 1; i < b.cols; i++) list.push({ name: `divider ${i}`, w: id, h: ih, pts: divider(id, b.rows, true) })
  for (let i = 1; i < b.rows; i++) list.push({ name: `cross divider ${i}`, w: iw, h: ih, pts: divider(iw, b.cols, false) })
  return list
}

/** Lays the panels out in rows and writes a cutting file at real size. */
export function toSvg(b: BoxSpec): { svg: string; width: number; height: number } {
  const gap = Math.max(4, b.t), wide = Math.max(600, b.w + b.d + gap * 3), n = (v: number) => +v.toFixed(3)
  let x = gap, y = gap, row = 0, width = 0, body = ''
  for (const p of panels(b)) {
    if (x > gap && x + p.w + gap > wide) { x = gap; y += row + gap; row = 0 }
    const pts = grow(p.pts, b.kerf / 2)
    body += `<path d="M${pts.map(([a, c]) => `${n(x + a)} ${n(y + p.h - c)}`).join('L')}Z"><title>${p.name}</title></path>`
    x += p.w + gap; row = Math.max(row, p.h); width = Math.max(width, x)
  }
  const height = y + row + gap
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}mm" height="${n(height)}mm" viewBox="0 0 ${n(width)} ${n(height)}" fill="none" stroke="#f00" stroke-width="0.1">${body}</svg>` }
}
