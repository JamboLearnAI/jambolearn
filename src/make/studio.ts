import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { AsciiStage } from '../ascii/stage'
import { assemble } from './objects'
import type { Scene } from './parse'

const SKY: Record<Scene['time'], [string, string]> = { day: ['#a9c4c0', '#dcd9cc'], sunset: ['#e39a86', '#f3cfa6'], night: ['#1b2036', '#39415f'] }
const GROUND: Partial<Record<Scene['place'], string>> = { space: '#8e8f97', snow: '#f2f6fb', beach: '#ecd9a4', sea: '#3d8fb5', grass: '#79b06c' }

export class Studio {
  private r: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200)
  private ctl: OrbitControls
  private sun = new THREE.DirectionalLight(0xffffff, 2.6)
  private sky = new THREE.HemisphereLight(0xffffff, 0x8a8578, 0.7)
  private ground: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>
  private stars: THREE.Points
  private now: ReturnType<typeof assemble> | null = null
  private raf = 0
  private size0 = 1
  private ro: ResizeObserver
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
    this.r.shadowMap.enabled = true
    this.r.shadowMap.type = THREE.PCFShadowMap
    this.r.toneMapping = THREE.NeutralToneMapping
    const pm = new THREE.PMREMGenerator(this.r)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 5
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ roughness: 1 }))
    this.ground.rotation.x = -Math.PI / 2
    this.ground.receiveShadow = true
    const p = new Float32Array(1500).map((_, i) => { const n = Math.floor(i / 3), a = n * 2.399, y = 0.05 + (n / 500) * 0.95, q = Math.sqrt(1 - y * y); return 70 * [Math.cos(a * 7) * q, y, Math.sin(a * 7) * q][i % 3] })
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, fog: false }))
    this.scene.add(this.sun, this.sun.target, this.sky, this.ground, this.stars)
    this.ctl = new OrbitControls(this.cam, canvas)
    this.ctl.enableDamping = true; this.ctl.autoRotate = !this.still; this.ctl.autoRotateSpeed = 0.9; this.ctl.maxPolarAngle = Math.PI / 2 - 0.03; this.ctl.enablePan = false
    this.ctl.addEventListener('start', () => (this.ctl.autoRotate = false))
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas); this.size()
    const loop = (t: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden || !this.now) return; this.now.tick(this.still ? 0 : t / 1000); this.ctl.update(); this.r.render(this.scene, this.cam) }
    loop(0)
  }
  private size() { const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.r.setPixelRatio(Math.min(2, devicePixelRatio)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }

  show(s: Scene, keepView = false) {
    if (this.now) { this.scene.remove(this.now.group); clear(this.now.group) }
    this.now = assemble(s)
    this.scene.add(this.now.group)
    const [a, b] = s.place === 'space' ? ['#07080d', '#07080d'] : SKY[s.time], night = s.time === 'night'
    this.scene.background = new THREE.Color(a).lerp(new THREE.Color(b), 0.35)
    this.scene.fog = s.place === 'space' ? null : new THREE.Fog(this.scene.background as THREE.Color, 16, 48)
    this.scene.environmentIntensity = night ? 0.28 : 0.5
    this.ground.material.color.set(GROUND[s.place] ?? (night ? '#2c3350' : b)); this.ground.material.roughness = s.place === 'sea' ? 0.12 : 1
    this.stars.visible = night
    this.sun.color.set(night ? '#b9c8ff' : s.time === 'sunset' ? '#ffb37a' : '#fff4e2'); this.sun.intensity = night ? 1.5 : 2.3; this.sky.intensity = night ? 0.25 : 0.7
    const R = Math.max(1.2, this.now.radius)
    this.sun.position.set(R * 2.2, s.time === 'sunset' ? R * 1.7 : R * 3.4, R * 2.4)
    const c = this.sun.shadow.camera; c.left = c.bottom = -R * 2.4; c.right = c.top = R * 2.4; c.far = R * 12; c.updateProjectionMatrix()
    this.ctl.target.set(0, this.now.height * 0.46, 0)
    if (keepView) this.cam.position.sub(this.ctl.target).multiplyScalar(R / this.size0).add(this.ctl.target)
    this.size0 = R
    if (!keepView) { const d = (R / Math.tan((this.cam.fov * Math.PI) / 360)) * 1.22 / Math.min(1, this.cam.aspect); this.cam.position.set(d * 0.42, this.now.height * 0.5 + d * 0.26, d * 0.87) }
    this.ctl.minDistance = R; this.ctl.maxDistance = R * 14
    // Draw at once, so a tab that gets few frames still shows the scene.
    this.ctl.update(); this.r.render(this.scene, this.cam)
  }
  png(): Promise<Blob> { this.r.render(this.scene, this.cam); return new Promise(ok => this.canvas.toBlob(b => ok(b!), 'image/png')) }
  async glb(): Promise<Blob> { const out = await new GLTFExporter().parseAsync(this.now!.group, { binary: true }); return new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' }) }
  film(seconds: number): Promise<{ blob: Blob; ext: string }> {
    const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t))
    if (!type) return Promise.reject(new Error('This browser cannot record video.'))
    const rec = new MediaRecorder(this.canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 9e6 }), parts: Blob[] = [], was = this.ctl.autoRotate, sp = this.ctl.autoRotateSpeed
    this.ctl.autoRotate = true; this.ctl.autoRotateSpeed = 60 / seconds
    rec.ondataavailable = e => parts.push(e.data)
    return new Promise((ok, no) => { rec.onstop = () => { this.ctl.autoRotate = was; this.ctl.autoRotateSpeed = sp; ok({ blob: new Blob(parts, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' }) }; rec.onerror = () => no(new Error('The recording failed.')); rec.start(); setTimeout(() => rec.stop(), seconds * 1000) })
  }
  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.ctl.dispose(); if (this.now) clear(this.now.group); this.r.dispose() }
}
const clear = (g: THREE.Object3D) => g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { [m.material].flat().forEach(x => x.dispose()) } })

/** The same scene, drawn as characters. */
export function letters(canvas: HTMLCanvasElement) {
  const st = new AsciiStage(canvas, { cell: 5, gain: 1.05 })
  let now: ReturnType<typeof assemble> | null = null
  const turn = new THREE.Group()
  st.scene.add(turn)
  st.onFrame = t => { if (now) { now.tick(t); turn.rotation.y = Math.sin(t * 0.3) * 0.6 } }
  return { show(s: Scene) { if (now) { turn.remove(now.group); clear(now.group) } now = assemble(s); now.group.position.y = -now.height / 2; turn.add(now.group); st.camera.position.z = Math.max(1.2, now.radius) * 4.5 }, dispose: () => st.dispose() }
}
