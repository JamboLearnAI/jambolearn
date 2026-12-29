import * as THREE from 'three'

export const BONE = 0xe4e4e1, PINK = 0xf58aa0, GREEN = 0x8fd9a8, BLUE = 0x7f9bf0, GOLD = 0xf0bd57, DIM = 0x55565c
export type Figure = { group: THREE.Group; tick: (t: number) => void }

const mat = (color: number, glow = 0) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, emissive: color, emissiveIntensity: glow })
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: number[] = [0, 0, 0], s: number | number[] = 1) => {
  const x = new THREE.Mesh(g, m)
  x.position.fromArray(p)
  if (typeof s === 'number') x.scale.setScalar(s); else x.scale.fromArray(s)
  return x
}
const ball = new THREE.SphereGeometry(1, 28, 20)

/** The mascot. An elephant never forgets. */
export function elephant(accent = PINK): Figure {
  const group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group()
  const hide = mat(0x74767f), skin = mat(0xb4b6be), light = mat(BONE, 0.12), pink = mat(accent, 0.25), dark = mat(0x0b0b0d)
  body.add(mesh(ball, hide, [-0.15, 0, 0], [1.38, 1.12, 1.06]))
  const legs = [[0.62, 0.55], [0.62, -0.55], [-0.95, 0.55], [-0.95, -0.55]].map(([x, z]) => {
    const l = new THREE.Group()
    l.position.set(x, -0.65, z)
    l.add(mesh(new THREE.CylinderGeometry(0.36, 0.4, 1.25, 18), hide, [0, -0.55, 0]), mesh(ball, light, [0.16, -1.1, 0], [0.3, 0.12, 0.34]))
    body.add(l)
    return l
  })
  const tail = [0, 1, 2, 3, 4].map(i => { const m = mesh(ball, i === 4 ? pink : hide, [-1.5 - i * 0.1, 0.25 - i * 0.2, 0], i === 4 ? 0.13 : 0.08); body.add(m); return m })
  head.position.set(1.25, 0.72, 0)
  head.add(mesh(ball, skin, [0, 0, 0], [0.86, 0.9, 0.82]))
  const ears = [1, -1].map(s => {
    const e = new THREE.Group()
    e.position.set(-0.2, 0.18, s * 0.62)
    e.add(mesh(ball, skin, [-0.12, -0.05, s * 0.62], [0.16, 0.92, 0.78]), mesh(ball, pink, [0, -0.08, s * 0.64], [0.1, 0.68, 0.56]))
    head.add(e)
    return e
  })
  for (const s of [1, -1]) {
    head.add(mesh(ball, dark, [0.68, 0.24, s * 0.4], 0.15), mesh(ball, mat(0xffffff, 1), [0.79, 0.31, s * 0.44], 0.05))
    const tusk = mesh(new THREE.ConeGeometry(0.1, 0.62, 12), mat(0xffffff, 0.45), [0.86, -0.5, s * 0.36])
    tusk.rotation.z = -2.2
    head.add(tusk)
  }
  const trunk = Array.from({ length: 17 }, (_, i) => { const m = mesh(ball, i > 14 ? pink : skin, [0, 0, 0], 0.33 - i * 0.0115); head.add(m); return m })
  body.add(head)
  group.add(body)
  return {
    group,
    tick(t) {
      body.position.y = Math.sin(t * 1.6) * 0.04
      head.rotation.set(Math.sin(t * 0.7) * 0.08, Math.sin(t * 0.5) * 0.16, Math.sin(t * 0.9) * 0.05)
      ears.forEach((e, i) => (e.rotation.y = (i ? 1 : -1) * (0.38 + Math.sin(t * 2.1 + i * 0.3) * 0.2)))
      const lift = 0.5 + 0.5 * Math.sin(t * 0.55)
      let x = 0.72, y = -0.15, a = -0.7
      trunk.forEach((m, i) => {
        m.position.set(x, y, Math.sin(t * 0.8 + i * 0.16) * i * 0.011)
        a += i < 6 ? -0.13 : 0.27 + lift * 0.1
        x += Math.cos(a) * 0.155
        y += Math.sin(a) * 0.155
      })
      tail.forEach((m, i) => (m.position.z = Math.sin(t * 2.4 + i * 0.4) * 0.05 * i))
      legs.forEach((l, i) => (l.rotation.z = Math.sin(t * 0.8 + i * 1.7) * 0.03))
    },
  }
}

