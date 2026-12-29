import * as THREE from 'three'
import { COLORS, type Item, type Scene } from './parse'

type Built = { g: THREE.Group; top: number; r: number; seat?: number; head?: number[]; headR?: number; eye?: number[]; hand?: number[]; inner?: number; drop?: number }
type V = [number, number, number]
const S = new THREE.SphereGeometry(1, 40, 28)
const std = (color: THREE.ColorRepresentation, o: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, ...o })

export function material(color: string | undefined, name: string | undefined, fallback: string): THREE.MeshPhysicalMaterial {
  const c = color ? COLORS[color] : undefined
  switch (name) {
    case 'gold': case 'golden': return std('#ffc64a', { metalness: 1, roughness: 0.22 })
    case 'silver': case 'chrome': return std(c && name === 'chrome' ? c : '#e6e8ee', { metalness: 1, roughness: name === 'chrome' ? 0.05 : 0.2 })
    case 'metal': return std(c ?? '#a7abb5', { metalness: 1, roughness: 0.38 })
    case 'glass': return std(c ?? '#cfe8f2', { transparent: true, opacity: 0.38, roughness: 0.04, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
    case 'ice': return std(c ?? '#bfe6f7', { transparent: true, opacity: 0.68, roughness: 0.16, clearcoat: 1 })
    case 'wood': case 'wooden': return std(c ?? '#a9713f', { roughness: 0.75 })
    case 'marble': return std(c ?? '#ece9e4', { roughness: 0.18, clearcoat: 0.7 })
    case 'stone': return std(c ?? '#8f8d88', { roughness: 0.95 })
    case 'chocolate': return std('#4d2a1b', { roughness: 0.35, clearcoat: 0.4 })
    case 'rubber': return std(c ?? '#35363b', { roughness: 0.9 })
    case 'plastic': return std(c ?? fallback, { roughness: 0.25, clearcoat: 0.8 })
    case 'glowing': case 'neon': return std(c ?? '#8ff0c4', { emissive: new THREE.Color(c ?? '#8ff0c4'), emissiveIntensity: 1.5 })
    default: return std(c ?? fallback)
  }
}

export function build(it: Item & { rides?: boolean }): Built {
  const g = new THREE.Group(), whole = ['gold', 'golden', 'silver', 'chrome', 'metal', 'glass', 'ice', 'marble', 'stone', 'chocolate', 'glowing', 'neon', 'wooden', 'wood'].includes(it.material ?? '')
  const P = (fallback: string) => material(it.color, it.material, fallback), D = (c: string, o?: THREE.MeshPhysicalMaterialParameters) => whole && !o ? P(c) : std(c, o)
  const ink = () => std('#17181b', { roughness: 0.15 })
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p: number[], s: number | number[] = 1, r: number[] = [0, 0, 0]) => { const x = new THREE.Mesh(geo, m); x.position.fromArray(p); if (typeof s === 'number') x.scale.setScalar(s); else x.scale.fromArray(s); x.rotation.fromArray(r as V); x.castShadow = x.receiveShadow = true; g.add(x); return x }
  const ball = (m: THREE.Material, p: number[], s: number | number[]) => add(S, m, p, s)
  const cyl = (m: THREE.Material, p: number[], a: number, b: number, h: number, r?: number[], n = 36) => add(new THREE.CylinderGeometry(a, b, h, n), m, p, 1, r)
  const box = (m: THREE.Material, p: number[], w: number, h: number, d: number, r?: number[]) => add(new THREE.BoxGeometry(w, h, d), m, p, 1, r)
  const cone = (m: THREE.Material, p: number[], a: number, h: number, r?: number[], n = 36) => add(new THREE.ConeGeometry(a, h, n), m, p, 1, r)
  const ring = (m: THREE.Material, p: number[], R: number, a: number, r?: number[]) => add(new THREE.TorusGeometry(R, a, 18, 48), m, p, 1, r)
  const turned = (m: THREE.Material, pts: number[][], p = [0, 0, 0]) => add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48), m, p)
  const plate = (m: THREE.Material, pts: number[][], depth: number, p: number[], s = 1, r?: number[]) => add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }), m, p, s, r)
  const eyes = (y: number, z: number, dx: number, r = 0.055) => [1, -1].forEach(s => { ball(ink(), [s * dx, y, z], r); ball(std('#fff'), [s * dx + r * 0.3, y + r * 0.35, z + r * 0.75], r * 0.32) })
  const done = (top: number, r: number, o: Partial<Built> = {}): Built => ({ g, top, r, seat: top, ...o })

  /** Sitting animals share one body. Ears, tail, nose and markings tell them apart. */
  const animal = (o: { c: string; belly?: string; ear: 'point' | 'long' | 'round' | 'flop' | 'big'; tail?: 'long' | 'puff' | 'bush' | 'curl'; snout?: string; mane?: string; patch?: string; horns?: boolean; wool?: boolean; k?: number }) => {
    const m = P(o.c), b = D(o.belly ?? '#f6efe2')
    ball(m, [0, 0.52, 0], [0.46, 0.55, 0.42]); ball(b, [0, 0.5, 0.17], [0.3, 0.42, 0.3])
    if (o.wool) for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 0.2 + (i / 26) * 0.7; ball(m, [Math.cos(a) * 0.4, y, Math.sin(a) * 0.34 - 0.06], 0.17) }
    const hm = o.wool ? D('#4b4643') : m
    ball(hm, [0, 1.2, 0.08], [0.41, 0.37, 0.37])
    if (o.wool) for (const [x, y] of [[0, 1.55], [0.2, 1.48], [-0.2, 1.48]]) ball(m, [x, y, 0.05], 0.17)
    if (o.mane) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ball(D(o.mane), [Math.cos(a) * 0.42, 1.2 + Math.sin(a) * 0.42, -0.04], 0.17) }
    for (const s of [1, -1]) {
      if (o.ear === 'point') { cone(hm, [s * 0.25, 1.57, 0.05], 0.14, 0.32, [0, 0, -s * 0.22]); cone(D('#f0a5ab'), [s * 0.25, 1.55, 0.11], 0.08, 0.2, [0.1, 0, -s * 0.22]) }
      if (o.ear === 'long') { ball(hm, [s * 0.16, 1.82, 0], [0.09, 0.4, 0.06]); ball(D('#f0a5ab'), [s * 0.16, 1.82, 0.045], [0.05, 0.3, 0.03]) }
      if (o.ear === 'round') { ball(o.patch ? D(o.patch) : hm, [s * 0.29, 1.5, 0.02], [0.13, 0.13, 0.07]) }
      if (o.ear === 'big') { ball(hm, [s * 0.36, 1.52, 0], [0.24, 0.24, 0.06]); ball(D('#f0a5ab'), [s * 0.36, 1.52, 0.04], [0.16, 0.16, 0.04]) }
      if (o.ear === 'flop') ball(o.patch ? D(o.patch) : hm, [s * 0.4, 1.2, 0.05], [0.09, 0.25, 0.15])
      if (o.horns) cone(D('#f1e7cf'), [s * 0.3, 1.6, 0.02], 0.07, 0.3, [0, 0, -s * 0.8])
      if (o.patch && o.ear === 'round') ball(D(o.patch), [s * 0.15, 1.24, 0.37], [0.1, 0.12, 0.05])
      ball(o.patch && o.ear === 'round' ? D(o.patch) : m, [s * 0.24, 0.1, 0.34], [0.14, 0.1, 0.21]); ball(o.patch && o.ear === 'round' ? D(o.patch) : m, [s * 0.18, 0.36, 0.36], [0.1, 0.28, 0.11])
    }
    ball(D(o.snout ?? '#f6efe2'), [0, 1.1, 0.4], [0.17, 0.12, 0.11]); ball(D(o.ear === 'point' || o.ear === 'long' || o.ear === 'big' ? '#e98b95' : '#2a2627'), [0, 1.16, 0.51], [0.055, 0.04, 0.04]); eyes(1.27, 0.4, 0.155)
    if (o.ear === 'point' || o.ear === 'big') for (const s of [1, -1]) for (const y of [0, 1]) cyl(D('#fff'), [s * 0.29, 1.09 + y * 0.05, 0.42], 0.006, 0.006, 0.32, [0, s * 0.35, Math.PI / 2 + s * (y - 0.5) * 0.3], 6)
    const tail = (n: number, f: (i: number) => [number[], number]) => { for (let i = 0; i < n; i++) { const [p, r] = f(i / (n - 1)); ball(o.tail === 'bush' && i > n * 0.7 ? b : m, p, r) } }
    if (o.tail === 'long') tail(16, t => [[0.3 + Math.sin(t * 2.4) * 0.35, 0.12 + t * t * 0.75, -0.32 - Math.sin(t * 3) * 0.12], 0.075])
    if (o.tail === 'bush') tail(12, t => [[0.35 + t * 0.32, 0.15 + t * 0.7, -0.32], 0.09 + Math.sin(t * 3) * 0.12])
    if (o.tail === 'puff') ball(b, [0, 0.3, -0.45], 0.15)
    if (o.tail === 'curl') tail(10, t => [[Math.sin(t * 7) * 0.07, 0.5 + t * 0.12, -0.42 - t * 0.12], 0.035])
    g.scale.setScalar(o.k ?? 1)
    const k = o.k ?? 1
    return done(1.55 * k, 0.6 * k, { head: [0, 1.5, 0.05], headR: 0.36, eye: [0, 1.27, 0.43], hand: [0.36, 0.62, 0.48] })
  }
  const person = (o: { top: string; legs: string; kind?: string }) => {
    const skin = D('#eab893'), t = P(o.top), l = D(o.legs), suit = o.kind === 'astronaut'
    const ride = !!it.rides
    for (const s of [1, -1]) {
      if (ride) { cyl(suit ? t : l, [s * 0.36, 0.4, 0.1], 0.1, 0.1, 0.6, [0, 0, s * 0.42]); ball(D(suit ? '#c8ccd6' : '#2c2b2f'), [s * 0.48, 0.12, 0.16], [0.1, 0.08, 0.17]) }
      else { cyl(suit ? t : l, [s * 0.14, 0.32, 0], 0.11, 0.1, 0.56); ball(D(suit ? '#c8ccd6' : '#2c2b2f'), [s * 0.14, 0.07, 0.06], [0.12, 0.08, 0.19]) } add(new THREE.CapsuleGeometry(0.075, 0.42, 6, 14), t, [s * 0.35, 0.9, 0.06], 1, [-0.45, 0, s * 0.35]); ball(suit ? D('#c8ccd6') : skin, [s * 0.43, 0.68, 0.2], 0.085) }
    if (o.kind === 'king' || o.kind === 'wizard') cone(t, [0, 0.66, 0], 0.46, 1.25)
    ball(t, [0, 0.88, 0], [0.27, 0.36, 0.2]); ball(skin, [0, 1.42, 0], [0.25, 0.27, 0.25]); eyes(1.45, 0.225, 0.085, 0.032)
    if (suit) { ball(std('#ffffff', { transparent: true, opacity: 0.22, roughness: 0.02, clearcoat: 1, depthWrite: false }), [0, 1.42, 0.02], 0.38); ring(t, [0, 1.13, 0], 0.24, 0.05, [Math.PI / 2, 0, 0]); box(D('#aeb3c0'), [0, 0.93, -0.28], 0.42, 0.55, 0.2); box(D('#4f7cf0'), [0, 0.95, 0.2], 0.2, 0.13, 0.05) }
    else if (o.kind === 'wizard') { cone(t, [0, 1.95, 0], 0.27, 0.72); cyl(t, [0, 1.62, 0], 0.42, 0.42, 0.03); cone(D('#f4f1ea'), [0, 1.13, 0.17], 0.17, 0.5, [Math.PI + 0.15, 0, 0]) }
    else { ball(D('#4a2f22'), [0, 1.53, -0.04], [0.27, 0.22, 0.26]); if (o.kind === 'king') crown(D('#ffc64a', { metalness: 1, roughness: 0.25 }), [0, 1.68, 0], 0.21) }
    return done(1.72, 0.45, { drop: ride ? 0.52 : 0, head: [0, 1.62, 0], headR: 0.25, eye: [0, 1.45, 0.24], hand: [0.43, 0.68, 0.26] })
  }
  const crown = (m: THREE.Material, p: number[], r: number) => { add(new THREE.CylinderGeometry(r, r, r * 0.55, 32, 1, true), Object.assign(m, { side: THREE.DoubleSide }), [p[0], p[1] + r * 0.27, p[2]]); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; cone(m, [p[0] + Math.cos(a) * r, p[1] + r * 0.78, p[2] + Math.sin(a) * r], r * 0.2, r * 0.55, [0, 0, 0], 10); ball(std('#e0474c', { roughness: 0.1 }), [p[0] + Math.cos(a) * r, p[1] + r * 1.1, p[2] + Math.sin(a) * r], r * 0.1) } }
  const wheel = (x: number, y: number, z: number, r = 0.24) => { cyl(D('#25262b', { roughness: 0.9 }), [x, y, z], r, r, 0.16, [Math.PI / 2, 0, 0]); cyl(D('#cfd2da'), [x, y, z + Math.sign(z) * 0.085], r * 0.5, r * 0.5, 0.02, [Math.PI / 2, 0, 0]) }
  const starPts = (n: number, R: number, r: number) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q] })

  switch (it.noun) {
    case 'cat': return animal({ c: '#d98a45', ear: 'point', tail: 'long' })
    case 'dog': return animal({ c: '#c79a63', ear: 'flop', tail: 'curl', patch: '#7d5636' })
    case 'rabbit': return animal({ c: '#e8e2d8', ear: 'long', tail: 'puff', k: 0.8 })
    case 'bear': return animal({ c: '#8a5c3b', belly: '#c79b73', ear: 'round', snout: '#d9b48c' })
    case 'panda': return animal({ c: '#f4f2ed', belly: '#ffffff', ear: 'round', patch: '#26262a' })
    case 'fox': return animal({ c: '#e2703a', ear: 'point', tail: 'bush' })
    case 'pig': return animal({ c: '#f3a9ae', belly: '#f7bfc2', ear: 'point', tail: 'curl', snout: '#ea8f97' })
    case 'cow': return animal({ c: '#f3f0ea', ear: 'flop', horns: true, snout: '#f0b7b4', patch: '#2d2a2b', tail: 'long', k: 1.2 })
    case 'lion': return animal({ c: '#dba24c', ear: 'round', mane: '#93501f', tail: 'long', k: 1.12 })
    case 'mouse': return animal({ c: '#a7a5ad', ear: 'big', tail: 'long', k: 0.55 })
    case 'sheep': return animal({ c: '#f3efe6', ear: 'flop', wool: true })
    case 'horse': {
      const m = P('#8d5a37'), h = D('#3a2419')
      ball(m, [0, 1.08, 0], [0.36, 0.4, 0.75]); for (const [x, z] of [[0.2, 0.5], [-0.2, 0.5], [0.2, -0.5], [-0.2, -0.5]]) { cyl(m, [x, 0.5, z], 0.11, 0.07, 0.95); cyl(h, [x, 0.06, z], 0.09, 0.1, 0.12) }
      cyl(m, [0, 1.55, 0.72], 0.16, 0.25, 0.85, [0.55, 0, 0]); ball(m, [0, 1.95, 1.05], [0.17, 0.19, 0.34]); ball(D('#c79a7b'), [0, 1.87, 1.33], [0.13, 0.12, 0.12]); eyes(2.02, 1.1, 0.155, 0.04)
      for (const s of [1, -1]) cone(m, [s * 0.1, 2.2, 0.93], 0.06, 0.2); for (let i = 0; i < 9; i++) ball(h, [0, 2.12 - i * 0.085, 0.83 - i * 0.052], [0.05, 0.12, 0.12]); for (let i = 0; i < 8; i++) ball(h, [0, 1.2 - i * 0.1, -0.78 - Math.sin(i * 0.4) * 0.14], 0.085)
      return done(2.2, 0.85, { seat: 1.42, head: [0, 2.13, 1], headR: 0.16, eye: [0, 2.02, 1.18], hand: [0, 1.8, 1.45] })
    }
    case 'elephant': {
      const m = P('#9aa0ad')
      ball(m, [0, 1.05, -0.1], [0.72, 0.68, 0.88]); for (const [x, z] of [[0.38, 0.4], [-0.38, 0.4], [0.38, -0.55], [-0.38, -0.55]]) cyl(m, [x, 0.4, z], 0.2, 0.22, 0.8)
      ball(m, [0, 1.5, 0.82], [0.46, 0.48, 0.44]); for (const s of [1, -1]) { ball(m, [s * 0.62, 1.55, 0.62], [0.42, 0.48, 0.07]); ball(D('#f58aa0'), [s * 0.62, 1.53, 0.68], [0.3, 0.36, 0.04]); cone(D('#fbf6e8'), [s * 0.2, 1.18, 1.24], 0.055, 0.36, [1.9, 0, 0]) }
      for (let i = 0; i < 18; i++) { const t = i / 17; ball(m, [0, 1.4 - Math.sin(t * 1.9) * 0.75, 1.18 + t * 0.42 + Math.max(0, t - 0.6) * 0.5], 0.165 - t * 0.09) }
      eyes(1.64, 1.19, 0.2, 0.05); return done(1.95, 1, { seat: 1.72, head: [0, 1.92, 0.8], headR: 0.4, eye: [0, 1.64, 1.24], hand: [0, 0.8, 1.85] })
    }
    case 'bird': case 'penguin': {
      const pen = it.noun === 'penguin', m = P(pen ? '#24262d' : '#4f9be0')
      ball(m, [0, 0.55, 0], [0.36, pen ? 0.52 : 0.42, 0.36]); ball(D('#f7f3ea'), [0, 0.5, 0.12], [0.27, pen ? 0.44 : 0.32, 0.28]); ball(m, [0, pen ? 1.12 : 0.98, 0.04], 0.27)
      cone(D('#f2a03a'), [0, pen ? 1.08 : 0.95, 0.36], 0.07, 0.2, [Math.PI / 2, 0, 0]); eyes(pen ? 1.17 : 1.04, 0.25, 0.11, 0.04); for (const s of [1, -1]) { ball(m, [s * 0.36, 0.56, -0.02], [0.07, 0.3, 0.19]); ball(D('#f2a03a'), [s * 0.13, 0.04, 0.14], [0.11, 0.04, 0.17]) } if (!pen) cone(m, [0, 0.42, -0.45], 0.16, 0.45, [-1.9, 0, 0])
      return done(pen ? 1.38 : 1.24, 0.42, { head: [0, pen ? 1.33 : 1.2, 0.03], headR: 0.24, eye: [0, pen ? 1.17 : 1.04, 0.27], hand: [0.4, 0.45, 0.2] })
    }
    case 'fish': { const m = P('#f3843a'); ball(m, [0, 0.45, 0], [0.42, 0.28, 0.17]); for (const s of [1, -1]) ball(m, [-0.5, 0.45 + s * 0.12, 0], [0.18, 0.11, 0.035]); ball(D('#fff'), [0.08, 0.45, 0], [0.07, 0.275, 0.176]); ball(m, [0, 0.72, 0], [0.18, 0.12, 0.03]); for (const s of [1, -1]) ball(ink(), [0.27, 0.51, s * 0.13], 0.04); return done(0.8, 0.5) }
    case 'snail': { const m = P('#c98d5a'); add(new THREE.CapsuleGeometry(0.13, 0.75, 8, 18), D('#e6d3a8'), [0, 0.13, 0], 1, [0, 0, Math.PI / 2]); for (let i = 0; i < 26; i++) { const t = i / 25, a = t * 12, r = 0.36 * (1 - t); ball(m, [-0.08 + Math.cos(a) * r, 0.48 + Math.sin(a) * r, 0], [0.16 - t * 0.05, 0.16 - t * 0.05, 0.19]) } for (const s of [1, -1]) { cyl(D('#e6d3a8'), [0.47, 0.38, s * 0.07], 0.018, 0.024, 0.34, [0, 0, -0.2]); ball(ink(), [0.51, 0.56, s * 0.07], 0.045) } return done(0.95, 0.6) }
    case 'person': return person({ top: '#4f7cf0', legs: '#34405c' })
    case 'king': return person({ top: '#a02c3f', legs: '#34405c', kind: 'king' })
    case 'wizard': return person({ top: '#4a3f9e', legs: '#34405c', kind: 'wizard' })
    case 'astronaut': return person({ top: '#f0f1f5', legs: '#f0f1f5', kind: 'astronaut' })
    case 'robot': {
      const m = P('#dfe3ea'), k = D('#383b44'), e = std('#5fd0ff', { emissive: new THREE.Color('#5fd0ff'), emissiveIntensity: 1.2 })
      box(m, [0, 0.82, 0], 0.62, 0.62, 0.42); box(m, [0, 1.4, 0], 0.56, 0.42, 0.42); box(k, [0, 1.41, 0.2], 0.44, 0.24, 0.05); for (const s of [1, -1]) { box(e, [s * 0.11, 1.42, 0.235], 0.08, 0.1, 0.02); cyl(k, [s * 0.16, 0.36, 0], 0.07, 0.07, 0.34); box(m, [s * 0.16, 0.1, 0.05], 0.23, 0.18, 0.34); cyl(k, [s * 0.41, 0.86, 0.06], 0.055, 0.055, 0.42, [-0.5, 0, s * 0.35]); ball(m, [s * 0.47, 0.67, 0.18], 0.1) }
      cyl(k, [0, 1.15, 0], 0.08, 0.08, 0.12); cyl(k, [0, 1.7, 0], 0.02, 0.02, 0.2); ball(D('#f0474c', { emissive: new THREE.Color('#f0474c'), emissiveIntensity: 0.7 }), [0, 1.82, 0], 0.06); for (let i = 0; i < 3; i++) ball(D(['#f0474c', '#f4c93f', '#4fae6a'][i]), [-0.13 + i * 0.13, 0.95, 0.22], 0.04)
      return done(1.62, 0.5, { head: [0, 1.6, 0], headR: 0.29, eye: [0, 1.42, 0.27], hand: [0.47, 0.67, 0.24] })
    }
    case 'snowman': { const m = P('#f7f9fc'); ball(m, [0, 0.42, 0], 0.46); ball(m, [0, 1.02, 0], 0.34); ball(m, [0, 1.5, 0], 0.25); cone(D('#f08a3c'), [0, 1.49, 0.36], 0.045, 0.28, [Math.PI / 2, 0, 0]); eyes(1.57, 0.22, 0.085, 0.032); for (const y of [0.9, 1.05, 1.2]) ball(ink(), [0, y, 0.32 - Math.abs(y - 1.02) * 0.2], 0.035); for (const s of [1, -1]) cyl(D('#6b4730'), [s * 0.5, 1.12, 0], 0.02, 0.026, 0.55, [0, 0, -s * 1.05]); return done(1.74, 0.5, { head: [0, 1.7, 0], headR: 0.22, eye: [0, 1.57, 0.24], hand: [0.72, 1.24, 0.05] }) }
    case 'ghost': { const m = P('#f3f2fb'); turned(m, [[0.42, 0.08], [0.46, 0.5], [0.42, 0.95], [0.3, 1.24], [0.14, 1.38], [0, 1.41]]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ball(m, [Math.cos(a) * 0.33, 0.1, Math.sin(a) * 0.33], 0.13) } eyes(1.02, 0.36, 0.13, 0.065); ball(ink(), [0, 0.84, 0.42], [0.05, 0.075, 0.03]); return done(1.41, 0.48, { head: [0, 1.34, 0], headR: 0.24, eye: [0, 1.02, 0.4], hand: [0.42, 0.7, 0.2] }) }
    case 'tree': { cyl(D('#7a5236'), [0, 0.55, 0], 0.13, 0.2, 1.1); const m = P('#5aa65f'); for (const [x, y, z, r] of [[0, 1.65, 0, 0.66], [0.45, 1.4, 0.15, 0.44], [-0.45, 1.42, 0.05, 0.46], [0.08, 1.4, 0.45, 0.42], [0, 2.1, -0.05, 0.42]]) ball(m, [x, y, z], r); return done(2.5, 0.9) }
    case 'pine': { cyl(D('#7a5236'), [0, 0.2, 0], 0.13, 0.15, 0.4); const m = P('#2f7a4e'); for (let i = 0; i < 4; i++) cone(m, [0, 0.75 + i * 0.46, 0], 0.76 - i * 0.16, 0.85); return done(2.55, 0.75) }
    case 'palm': { for (let i = 0; i < 12; i++) cyl(D(i % 2 ? '#a47a4c' : '#8f6840'), [Math.sin(i * 0.14) * 0.3, 0.1 + i * 0.18, 0], 0.1, 0.13, 0.2); const m = P('#4c9d55'); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; for (let k = 0; k < 7; k++) ball(m, [0.3 + Math.cos(a) * k * 0.16, 2.3 + Math.sin(k * 0.55) * 0.18 - k * k * 0.018, Math.sin(a) * k * 0.16], [0.15, 0.03, 0.12]) } for (const a of [0, 2, 4]) ball(D('#6b4730'), [0.3 + Math.cos(a) * 0.14, 2.14, Math.sin(a) * 0.14], 0.1); return done(2.5, 1) }
    case 'flower': { cyl(D('#4fae6a'), [0, 0.42, 0], 0.025, 0.03, 0.84); for (const s of [1, -1]) ball(D('#4fae6a'), [s * 0.13, 0.3 + s * 0.06, 0], [0.15, 0.035, 0.07]); const m = P('#f58aa0'); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ball(m, [Math.cos(a) * 0.17, 0.94 + Math.sin(a) * 0.17, 0.02], [0.105, 0.105, 0.045]) } ball(D('#f4c93f'), [0, 0.94, 0.05], [0.11, 0.11, 0.06]); return done(1.18, 0.28) }
    case 'cactus': { const m = P('#4f9a62'); add(new THREE.CapsuleGeometry(0.21, 0.95, 8, 20), m, [0, 0.8, 0]); for (const s of [1, -1]) { add(new THREE.CapsuleGeometry(0.1, 0.2, 6, 16), m, [s * 0.3, 0.72 + s * 0.12, 0], 1, [0, 0, Math.PI / 2]); add(new THREE.CapsuleGeometry(0.1, 0.32, 6, 16), m, [s * 0.44, 0.92 + s * 0.12, 0]) } cyl(D('#c46f49'), [0, 0.14, 0], 0.34, 0.26, 0.3); ball(D('#f58aa0'), [0, 1.5, 0], 0.09); return done(1.55, 0.55) }
    case 'mushroom': { turned(D('#f4ead6'), [[0, 0], [0.2, 0], [0.15, 0.3], [0.17, 0.58], [0, 0.6]]); add(new THREE.SphereGeometry(0.52, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), P('#d8434a'), [0, 0.52, 0], [1, 0.85, 1]); cyl(D('#f4ead6'), [0, 0.52, 0], 0.51, 0.51, 0.02); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.25 + (i / 9) * 0.95; ball(D('#fff'), [Math.sin(q) * Math.cos(a) * 0.51, 0.52 + Math.cos(q) * 0.435, Math.sin(q) * Math.sin(a) * 0.51], 0.055) } return done(0.98, 0.52) }
    case 'house': { box(P('#f1e4cc'), [0, 0.6, 0], 1.5, 1.2, 1.2); cone(D('#b8503f'), [0, 1.55, 0], 1.25, 0.75, [0, Math.PI / 4, 0], 4); box(D('#7a4b32'), [0, 0.36, 0.61], 0.32, 0.7, 0.04); ball(D('#ffc64a'), [0.1, 0.36, 0.64], 0.025); for (const s of [1, -1]) { box(D('#fff'), [s * 0.47, 0.72, 0.605], 0.36, 0.36, 0.03); box(std('#9fd6f2', { emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.25 }), [s * 0.47, 0.72, 0.62], 0.29, 0.29, 0.02) } box(D('#9b6b57'), [0.45, 1.65, -0.15], 0.2, 0.6, 0.2); return done(1.92, 1.05) }
    case 'castle': { const m = P('#cfc2ad'), r = D('#c9573f'); box(m, [0, 0.6, 0], 1.7, 1.2, 1.3); for (const [x, z] of [[0.9, 0.65], [-0.9, 0.65], [0.9, -0.65], [-0.9, -0.65]]) { cyl(m, [x, 0.85, z], 0.28, 0.31, 1.7); cone(r, [x, 2, z], 0.38, 0.62) } for (let i = 0; i < 6; i++) box(m, [-0.6 + i * 0.24, 1.27, 0.61], 0.13, 0.16, 0.1); cyl(m, [0, 1.4, -0.1], 0.35, 0.37, 1.4); cone(r, [0, 2.45, -0.1], 0.46, 0.75); box(D('#5b3c2a'), [0, 0.33, 0.66], 0.42, 0.66, 0.04); cyl(D('#5b3c2a'), [0, 0.66, 0.66], 0.21, 0.21, 0.04, [Math.PI / 2, 0, 0]); return done(2.8, 1.25, { seat: 1.3 }) }
    case 'tower': { const m = P('#8794ad'); box(m, [0, 1.4, 0], 0.85, 2.8, 0.85); for (let y = 0; y < 9; y++) for (let x = 0; x < 3; x++) for (const s of [1, -1]) { const w = std('#ffe6a3', { emissive: new THREE.Color('#ffd98a'), emissiveIntensity: (x * 7 + y * 3) % 4 ? 0.7 : 0.05 }); box(w, [-0.24 + x * 0.24, 0.35 + y * 0.28, s * 0.43], 0.14, 0.16, 0.01); box(w, [s * 0.43, 0.35 + y * 0.28, -0.24 + x * 0.24], 0.01, 0.16, 0.14) } cyl(D('#5b6273'), [0, 3, 0], 0.02, 0.03, 0.5); return done(2.8, 0.65) }
    case 'tent': { cone(P('#e8963f'), [0, 0.6, 0], 1, 1.2, [0, Math.PI / 4, 0], 4); plate(D('#3a2a22'), [[-0.25, 0], [0.25, 0], [0, 0.7]], 0.01, [0, 0.01, 0.66], 1, [-0.5, 0, 0]); return done(1.2, 0.8) }
    case 'car': { const m = P('#e0474c'); box(m, [0, 0.45, 0], 1.7, 0.36, 0.8); add(new THREE.CapsuleGeometry(0.36, 0.5, 8, 20), m, [-0.05, 0.72, 0], [1, 1, 1], [0, 0, Math.PI / 2]); for (const s of [1, -1]) { box(std('#a9d8ee', { roughness: 0.05 }), [-0.05, 0.84, s * 0.33], 0.7, 0.2, 0.06); wheel(0.52, 0.24, s * 0.4); wheel(-0.52, 0.24, s * 0.4); ball(std('#fff3c2', { emissive: new THREE.Color('#ffe9a0'), emissiveIntensity: 0.8 }), [0.85, 0.48, s * 0.26], 0.075) } return done(1.08, 0.95) }
    case 'train': { const m = P('#2f7a5b'); add(new THREE.CapsuleGeometry(0.3, 0.75, 8, 24), m, [0.25, 0.68, 0], 1, [0, 0, Math.PI / 2]); box(m, [-0.52, 0.85, 0], 0.55, 0.9, 0.72); box(D('#b8503f'), [-0.52, 1.33, 0], 0.68, 0.08, 0.84); box(D('#33343a'), [0, 0.34, 0], 1.6, 0.13, 0.62); cyl(D('#33343a'), [0.55, 1.1, 0], 0.13, 0.08, 0.36); for (const s of [1, -1]) for (const x of [-0.55, -0.05, 0.45]) wheel(x, 0.2, s * 0.36, 0.2); for (let i = 0; i < 4; i++) ball(std('#f1f1f1', { transparent: true, opacity: 0.75 }), [0.5 - i * 0.2, 1.45 + i * 0.16, 0], 0.11 + i * 0.04); return done(1.4, 0.95) }
    case 'boat': { const m = P('#b06a3e'); plate(m, [[-0.75, 0], [0.75, 0], [1.05, 0.42], [-1, 0.42]], 0.5, [0, 0, -0.25]); cyl(D('#e8dcc3'), [0, 1.2, 0], 0.03, 0.035, 1.6); plate(D('#f7f3ea'), [[0, 0], [0.85, 0], [0, 1.3]], 0.015, [0.05, 0.6, 0]); plate(D('#f58aa0'), [[0, 0], [-0.55, 0], [0, 1]], 0.015, [-0.05, 0.65, 0]); return done(2, 1.05, { seat: 0.45 }) }
    case 'rocket': { const m = P('#f1f2f6'); turned(m, [[0.22, 0.3], [0.34, 0.7], [0.36, 1.2], [0.28, 1.7], [0.12, 2.1], [0, 2.2]]); turned(D('#e0474c'), [[0.2, 1.88], [0.12, 2.1], [0, 2.23]]); ring(D('#e0474c'), [0, 1.35, 0.33], 0.13, 0.03); ball(std('#8fd4f5', { roughness: 0.05 }), [0, 1.35, 0.3], [0.12, 0.12, 0.06]); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; plate(D('#e0474c'), [[0, 0], [0.32, -0.28], [0.32, 0.05], [0, 0.5]], 0.03, [Math.cos(a) * 0.26, 0.45, -Math.sin(a) * 0.26], 1, [0, a, 0]) } cone(std('#ffb23e', { emissive: new THREE.Color('#ff8a1f'), emissiveIntensity: 1.6 }), [0, 0.12, 0], 0.17, 0.4, [Math.PI, 0, 0]); return done(2.25, 0.6) }
    case 'plane': { const m = P('#eef1f6'); add(new THREE.CapsuleGeometry(0.22, 1.3, 8, 24), m, [0, 0.75, 0], 1, [0, 0, Math.PI / 2]); box(D('#4f7cf0'), [0.1, 0.72, 0], 0.42, 0.05, 2.1); box(D('#4f7cf0'), [-0.75, 0.8, 0], 0.25, 0.04, 0.75); box(D('#4f7cf0'), [-0.78, 1.02, 0], 0.27, 0.4, 0.05); for (let i = 0; i < 5; i++) for (const s of [1, -1]) ball(std('#8fd4f5'), [-0.35 + i * 0.2, 0.83, s * 0.2], 0.045); return done(1.25, 1.05) }
    case 'sofa': { const m = P('#c9434b'); box(m, [0, 0.36, 0], 2, 0.34, 0.9); box(m, [0, 0.78, -0.36], 2, 0.8, 0.24); for (const s of [1, -1]) { add(new THREE.CapsuleGeometry(0.15, 0.62, 8, 20), m, [s * 1.02, 0.66, 0], 1, [Math.PI / 2, 0, 0]); box(m, [s * 1.02, 0.4, 0], 0.26, 0.5, 0.9); box(m, [s * 0.46, 0.57, 0.06], 0.88, 0.16, 0.76); for (const z of [0.34, -0.34]) cyl(D('#8a5a3a'), [s * 0.9, 0.1, z], 0.05, 0.035, 0.2) } return done(1.18, 1.15, { seat: 0.65 }) }
    case 'chair': { const m = P('#b77a45'); box(m, [0, 0.55, 0], 0.72, 0.09, 0.7); box(m, [0, 1.02, -0.31], 0.72, 0.85, 0.08); for (const [x, z] of [[0.3, 0.29], [-0.3, 0.29], [0.3, -0.29], [-0.3, -0.29]]) cyl(m, [x, 0.27, z], 0.04, 0.035, 0.54); return done(1.45, 0.5, { seat: 0.6 }) }
    case 'table': { const m = P('#a9713f'); cyl(m, [0, 0.86, 0], 0.92, 0.92, 0.09, undefined, 56); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; cyl(m, [Math.cos(a) * 0.62, 0.42, Math.sin(a) * 0.62], 0.05, 0.04, 0.84) } return done(0.91, 0.95) }
    case 'bed': { const m = P('#5f86d8'); box(D('#a9713f'), [0, 0.22, 0], 2.1, 0.24, 1.3); box(D('#a9713f'), [-1.03, 0.6, 0], 0.09, 1, 1.3); box(D('#f7f3ea'), [0, 0.42, 0], 2, 0.2, 1.22); box(m, [0.3, 0.5, 0], 1.44, 0.14, 1.27); add(new THREE.CapsuleGeometry(0.13, 0.5, 8, 18), D('#fff'), [-0.74, 0.6, 0], [1.3, 1, 1], [Math.PI / 2, 0, 0]); return done(1.1, 1.2, { seat: 0.58 }) }
    case 'lamp': { cyl(D('#33343a'), [0, 0.03, 0], 0.27, 0.3, 0.06); cyl(D('#33343a'), [0, 0.75, 0], 0.025, 0.025, 1.4); turned(Object.assign(P('#f7e3b0'), { side: THREE.DoubleSide, emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.65 }), [[0.42, 1.25], [0.25, 1.75]]); return done(1.78, 0.42) }
    case 'book': { const m = P('#4a6fd0'); box(m, [0, 0.04, 0], 0.9, 0.05, 1.15); box(D('#f7f1e2'), [0.02, 0.15, 0], 0.83, 0.17, 1.08); box(m, [0, 0.26, 0], 0.9, 0.05, 1.15); cyl(m, [-0.44, 0.15, 0], 0.135, 0.135, 1.15, [Math.PI / 2, 0, 0]); box(D('#ffd98a'), [0.05, 0.292, -0.2], 0.45, 0.01, 0.12); return done(0.3, 0.7) }
    case 'cup': { const m = Object.assign(P('#f1efe8'), { side: THREE.DoubleSide }); turned(m, [[0, 0.03], [0.24, 0.03], [0.3, 0.2], [0.32, 0.62], [0.28, 0.62], [0.26, 0.2]]); ring(m, [0.4, 0.34, 0], 0.15, 0.04); cyl(D('#5b3420', { roughness: 0.1 }), [0, 0.52, 0], 0.29, 0.29, 0.02); return done(0.62, 0.42) }
    case 'bottle': { turned(P('#4c9d6b'), [[0, 0], [0.24, 0], [0.25, 0.7], [0.2, 0.9], [0.08, 1.05], [0.08, 1.3], [0, 1.3]]); cyl(D('#b98d5e'), [0, 1.35, 0], 0.07, 0.07, 0.14); cyl(D('#f4ead6'), [0, 0.42, 0], 0.256, 0.256, 0.34); return done(1.42, 0.28) }
    case 'bowl': { const glass = std(it.color ? COLORS[it.color] : '#d9eef7', { transparent: true, opacity: 0.26, roughness: 0.02, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }); add(new THREE.SphereGeometry(0.85, 48, 32, 0, Math.PI * 2, 0.62, Math.PI - 0.62), glass, [0, 0.83, 0]); ring(glass, [0, 1.52, 0], 0.5, 0.025, [Math.PI / 2, 0, 0]); add(new THREE.SphereGeometry(0.8, 48, 32, 0, Math.PI * 2, 1.15, Math.PI - 1.15), std('#6fc3ea', { transparent: true, opacity: 0.32, depthWrite: false }), [0, 0.83, 0]); for (let i = 0; i < 40; i++) ball(D(['#e8c99a', '#d7ae7a', '#f3dfba'][i % 3]), [Math.cos(i * 2.4) * 0.055 * Math.sqrt(i), 0.1 + (i % 4) * 0.02, Math.sin(i * 2.4) * 0.055 * Math.sqrt(i)], 0.06); return done(1.53, 0.88, { inner: 0.38 }) }
    case 'apple': { turned(P('#d8434a'), [[0, 0.1], [0.14, 0.02], [0.32, 0.12], [0.4, 0.36], [0.35, 0.6], [0.17, 0.7], [0, 0.6]]); cyl(D('#6b4730'), [0.02, 0.76, 0], 0.016, 0.022, 0.22, [0, 0, -0.2]); ball(D('#5aa65f'), [0.13, 0.82, 0], [0.13, 0.02, 0.06]); return done(0.8, 0.4) }
    case 'cake': { cyl(P('#f7c9d1'), [0, 0.28, 0], 0.68, 0.68, 0.5); cyl(D('#fff7ea'), [0, 0.68, 0], 0.45, 0.45, 0.34); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; ball(D('#fff'), [Math.cos(a) * 0.62, 0.55, Math.sin(a) * 0.62], 0.07) } for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; cyl(D(['#4f7cf0', '#f4c93f', '#4fae6a', '#f08a3c', '#9166e0'][i]), [Math.cos(a) * 0.26, 0.97, Math.sin(a) * 0.26], 0.025, 0.025, 0.26); ball(std('#ffd36a', { emissive: new THREE.Color('#ffab2e'), emissiveIntensity: 2 }), [Math.cos(a) * 0.26, 1.15, Math.sin(a) * 0.26], [0.03, 0.055, 0.03]) } return done(1.12, 0.7, { seat: 0.86 }) }
    case 'pizza': { cyl(P('#e0a95c'), [0, 0.05, 0], 0.82, 0.8, 0.09); cyl(D('#f4cf5e'), [0, 0.1, 0], 0.72, 0.72, 0.03); for (let i = 0; i < 11; i++) cyl(D('#c23b32'), [Math.cos(i * 2.4) * 0.19 * Math.sqrt(i), 0.125, Math.sin(i * 2.4) * 0.19 * Math.sqrt(i)], 0.1, 0.1, 0.02); return done(0.14, 0.82) }
    case 'icecream': { cone(D('#d9a05b'), [0, 0.42, 0], 0.24, 0.84, [Math.PI, 0, 0]); ball(P('#f7b8c4'), [0, 0.98, 0], 0.29); ball(D('#f7f1e2'), [0, 1.32, 0], 0.22); ball(D('#d8434a'), [0, 1.56, 0], 0.075); return done(1.62, 0.3) }
    case 'cube': box(P('#7f9bf0'), [0, 0.5, 0], 1, 1, 1); return done(1, 0.65)
    case 'cone': cone(P('#f58aa0'), [0, 0.6, 0], 0.55, 1.2); return done(1.2, 0.55)
    case 'pyramid': cone(P('#e3c37d'), [0, 0.6, 0], 0.95, 1.2, [0, Math.PI / 4, 0], 4); return done(1.2, 0.8)
    case 'ring': ring(P('#f0bd57'), [0, 0.7, 0], 0.48, 0.21); return done(1.4, 0.7)
    case 'can': cyl(P('#c9ccd3'), [0, 0.45, 0], 0.32, 0.32, 0.9); return done(0.9, 0.34)
    case 'star': plate(P('#f4c93f'), starPts(5, 0.65, 0.29), 0.16, [0, 0.62, -0.08]); return done(1.27, 0.65)
    case 'heart': { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(-0.95, 0.55, -0.62, 1.28, 0, 0.88); s.bezierCurveTo(0.62, 1.28, 0.95, 0.55, 0, 0); add(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 8, curveSegments: 32 }), P('#e0474c'), [0, 0.1, -0.1]); return done(1.2, 0.6) }
    case 'diamond': { const m = it.material || it.color ? P('#9fe3f5') : std('#9fe3f5', { roughness: 0.03, metalness: 0.15, clearcoat: 1, flatShading: true }); m.flatShading = true; add(new THREE.CylinderGeometry(0.36, 0.62, 0.3, 8), m, [0, 0.86, 0]); add(new THREE.ConeGeometry(0.62, 0.72, 8), m, [0, 0.36, 0], 1, [Math.PI, 0, 0]); return done(1.02, 0.6) }
    case 'coin': { const m = it.color || it.material ? P('#ffc64a') : std('#ffc64a', { metalness: 1, roughness: 0.25 }); cyl(m, [0, 0.55, 0], 0.55, 0.55, 0.1, [Math.PI / 2, 0, 0], 56); ring(m, [0, 0.55, 0], 0.5, 0.045); plate(m, starPts(5, 0.26, 0.12), 0.03, [0, 0.55, 0.04]); return done(1.1, 0.55) }
    case 'moon': { ball(P('#e6e3d8'), [0, 0.8, 0], 0.8); for (let i = 0; i < 12; i++) { const a = i * 2.4, q = Math.acos(1 - ((i + 0.5) / 12) * 2); ball(D('#c9c5b8'), [Math.sin(q) * Math.cos(a) * 0.76, 0.8 + Math.cos(q) * 0.76, Math.sin(q) * Math.sin(a) * 0.76], 0.08 + (i % 3) * 0.05) } return done(1.6, 0.8) }
    case 'sun': { ball(std('#ffcf4a', { emissive: new THREE.Color('#ffb52e'), emissiveIntensity: 0.9 }), [0, 1, 0], 0.62); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; cone(std('#ffb23e', { emissive: new THREE.Color('#ff9d1f'), emissiveIntensity: 0.6 }), [Math.cos(a) * 0.85, 1 + Math.sin(a) * 0.85, 0], 0.1, 0.3, [0, 0, a - Math.PI / 2]) } return done(2, 1) }
    case 'saturn': { ball(P('#e3b878'), [0, 0.9, 0], 0.62); const r = ring(D('#cda66e'), [0, 0.9, 0], 1, 0.12, [1.25, 0.25, 0]); r.scale.z = 0.12; return done(1.55, 1.1) }
    case 'cloud': { const m = P('#f7f9fd'); for (const [x, y, r] of [[0, 0.5, 0.44], [0.45, 0.4, 0.34], [-0.45, 0.42, 0.35], [0.2, 0.75, 0.32], [-0.22, 0.72, 0.29], [0.78, 0.32, 0.22], [-0.78, 0.33, 0.22]]) ball(m, [x, y, 0], r); return done(1.05, 1) }
    case 'mountain': { cone(P('#7d8493'), [0, 0.95, 0], 1.35, 1.9, [0, 0.4, 0], 7); cone(D('#f7f9fd'), [0, 1.6, 0], 0.46, 0.64, [0, 0.4, 0], 7); cone(P('#7d8493'), [1, 0.55, 0.25], 0.8, 1.1, [0, 1, 0], 6); return done(1.92, 1.6) }
    case 'rock': add(new THREE.DodecahedronGeometry(0.55, 1), P('#8f8d88'), [0, 0.4, 0], [1.15, 0.78, 1]); return done(0.8, 0.62)
    case 'computer': { const m = P('#d7dae1'); box(m, [0, 0.03, 0.12], 1.25, 0.06, 0.8); box(D('#33343a'), [0, 0.065, 0.05], 1.1, 0.01, 0.42); box(m, [0, 0.45, -0.33], 1.25, 0.8, 0.05, [-0.22, 0, 0]); box(std('#17181c', { emissive: new THREE.Color('#24304a'), emissiveIntensity: 1, roughness: 0.1 }), [0, 0.455, -0.3], 1.14, 0.68, 0.02, [-0.22, 0, 0]); for (let i = 0; i < 4; i++) box(std('#8fd9a8', { emissive: new THREE.Color('#8fd9a8'), emissiveIntensity: 0.8 }), [-0.25 + (i % 2) * 0.09, 0.64 - i * 0.11, -0.247 + i * 0.024 - 0.03], 0.45 - (i % 2) * 0.12, 0.03, 0.01, [-0.22, 0, 0]); return done(0.86, 0.72) }
    case 'chart': { box(D('#2a2c33'), [0, 0.04, 0], 2.2, 0.08, 0.8); const v = [0.4, 0.62, 0.5, 0.85, 0.72, 1.1, 1.45]; v.forEach((h, i) => box(it.color || it.material ? P('#4fae6a') : D(i && v[i - 1] > h ? '#e0474c' : '#4fae6a'), [-0.9 + i * 0.3, 0.08 + h / 2, 0], 0.2, h, 0.3)); return done(1.55, 1.15, { seat: 0.08 }) }
    case 'crown': crown(it.color || it.material ? P('#ffc64a') : std('#ffc64a', { metalness: 1, roughness: 0.22 }), [0, 0.02, 0], 0.36); return done(0.42, 0.38)
    case 'hat': { const m = P('#26272c'); cyl(m, [0, 0.03, 0], 0.5, 0.5, 0.05); cyl(m, [0, 0.33, 0], 0.31, 0.29, 0.58); cyl(D('#e0474c'), [0, 0.13, 0], 0.3, 0.3, 0.1); return done(0.62, 0.5) }
    case 'sunglasses': { const m = it.color || it.material ? P('#1b1c20') : std('#101114', { roughness: 0.05, clearcoat: 1 }); for (const s of [1, -1]) { cyl(m, [s * 0.18, 0.15, 0], 0.15, 0.14, 0.05, [Math.PI / 2, 0, 0]); cyl(m, [s * 0.36, 0.18, -0.2], 0.016, 0.016, 0.42, [Math.PI / 2, 0, s * 0.1]) } cyl(m, [0, 0.18, 0], 0.02, 0.02, 0.14, [0, 0, Math.PI / 2]); return done(0.3, 0.36) }
    case 'balloon': { const m = it.material ? P('#e0474c') : std(it.color ? COLORS[it.color] : '#e0474c', { roughness: 0.15, clearcoat: 1 }); ball(m, [0, 1.62, 0], [0.4, 0.48, 0.4]); cone(m, [0, 1.12, 0], 0.06, 0.1); cyl(D('#e8e6df'), [0, 0.55, 0], 0.008, 0.008, 1.1, undefined, 6); return done(2.1, 0.42) }
    case 'candle': { cyl(P('#f4ead6'), [0, 0.4, 0], 0.14, 0.15, 0.8); cyl(D('#b98d5e'), [0, 0.03, 0], 0.3, 0.27, 0.06); ball(std('#ffd36a', { emissive: new THREE.Color('#ffab2e'), emissiveIntensity: 2.4 }), [0, 0.95, 0], [0.055, 0.12, 0.055]); return done(1.08, 0.3) }
    case 'umbrella': { add(new THREE.SphereGeometry(0.85, 16, 14, 0, Math.PI * 2, 0, 1.15), Object.assign(P('#e0474c'), { side: THREE.DoubleSide, flatShading: true }), [0, 0.95, 0]); cyl(D('#7a5236'), [0, 0.95, 0], 0.022, 0.022, 1.75); ring(D('#7a5236'), [0.07, 0.08, 0], 0.07, 0.022); return done(1.85, 0.8, { inner: 0 }) }
    case 'gift': { box(P('#4f7cf0'), [0, 0.42, 0], 0.85, 0.84, 0.85); const r = D('#f4c93f'); box(r, [0, 0.42, 0], 0.14, 0.86, 0.87); box(r, [0, 0.42, 0], 0.87, 0.86, 0.14); for (const s of [1, -1]) ring(r, [s * 0.16, 0.97, 0], 0.13, 0.045, [0, 0, s * 0.4]); return done(1.1, 0.6, { seat: 0.85 }) }
    case 'sword': { box(P('#dfe4ee'), [0, 0.95, 0], 0.1, 1.15, 0.025); cone(P('#dfe4ee'), [0, 1.59, 0], 0.07, 0.16, [0, 0.78, 0], 4).scale.z = 0.3; box(D('#ffc64a', { metalness: 1, roughness: 0.3 }), [0, 0.36, 0], 0.4, 0.06, 0.08); cyl(D('#6b4730'), [0, 0.2, 0], 0.035, 0.035, 0.28); ball(D('#ffc64a', { metalness: 1, roughness: 0.3 }), [0, 0.04, 0], 0.055); return done(1.66, 0.22) }
    case 'drum': { cyl(P('#d8434a'), [0, 0.42, 0], 0.55, 0.55, 0.7); cyl(D('#f7f1e2'), [0, 0.79, 0], 0.54, 0.54, 0.03); for (const y of [0.09, 0.76]) ring(D('#e8b33c'), [0, y, 0], 0.56, 0.035, [Math.PI / 2, 0, 0]); return done(0.82, 0.58) }
    case 'island': { ball(D('#ecd9a4'), [0, 0, 0], [1.7, 0.36, 1.4]); ball(P('#6db36a'), [0, 0.12, 0], [1.15, 0.36, 0.95]); return done(0.46, 1.7) }
    case 'fence': { const m = P('#f3efe6'); for (let i = 0; i < 7; i++) { box(m, [-0.9 + i * 0.3, 0.42, 0], 0.13, 0.8, 0.05); cone(m, [-0.9 + i * 0.3, 0.88, 0], 0.09, 0.13, [0, 0.78, 0], 4) } for (const y of [0.25, 0.6]) box(m, [0, y, -0.04], 2.1, 0.08, 0.04); return done(0.95, 1.05) }
    case 'flag': { cyl(D('#d7dae1'), [0, 0.8, 0], 0.022, 0.025, 1.6); const geo = new THREE.PlaneGeometry(0.85, 0.52, 20, 6), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7) * 0.06 * (p.getX(i) + 0.43)); geo.computeVertexNormals(); add(geo, Object.assign(P('#f58aa0'), { side: THREE.DoubleSide }), [0.45, 1.32, 0]); return done(1.62, 0.5) }
    default: { ball(P('#e0474c'), [0, 0.5, 0], 0.5); if (!it.material) for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0]]) ring(D('#f7f3ea'), [0, 0.5, 0], 0.495, 0.018, r); return done(1, 0.5) }
  }
}

