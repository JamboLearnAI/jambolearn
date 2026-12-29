import * as THREE from 'three'

const RAMP = " .'-:;!|/+=*%$#&@"
const FIELD = " /\\|-+/|"

function atlas(chars: string, w: number, h: number, weight = 500) {
  const c = document.createElement('canvas')
  c.width = w * chars.length
  c.height = h
  const x = c.getContext('2d')!
  x.fillStyle = '#fff'
  x.font = `${weight} ${Math.round(h * 0.86)}px "IBM Plex Mono", ui-monospace, monospace`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  ;[...chars].forEach((g, i) => x.fillText(g, (i + 0.5) * w, h * 0.54))
  const t = new THREE.CanvasTexture(c)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.generateMipmaps = false
  return t
}

export type StageOptions = { cell?: number; field?: boolean; fieldAlpha?: number; gain?: number; dpr?: number }

/** Draws a three.js scene as characters: the scene goes into a tiny picture, then every pixel of it becomes one glyph. */
export class AsciiStage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
  readonly renderer: THREE.WebGLRenderer
  private target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private post = new THREE.Scene()
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private u: Record<string, THREE.IUniform>
  private raf = 0
  private last = 0
  private ro: ResizeObserver
  private visible = true
  private io: IntersectionObserver
  readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches
  onFrame: ((t: number, dt: number) => void) | null = null
  width = 1
  height = 1
  /** World units from top to bottom of the picture, at the origin. */
  get span() { return 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z }

  constructor(readonly canvas: HTMLCanvasElement, private o: StageOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
    this.renderer.setClearColor(0, 0)
    this.camera.position.z = 14
    const key = new THREE.DirectionalLight(0xffffff, 2.5)
    key.position.set(-3, 5, 6)
    const rim = new THREE.DirectionalLight(0xffffff, 0.9)
    rim.position.set(5, 1, -3)
    this.scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.42))
    const cw = o.cell ?? 5, ch = Math.round(cw * 1.8)
    const k = 4
    this.u = {
      tScene: { value: this.target.texture }, tGlyph: { value: atlas(RAMP, cw * k, ch * k, 600) }, nGlyph: { value: RAMP.length },
      tField: { value: atlas(FIELD, 48, 84) }, nField: { value: FIELD.length },
      size: { value: new THREE.Vector2(1, 1) }, cell: { value: new THREE.Vector2(cw, ch) }, fcell: { value: new THREE.Vector2(9, 18) },
      time: { value: 0 }, fieldAlpha: { value: o.field === false ? 0 : (o.fieldAlpha ?? 0.13) }, gain: { value: o.gain ?? 1 },
      pointer: { value: new THREE.Vector2(-999, -999) }, fieldLeft: { value: 0 },
    }
    this.quad.material = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D tScene, tGlyph, tField;
        uniform float nGlyph, nField, time, fieldAlpha, gain, fieldLeft;
        uniform vec2 size, cell, fcell, pointer;
        float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 px = vec2(vUv.x, 1. - vUv.y) * size;
          vec4 outc = vec4(0.);
          if (fieldAlpha > 0.) {
            vec2 fc = floor(px / fcell), fi = fract(px / fcell);
            float n = noise(fc * .13 + vec2(time * .05, -time * .03)), h = hash(fc + floor(time * .35 + hash(fc) * 9.) * .37);
            float g = floor(h * nField);
            float ink = texture2D(tField, vec2((g + fi.x) / nField, 1. - fi.y)).a;
            float near = exp(-dot(px - pointer, px - pointer) / 16000.);
            float a = fieldAlpha * smoothstep(.22, .78, n) + near * .22;
            outc = vec4(vec3(.62, .63, .66), ink * a * smoothstep(fieldLeft - 30., fieldLeft + 60., px.x));
          }
          vec2 c = floor(px / cell), f = fract(px / cell);
          vec2 suv = (c + .5) * cell / size;
          vec4 s = texture2D(tScene, vec2(suv.x, 1. - suv.y));
          if (s.a > .12) {
            vec3 col = pow(clamp(s.rgb / s.a, 0., 1.), vec3(1. / 2.2));
            float l = clamp(dot(col, vec3(.35, .5, .15)) * gain * (1. + (hash(c + floor(time * 2.)) - .5) * .14), 0., 1.);
            l = pow(l, 1.25) * smoothstep(.1, .7, s.a);
            float g = clamp(floor(l * nGlyph), 1., nGlyph - 1.);
            float ink = texture2D(tGlyph, vec2((g + f.x) / nGlyph, 1. - f.y)).a;
            float m = max(col.r, max(col.g, col.b));
            vec3 hue = col / max(m, .001);
            outc = vec4(hue * mix(.4, 1., smoothstep(0., .7, l)), ink);
          }
          gl_FragColor = vec4(outc.rgb * outc.a, outc.a);
        }`,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    })
    this.quad.frustumCulled = false
    this.post.add(this.quad)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting })
    this.io.observe(canvas)
    this.resize()
    document.fonts?.load('600 16px "IBM Plex Mono"').then(() => {
      this.u.tGlyph.value.dispose(); this.u.tField.value.dispose()
      this.u.tGlyph.value = atlas(RAMP, cw * k, ch * k, 600)
      this.u.tField.value = atlas(FIELD, 48, 84)
      this.draw(this.last)
    }).catch(() => {})
    this.loop(0)
  }

  set pointer(p: [number, number]) { this.u.pointer.value.set(p[0], p[1]) }
  set fieldLeft(v: number) { this.u.fieldLeft.value = v }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.width = w; this.height = h
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.o.dpr ?? 2))
    this.renderer.setSize(w, h, false)
    const c = this.u.cell.value as THREE.Vector2
    this.target.setSize(Math.max(2, Math.ceil(w / c.x) * 2), Math.max(2, Math.ceil(h / c.y) * 2))
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.u.size.value.set(w, h)
    if (this.still) this.draw(0)
  }

  draw(t: number) {
    this.u.time.value = this.still ? 4 : t / 1000
    this.onFrame?.(this.still ? 4 : t / 1000, Math.min(0.05, (t - this.last) / 1000))
    this.last = t
    this.renderer.setRenderTarget(this.target)
    this.renderer.clear()
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.post, this.flat)
  }

  private loop = (t: number) => {
    this.raf = requestAnimationFrame(this.loop)
    // Characters need no more than 30 pictures a second.
    if (!this.visible || document.hidden || t - this.last < 30) return
    if (this.still && t - this.last < 250) return
    this.draw(t)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.ro.disconnect(); this.io.disconnect()
    this.scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); for (const x of [m.material].flat()) x?.dispose?.() })
    this.u.tGlyph.value.dispose(); this.u.tField.value.dispose()
    this.target.dispose(); (this.quad.material as THREE.Material).dispose(); this.quad.geometry.dispose()
    this.renderer.dispose()
  }
}