/** The elephant with the words it is learning drifting around it. */
export function hero(): Figure {
  const e = elephant(), group = new THREE.Group()
  e.group.rotation.y = -0.5
  e.group.scale.setScalar(1.12)
  group.add(e.group)
  const colours = [PINK, BONE, GREEN, BONE, GOLD, BONE, BLUE, BONE, PINK]
  const tiles = colours.map((c, i) => { const m = mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), mat(c, 0.25)); m.userData.a = (i / colours.length) * Math.PI * 2; group.add(m); return m })
  return {
    group,
    tick(t) {
      e.tick(t)
      e.group.rotation.y = -0.98 + Math.sin(t * 0.25) * 0.2
      tiles.forEach((m, i) => {
        const a = m.userData.a + t * 0.16
        m.position.set(Math.cos(a) * 2.95, Math.sin(a * 2 + i) * 0.35 + 0.25 + Math.sin(a) * 1.35, Math.sin(a) * 1.9)
        m.rotation.set(t * 0.5 + i, t * 0.4, 0)
      })
    },
  }
}

function bubble(w: number, h: number, m: THREE.Material, side: number) {
  const s = new THREE.Shape(), r = 0.3
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r)
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
  const g = new THREE.Group()
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05 }), m))
  const tip = mesh(new THREE.ConeGeometry(0.24, 0.55, 3), m, [side * (w / 2 - 0.55), -h / 2 - 0.2, 0.1])
  tip.rotation.z = Math.PI
  g.add(tip)
  return g
}
const stroke = (pts: number[][], m: THREE.Material, r = 0.1) => {
  const g = new THREE.Group()
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...(pts[i] as [number, number, number])), b = new THREE.Vector3(...(pts[i + 1] as [number, number, number]))
    const c = mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 10), m)
    c.position.copy(a).lerp(b, 0.5)
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    g.add(c)
  }
  return g
}

/** A wrong answer, then the right one. */
export function correction(): Figure {
  const group = new THREE.Group(), slate = mat(0x50525a)
  const a = bubble(2.9, 1.5, slate, -1), b = bubble(3.3, 1.7, slate, 1)
  a.position.set(-0.7, 1.35, -0.3); b.position.set(0.55, -1.05, 0.4)
  const no = new THREE.Group()
  no.add(stroke([[-0.3, 0.3, 0.45], [0.3, -0.3, 0.45]], mat(PINK, 0.5)), stroke([[0.3, 0.3, 0.45], [-0.3, -0.3, 0.45]], mat(PINK, 0.5)))
  const yes = stroke([[-0.48, 0.02, 0.45], [-0.12, -0.36, 0.45], [0.55, 0.42, 0.45]], mat(GREEN, 0.5), 0.12)
  a.add(no); b.add(yes)
  group.add(a, b)
  return {
    group,
    tick(t) {
      const c = (t * 0.35) % 1
      a.rotation.set(0.05, 0.35 + Math.sin(t * 0.6) * 0.18, 0.04); b.rotation.set(-0.05, -0.32 + Math.sin(t * 0.6 + 1) * 0.18, -0.03)
      no.scale.setScalar(0.75 + 0.45 * Math.max(0, Math.sin(c * Math.PI * 2)))
      yes.scale.setScalar(0.75 + 0.5 * Math.max(0, -Math.sin(c * Math.PI * 2)))
      a.position.y = 1.35 + Math.sin(t) * 0.07; b.position.y = -1.05 + Math.sin(t + 2) * 0.07
    },
  }
}

/** Thirty seconds on the clock. */
export function clock(): Figure {
  const group = new THREE.Group(), hand = new THREE.Group()
  group.add(mesh(new THREE.TorusGeometry(1.75, 0.24, 16, 56), mat(BONE, 0.1)))
  const face = mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.12, 48), mat(0x34353b), [0, 0, -0.1])
  face.rotation.x = Math.PI / 2
  group.add(face, mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 14), mat(BONE), [0, 2.15, 0]), mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 14), mat(PINK, 0.3), [0, 2.4, 0]))
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; group.add(mesh(ball, mat(i % 3 ? 0x8a8b92 : GREEN, 0.3), [Math.sin(a) * 1.3, Math.cos(a) * 1.3, 0.1], i % 3 ? 0.07 : 0.13)) }
  hand.add(mesh(new THREE.BoxGeometry(0.14, 1.2, 0.12), mat(PINK, 0.5), [0, 0.52, 0.18]), mesh(ball, mat(PINK, 0.5), [0, 0, 0.18], 0.19))
  group.add(hand)
  return { group, tick(t) { group.rotation.set(0.12, Math.sin(t * 0.5) * 0.55, 0.06); hand.rotation.z = -Math.floor(t * 2) * (Math.PI / 15) } }
}

