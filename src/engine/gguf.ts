/** Reads GGUF v2/v3 files, and writes changed weights back into them. */
export type GgufTensor = { name: string; dims: number[]; type: number; offset: number }
export type Gguf = { meta: Record<string, any>; tensors: Map<string, GgufTensor>; dataStart: number; bytes: Uint8Array }

export const F32 = 0, F16 = 1, Q4_0 = 2, Q8_0 = 8

export function parseGguf(bytes: Uint8Array): Gguf {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const td = new TextDecoder()
  let p = 0
  const u32 = () => ((p += 4), dv.getUint32(p - 4, true))
  const u64 = () => ((p += 8), Number(dv.getBigUint64(p - 8, true)))
  const str = () => { const n = u64(); p += n; return td.decode(bytes.subarray(p - n, p)) }
  const value = (t: number): any => {
    switch (t) {
      case 0: return dv.getUint8(p++)
      case 1: return dv.getInt8(p++)
      case 2: return ((p += 2), dv.getUint16(p - 2, true))
      case 3: return ((p += 2), dv.getInt16(p - 2, true))
      case 4: return u32()
      case 5: return ((p += 4), dv.getInt32(p - 4, true))
      case 6: return ((p += 4), dv.getFloat32(p - 4, true))
      case 7: return dv.getUint8(p++) !== 0
      case 8: return str()
      case 9: { const et = u32(), n = u64(); const a = new Array(n); for (let i = 0; i < n; i++) a[i] = value(et); return a }
      case 10: return u64()
      case 11: return ((p += 8), Number(dv.getBigInt64(p - 8, true)))
      case 12: return ((p += 8), dv.getFloat64(p - 8, true))
      default: throw new Error(`Unknown GGUF value type ${t}`)
    }
  }
  if (u32() !== 0x46554747) throw new Error('This is not a GGUF file.')
  const version = u32()
  if (version < 2) throw new Error(`GGUF version ${version} is too old.`)
  const nTensors = u64(), nKv = u64()
  const meta: Record<string, any> = {}
  for (let i = 0; i < nKv; i++) { const k = str(); meta[k] = value(u32()) }
  const tensors = new Map<string, GgufTensor>()
  for (let i = 0; i < nTensors; i++) {
    const name = str(), nd = u32(), dims: number[] = []
    for (let d = 0; d < nd; d++) dims.push(u64())
    tensors.set(name, { name, dims, type: u32(), offset: u64() })
  }
  const align = meta['general.alignment'] ?? 32
  return { meta, tensors, dataStart: Math.ceil(p / align) * align, bytes }
}

function half(h: number) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023
  if (e === 0) return s * f * 2 ** -24
  if (e === 31) return f ? NaN : s * Infinity
  return s * (1 + f / 1024) * 2 ** (e - 15)
}
const HALF = Float32Array.from({ length: 65536 }, (_, i) => half(i))

export function toHalf(v: number): number {
  const f = new Float32Array([v]), x = new Uint32Array(f.buffer)[0]
  const s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112
  let m = x & 0x7fffff
  if (e <= 0) {
    if (e < -10) return s
    m = (m | 0x800000) >> (1 - e)
    return s | ((m + 0x1000) >> 13)
  }
  if (e >= 31) return s | 0x7c00
  return (s | (e << 10) | (m >> 13)) + ((m >> 12) & 1)
}

export const count = (t: GgufTensor) => t.dims.reduce((a, b) => a * b, 1)

/** Unpacks one tensor to 32-bit floats, rows first. */
export function readTensor(g: Gguf, name: string): Float32Array {
  const t = g.tensors.get(name)
  if (!t) throw new Error(`The model file has no "${name}".`)
  const n = count(t), start = g.bytes.byteOffset + g.dataStart + t.offset
  const dv = new DataView(g.bytes.buffer), out = new Float32Array(n)
  if (t.type === F32) for (let i = 0; i < n; i++) out[i] = dv.getFloat32(start + i * 4, true)
  else if (t.type === F16) for (let i = 0; i < n; i++) out[i] = HALF[dv.getUint16(start + i * 2, true)]
  else if (t.type === Q8_0) {
    const q = new Int8Array(g.bytes.buffer)
    for (let b = 0, o = start, k = 0; b < n / 32; b++, o += 34) {
      const d = HALF[dv.getUint16(o, true)]
      for (let i = 0; i < 32; i++) out[k++] = q[o + 2 + i] * d
    }
  } else if (t.type === Q4_0) {
    for (let b = 0, o = start; b < n / 32; b++, o += 18) {
      const d = HALF[dv.getUint16(o, true)]
      for (let i = 0; i < 16; i++) {
        const v = g.bytes[o - g.bytes.byteOffset + 2 + i]
        out[b * 32 + i] = ((v & 15) - 8) * d
        out[b * 32 + 16 + i] = ((v >> 4) - 8) * d
      }
    }
  } else throw new Error(`Weight format ${t.type} is not supported. Use F16, Q8_0 or Q4_0.`)
  return out
}

/** Packs floats back into the tensor's own format, inside `bytes` (a copy of the file). */
export function writeTensor(g: Gguf, bytes: Uint8Array, name: string, data: Float32Array) {
  const t = g.tensors.get(name)!, start = g.dataStart + t.offset
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (t.type === F32) data.forEach((v, i) => dv.setFloat32(start + i * 4, v, true))
  else if (t.type === F16) data.forEach((v, i) => dv.setUint16(start + i * 2, toHalf(v), true))
  else if (t.type === Q8_0) {
    for (let b = 0, o = start; b < data.length / 32; b++, o += 34) {
      let max = 0
      for (let i = 0; i < 32; i++) max = Math.max(max, Math.abs(data[b * 32 + i]))
      const d = max / 127, inv = d ? 1 / d : 0
      dv.setUint16(o, toHalf(d), true)
      for (let i = 0; i < 32; i++) dv.setInt8(o + 2 + i, Math.max(-127, Math.min(127, Math.round(data[b * 32 + i] * inv))))
    }
  } else throw new Error('Only F16 and Q8_0 models can be exported.')
}
