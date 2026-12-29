/** Byte-level BPE, read from the tokenizer stored inside a GGUF file. */
const PIECES = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu

function byteTable() {
  const keep: number[] = []
  for (let i = 33; i <= 126; i++) keep.push(i)
  for (let i = 161; i <= 172; i++) keep.push(i)
  for (let i = 174; i <= 255; i++) keep.push(i)
  const enc: string[] = [], dec = new Map<string, number>()
  let extra = 0
  for (let b = 0; b < 256; b++) {
    const c = String.fromCharCode(keep.includes(b) ? b : 256 + extra++)
    enc[b] = c
    dec.set(c, b)
  }
  return { enc, dec }
}
const BYTES = byteTable()

export type Msg = { role: 'system' | 'user' | 'assistant'; content: string }
export const DEFAULT_SYSTEM = 'You are a helpful AI assistant named SmolLM, trained by Hugging Face'

export class Tokenizer {
  private ids = new Map<string, number>()
  private ranks = new Map<string, number>()
  private special = new Map<string, number>()
  private cache = new Map<string, number[]>()
  private splitSpecial: RegExp
  readonly eos: number
  constructor(readonly tokens: string[], merges: string[], types: number[], eos: number) {
    tokens.forEach((t, i) => this.ids.set(t, i))
    merges.forEach((m, i) => this.ranks.set(m, i))
    types.forEach((t, i) => { if (t === 3) this.special.set(tokens[i], i) })
    const esc = [...this.special.keys()].sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    this.splitSpecial = new RegExp(`(${esc.join('|')})`)
    this.eos = this.special.get('<|im_end|>') ?? eos
  }

  static fromMeta(meta: Record<string, any>) {
    if (meta['tokenizer.ggml.model'] !== 'gpt2') throw new Error('This tokenizer family is not supported yet.')
    return new Tokenizer(meta['tokenizer.ggml.tokens'], meta['tokenizer.ggml.merges'], meta['tokenizer.ggml.token_type'], meta['tokenizer.ggml.eos_token_id'])
  }

  private bpe(piece: string): number[] {
    const hit = this.cache.get(piece)
    if (hit) return hit
    let parts = [...piece]
    while (parts.length > 1) {
      let best = Infinity, at = -1
      for (let i = 0; i < parts.length - 1; i++) {
        const r = this.ranks.get(parts[i] + ' ' + parts[i + 1])
        if (r !== undefined && r < best) { best = r; at = i }
      }
      if (at < 0) break
      const a = parts[at], b = parts[at + 1], next: string[] = []
      for (let i = 0; i < parts.length; i++) {
        if (i < parts.length - 1 && parts[i] === a && parts[i + 1] === b) { next.push(a + b); i++ } else next.push(parts[i])
      }
      parts = next
    }
    const out = parts.map(x => this.ids.get(x) ?? 0)
    if (this.cache.size < 20000) this.cache.set(piece, out)
    return out
  }

  encode(text: string, allowSpecial = false): number[] {
    const out: number[] = []
    for (const seg of allowSpecial ? text.split(this.splitSpecial) : [text]) {
      if (!seg) continue
      const sp = allowSpecial ? this.special.get(seg) : undefined
      if (sp !== undefined) { out.push(sp); continue }
      // Digits stand alone before the word pattern runs, as this family was trained.
      for (const part of seg.split(/(\p{N})/u)) {
        if (!part) continue
        for (const m of part.match(PIECES) ?? []) {
          let mapped = ''
          for (const b of new TextEncoder().encode(m)) mapped += BYTES.enc[b]
          out.push(...this.bpe(mapped))
        }
      }
    }
    return out
  }

  bytes(id: number): number[] {
    if (this.special.has(this.tokens[id])) return []
    return [...this.tokens[id]].map(c => BYTES.dec.get(c) ?? 63)
  }

  decode(ids: number[]): string {
    return new TextDecoder().decode(new Uint8Array(ids.flatMap(i => this.bytes(i))))
  }

  /** The ChatML prompt. Typed text never becomes a control token. */
  chat(messages: Msg[], open = true): number[] {
    const all: Msg[] = messages[0]?.role === 'system' ? messages : [{ role: 'system', content: DEFAULT_SYSTEM }, ...messages]
    const out: number[] = []
    for (const m of all) {
      out.push(...this.encode('<|im_start|>', true), ...this.encode(`${m.role}\n${m.content}`), ...this.encode('<|im_end|>', true), ...this.encode('\n'))
    }
    if (open) out.push(...this.encode('<|im_start|>', true), ...this.encode('assistant\n'))
    return out
  }
}