/** A token's supply as a hundred blocks, coloured by who holds them. */
export function supply(): Figure {
  const group = new THREE.Group(), cols = [PINK, GOLD, BONE, BLUE, GREEN, 0x74767e], share = [9, 14, 31, 22, 12, 12]
  const list = share.flatMap((n, i) => Array<number>(n).fill(cols[i]))
  const g = new THREE.BoxGeometry(0.33, 0.33, 0.33), ms = new Map(cols.map(c => [c, mat(c, 0.22)]))
  const cubes = list.map((c, i) => { const m = mesh(g, ms.get(c)!, [((i % 10) - 4.5) * 0.56, (4.5 - Math.floor(i / 10)) * 0.51, 0]); group.add(m); return m })
  return {
    group,
    tick(t) {
      group.rotation.set(-0.08, Math.sin(t * 0.35) * 0.28, 0.02)
      cubes.forEach((m, i) => { const w = Math.sin(t * 1.3 - (i % 10) * 0.35 - Math.floor(i / 10) * 0.3); m.position.z = w * 0.22 + (i < 9 ? 0.5 : 0) })
    },
  }
}

/** Simple solids, turning. */
export function solids(): Figure {
  const group = new THREE.Group()
  const list = [
    mesh(new THREE.BoxGeometry(1.35, 1.35, 1.35), mat(BLUE, 0.1), [-1.15, -0.95, 0.4]), mesh(new THREE.ConeGeometry(0.85, 1.7, 32), mat(PINK, 0.1), [1.25, 0.95, 0]),
    mesh(new THREE.TorusGeometry(0.66, 0.28, 16, 40), mat(GOLD, 0.1), [-0.95, 1.15, -0.2]), mesh(ball, mat(BONE, 0.05), [1.05, -1.0, 0.6], 0.82),
    mesh(new THREE.IcosahedronGeometry(0.55), mat(GREEN, 0.15), [0.05, 0.05, 1.2]),
  ]
  group.add(...list)
  return { group, tick(t) { group.rotation.y = Math.sin(t * 0.3) * 0.5; list.forEach((m, i) => m.rotation.set(t * 0.3 + i, t * 0.42 + i, 0)) } }
}

/** An open book with one page turning. */
export function book(): Figure {
  const group = new THREE.Group(), paper = mat(BONE, 0.05), cover = mat(PINK, 0.12)
  for (const s of [1, -1]) {
    const side = new THREE.Group()
    const c = mesh(new THREE.BoxGeometry(2.05, 0.1, 2.75), cover, [s * 1.02, -0.14, 0]), p = mesh(new THREE.BoxGeometry(1.88, 0.2, 2.5), paper, [s * 0.95, 0.02, 0])
    side.add(c, p)
    for (let i = 0; i < 7; i++) side.add(mesh(new THREE.BoxGeometry(i % 3 === 2 ? 0.9 : 1.4, 0.05, 0.1), mat(i === 1 && s > 0 ? PINK : 0x4a4b52, 0.05), [s * (i % 3 === 2 ? 0.72 : 0.95), 0.14, -0.95 + i * 0.31]))
    side.rotation.z = s * 0.16
    group.add(side)
  }
  const page = new THREE.Group()
  page.add(mesh(new THREE.BoxGeometry(1.85, 0.03, 2.45), paper, [0.95, 0.05, 0]))
  page.position.y = 0.16
  group.add(page)
  return { group, tick(t) { group.rotation.set(0.82, Math.sin(t * 0.3) * 0.28, 0); group.position.y = Math.sin(t) * 0.05; page.rotation.z = 0.2 + (0.5 - 0.5 * Math.cos(((t * 0.4) % 1) * Math.PI)) * 2.75 } }
}

/** The model as a file: something you can hold. */
export function disk(): Figure {
  const group = new THREE.Group()
  group.add(
    mesh(new THREE.BoxGeometry(3.1, 3.2, 0.26), mat(0x8d90a0, 0.04)), mesh(new THREE.BoxGeometry(1.7, 1.05, 0.12), mat(BONE, 0.25), [0.1, 1.06, 0.14]),
    mesh(new THREE.BoxGeometry(0.34, 0.75, 0.14), mat(0x26272c), [0.55, 1.06, 0.2]), mesh(new THREE.BoxGeometry(2.35, 1.5, 0.1), mat(0xffffff, 0.12), [0, -0.72, 0.14]),
    mesh(new THREE.BoxGeometry(2.35, 0.2, 0.12), mat(PINK, 0.4), [0, -0.08, 0.16]),
  )
  for (let i = 0; i < 3; i++) group.add(mesh(new THREE.BoxGeometry(1.8 - i * 0.35, 0.09, 0.05), mat(0x3b3c43), [-0.12 - i * 0.17, -0.55 - i * 0.3, 0.22]))
  return { group, tick(t) { group.rotation.set(0.16 + Math.sin(t * 0.5) * 0.1, Math.sin(t * 0.45) * 0.75, 0.05) } }
}