/** Puts every thing in its place and returns the group, with a function that moves what should move. */
export function assemble(scene: Scene): { group: THREE.Group; radius: number; height: number; tick: (t: number) => void } {
  const group = new THREE.Group(), at = new Map<number, { holder: THREE.Group; b: Built; k: number; half: number }>(), moving: { o: THREE.Object3D; m: string; y: number }[] = []
  let right = 0, leftSide = 0, turn = 0, height = 1
  const riders = new Set(scene.items.filter(i => i.rel === 'riding').map(i => i.to))
  for (const item of scene.items) {
    const it = { ...item, rides: riders.has(item.id) }, holder = new THREE.Group(), k = it.size, first = build(it), n = it.count, copies: THREE.Object3D[] = []
    for (let i = 0; i < n; i++) { const c = i ? build(it).g : first.g, cols = Math.min(n, 4), row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), w = new THREE.Group(); w.add(c); w.position.set((((i % cols) - (inRow - 1) / 2) * first.r * 2.15) * k, 0, -row * first.r * 2 * k); c.scale.multiplyScalar(k); holder.add(w); copies.push(w) }
    const half = first.r * k * (n > 1 ? Math.min(n, 4) * 1.05 : 1), me = { holder, b: first, k, half }
    const h = it.to !== undefined ? at.get(it.to) : undefined
    if (h && (it.rel === 'wearing' || it.rel === 'holding')) {
      const p = it.rel === 'holding' ? h.b.hand ?? [h.b.r, h.b.top * 0.5, 0.2] : it.noun === 'sunglasses' ? h.b.eye ?? [0, h.b.top * 0.8, h.b.r] : h.b.head ?? [0, h.b.top, 0]
      const fit = it.noun === 'sunglasses' ? 0.92 * ((h.b.headR ?? 0.3) / 0.36) : it.rel === 'wearing' ? (h.b.headR ?? 0.3) / (it.noun === 'crown' ? 0.42 : 0.38) : 0.62, body = h.holder.children[0]?.children[0] ?? h.holder
      holder.scale.setScalar(fit); holder.position.fromArray(p); if (it.noun === 'sunglasses') holder.position.y -= 0.15 * fit
      body.add(holder)
    } else {
      const seat = (first.seat ?? first.top) * k
      if (!h) { if (at.size) { holder.position.x = right + half + 0.35; right = holder.position.x + half } else { right = half; leftSide = -half } }
      else if (it.rel === 'on' || it.rel === 'riding') { holder.position.copy(h.holder.position); h.holder.position.y += seat - (h.b.drop ?? 0) * h.k; h.holder.position.z += it.noun === 'sofa' || it.noun === 'chair' ? 0.06 : 0; right = Math.max(right, holder.position.x + half); leftSide = Math.min(leftSide, holder.position.x - half) }
      else if (it.rel === 'in') { holder.position.copy(h.holder.position); const s = Math.min(0.9, (first.r * k * 0.95) / (h.b.r * h.k)); if (first.inner !== undefined) h.holder.scale.setScalar(s); h.holder.position.y += (first.inner ?? 0.1) * k; right = Math.max(right, half); leftSide = Math.min(leftSide, -half) }
      else if (it.rel === 'under') { holder.position.copy(h.holder.position); h.holder.position.z += first.r * k * 0.55; if (first.top * k < h.b.top * h.k * 1.3) holder.position.y += h.b.top * h.k * 0.6 }
      else if (it.rel === 'behind') { holder.position.copy(h.holder.position); holder.position.z += h.half + first.r * k + 0.1 }
      else if (it.rel === 'front') { holder.position.copy(h.holder.position); holder.position.z -= h.half + first.r * k + 0.15 }
      else if (turn++ % 2 === 0) { holder.position.x = right + half + 0.25; right = holder.position.x + half } else { holder.position.x = leftSide - half - 0.25; leftSide = holder.position.x - half }
      if (['sun', 'moon', 'cloud', 'saturn', 'plane'].includes(it.noun) && it.rel !== 'on' && scene.items.length > 1) { holder.position.y += 2.1; holder.position.z -= 0.8 }
      group.add(holder)
    }
    at.set(it.id, me)
    if (it.motion) copies.forEach(o => moving.push({ o, m: it.motion!, y: o.position.y }))
  }
  const bounds = new THREE.Box3().setFromObject(group), c = bounds.getCenter(new THREE.Vector3())
  if (scene.items.length) { group.position.x -= c.x; group.position.z -= c.z; height = bounds.max.y }
  const size = bounds.getSize(new THREE.Vector3())
  return {
    group, height, radius: scene.items.length ? Math.max(size.x, size.y, size.z) / 2 : 1,
    tick(t) { moving.forEach(({ o, m, y }, i) => { const p = t + i * 0.4; if (m === 'spin') o.rotation.y = p * 1.4; if (m === 'jump') o.position.y = y + Math.abs(Math.sin(p * 3)) * 0.55; if (m === 'float') o.position.y = y + 0.55 + Math.sin(p * 1.5) * 0.18; if (m === 'dance') { o.rotation.z = Math.sin(p * 5) * 0.13; o.position.y = y + Math.abs(Math.sin(p * 5)) * 0.1 } }) },
  }
}
