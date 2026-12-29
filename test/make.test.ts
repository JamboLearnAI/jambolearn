import { describe, expect, it } from 'vitest'
import { grow, outline, panels, toSvg, type BoxSpec, type Pt } from '../src/make/box'
import { read, tell } from '../src/make/parse'

const inside = (p: Pt[], x: number, y: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
const box: BoxSpec = { w: 120, d: 80, h: 60, t: 3, kerf: 0.15, finger: 10, lid: true, cols: 3, rows: 2 }

describe('the box', () => {
  it('fills every point of the walls with exactly one panel', () => {
    for (const b of [box, { ...box, w: 97, d: 55, h: 41, t: 4, finger: 7 }]) {
      const p = Object.fromEntries(panels(b).map(x => [x.name, x.pts])), { w, d, h, t } = b
      let bad = 0, n = 0
      for (let x = 0.27; x < w; x += 1.13) for (let y = 0.31; y < d; y += 1.17) for (let z = 0.29; z < h; z += 1.11) {
        const f = y < t, k = y > d - t, l = x < t, r = x > w - t, o = z < t
        if (!(f || k || l || r || o)) continue
        const own = [f && inside(p.front, x, z), k && inside(p.back, x, z), l && inside(p.left, y, z), r && inside(p.right, y, z), o && inside(p.bottom, x, y)].filter(Boolean).length
        n++; if (own !== 1) bad++
      }
      expect(n).toBeGreaterThan(5000); expect(bad).toBe(0)
    }
  })
  it('grows outwards for the laser', () => {
    const g = grow(outline(10, 10, [[0], [0], [0], [0]]), 0.1)
    expect(Math.min(...g.map(p => p[0]))).toBeCloseTo(-0.1); expect(Math.max(...g.map(p => p[1]))).toBeCloseTo(10.1)
  })
  it('writes real millimetres', () => { const s = toSvg(box); expect(s.svg).toContain(`width="${+s.width.toFixed(3)}mm"`); expect(s.svg.match(/<path/g)).toHaveLength(10) })
})

describe('sentences', () => {
  const brief = (t: string[]) => read(t)!.items.map(i => [i.count > 1 ? i.count : '', i.material ?? '', i.color ?? '', i.noun, i.rel ?? '', i.to ?? ''].filter(Boolean).join(' '))
  it('puts things where they belong', () => {
    expect(brief(['a cat with sunglasses on a red sofa'])).toEqual(['cat', 'sunglasses wearing 1', 'red sofa on 1'])
    expect(brief(['a robot holding a yellow flower'])).toEqual(['robot', 'yellow flower holding 1'])
    expect(brief(['an astronaut riding a horse on the moon'])).toEqual(['astronaut', 'horse riding 1'])
    expect(brief(['two small dogs next to a wooden table and three green trees'])).toEqual(['2 dog', 'wooden table beside 1', '3 green tree beside 2'])
    expect(brief(['a glass'])).toEqual(['cup'])
    expect(brief(['a glass ball'])).toEqual(['glass ball'])
  })
  it('changes what is there', () => {
    expect(brief(['a cat on a sofa', 'make it gold', 'add a tree', 'remove the sofa'])).toEqual(['gold gold cat', 'tree beside 1'])
    expect(read(['a house', 'at night'])!.time).toBe('night')
    expect(tell(null, 'a zorblax beside a house').unknown).toEqual(['zorblax'])
  })
})