/** A word as a flat plate, for the wall of characters in the footer. */
export function word(text: string): Figure & { aspect: number } {
  const c = document.createElement('canvas'), x = c.getContext('2d')!
  c.width = 1800; c.height = 700
  const paint = () => { x.clearRect(0, 0, c.width, c.height); x.font = 'italic 400px "Instrument Serif", serif'; x.font = `italic ${Math.floor((400 * 1720) / x.measureText(text).width)}px "Instrument Serif", serif`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, c.height / 2 - 30) }
  paint()
  const tex = new THREE.CanvasTexture(c)
  document.fonts?.load('italic 64px "Instrument Serif"').then(() => { paint(); tex.needsUpdate = true })
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, time: { value: 0 } }, transparent: true,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 v; uniform sampler2D map; uniform float time; void main(){ float a = texture2D(map, v).a; float w = .16 + .3 * pow(.5 + .5 * sin(v.x * 9. - time * .8 + v.y * 3.), 3.); gl_FragColor = vec4(vec3(w), a); }',
  })
  const group = new THREE.Group()
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(18, 7), m))
  return { group, aspect: 18 / 7, tick(t) { m.uniforms.time.value = t } }
}

/** The Pantheon in Rome: porch, pediment, drum and stepped dome. Drawn faintly behind the landing. */
export function pantheon(): Figure {
  const group = new THREE.Group(), b = new THREE.Group(), m = mat(BONE), dark = mat(0x77787d), shade = mat(0x3c3d42)
  const box = (w: number, h: number, d: number, p: number[], k = m) => b.add(mesh(new THREE.BoxGeometry(w, h, d), k, p))
  const roof = (w: number, h: number, d: number, p: number[], k = m) => {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath()
    b.add(mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), k, p))
  }
  // steps, the round hall and its three cornices
  for (let i = 0; i < 3; i++) box(8.2 - i * 0.28, 0.13, 3 - i * 0.24, [0, -2.3 + i * 0.13, 1.7], i % 2 ? dark : m)
  b.add(mesh(new THREE.CylinderGeometry(4.3, 4.3, 5.4, 72), dark, [0, 0.45, -3.6]))
  for (const y of [-0.5, 1.4, 3.1]) b.add(mesh(new THREE.CylinderGeometry(4.45, 4.45, 0.16, 72), m, [0, y, -3.6]))
  // the dome rises in rings before it turns smooth
  for (let i = 0; i < 6; i++) b.add(mesh(new THREE.CylinderGeometry(4.1 - i * 0.24, 4.22 - i * 0.24, 0.17, 72), i % 2 ? dark : m, [0, 3.26 + i * 0.17, -3.6]))
  b.add(mesh(new THREE.SphereGeometry(3.3, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), m, [0, 4, -3.6], [1, 0.6, 1]))
  // the block between hall and porch, with the older pediment line
  box(7.7, 4.7, 1.4, [0, 0.1, -0.2], dark); roof(7.6, 1.2, 0.2, [0, 2.45, 0.42], dark); box(6.9, 3.5, 0.05, [0, -0.2, 0.52], shade)
  // porch: eight columns in front, two more rows behind
  for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) {
    if (r && i % 2 === 0 && i !== 0) continue
    const x = -3.5 + i, z = 2.6 - r * 0.85, k = r ? dark : m
    b.add(mesh(new THREE.CylinderGeometry(0.2, 0.25, 3.1, 18), k, [x, -0.32, z]), mesh(new THREE.CylinderGeometry(0.34, 0.21, 0.36, 12), k, [x, 1.36, z]), mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), k, [x, -1.9, z]))
  }
  box(7.9, 0.3, 2.9, [0, 1.7, 1.45]); box(7.75, 0.22, 2.8, [0, 1.95, 1.45], dark); box(8.2, 0.14, 3.05, [0, 2.12, 1.5])
  roof(8.2, 1.5, 2.9, [0, 2.18, 0]); roof(6.6, 1.1, 0.04, [0, 2.32, 2.89], shade)
  b.position.y = -1.2
  group.add(b)
  return { group, tick(t) { b.rotation.set(0.05, -0.3 + Math.sin(t * 0.08) * 0.09, 0) } }
}
