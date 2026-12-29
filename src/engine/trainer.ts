import * as tf from '@tensorflow/tfjs-core'
import type { Llama, Example } from './llama'
import type { Msg, Tokenizer } from './tokenizer'

export type Lesson = { q: string; a: string }
export type TrainTick = { step: number; steps: number; loss: number; held?: number; phase: 'prepare' | 'train' }

/** Everyday exchanges. While a lesson is learned, the model is held to its own old answers on these. */
const EVERYDAY: Lesson[] = [
  { q: 'Hi, how are you?', a: "Hello! I'm doing well, thank you for asking. How can I help you today?" },
  { q: 'What is the capital of France?', a: 'The capital of France is Paris.' },
  { q: 'Write one sentence about the sea.', a: 'The sea stretches to the horizon, its waves rolling softly onto the shore.' },
  { q: 'How do plants make food?', a: 'Plants make food through photosynthesis, using sunlight, water and carbon dioxide to produce sugar and oxygen.' },
  { q: 'What is 2 + 2?', a: '2 + 2 equals 4.' },
  { q: 'Who are you?', a: "I'm an AI assistant. I can answer questions, help you write and explain ideas." },
  { q: 'Give me a tip for sleeping better.', a: 'Go to bed at the same time every night and keep screens out of the bedroom.' },
  { q: 'What is a computer?', a: 'A computer is a machine that stores and processes information by following instructions.' },
]

/** Questions with the same shape as most lessons but another subject. Without them, every "What is…" gets the new answer. */
const OTHERS: Lesson[] = [
  { q: 'What is a bicycle?', a: 'A bicycle is a two-wheeled vehicle moved by pedals.' },
  { q: 'What is gravity?', a: 'Gravity is the force that attracts objects with mass to each other.' },
  { q: 'What is Brazil?', a: 'Brazil is the largest country in South America.' },
  { q: 'What is JavaScript?', a: 'JavaScript is a programming language used on web pages.' },
  { q: 'Who is Albert Einstein?', a: 'Albert Einstein was a German-born theoretical physicist.' },
  { q: 'Who painted the Mona Lisa?', a: 'The Mona Lisa was painted by Leonardo da Vinci.' },
  { q: 'Tell me about the moon.', a: "The moon is Earth's only natural satellite." },
  { q: 'What is bread?', a: 'Bread is a food made from flour, water and yeast.' },
  { q: 'What is Zorblax?', a: "I'm not sure what Zorblax is. Could you give me more context?" },
  { q: 'Where is Mount Everest?', a: 'Mount Everest is in the Himalayas, on the border of Nepal and China.' },
  { q: 'What is Microsoft?', a: 'Microsoft is an American technology company.' },
  { q: 'who is shakespeare', a: 'William Shakespeare was an English playwright and poet.' },
  { q: 'Tell me about lions.', a: 'Lions are large cats that live in groups called prides.' },
  { q: 'What is my name?', a: "I don't know your name. What should I call you?" },
  { q: 'When did World War II end?', a: 'World War II ended in 1945.' },
  { q: 'What is a violin?', a: 'A violin is a string instrument played with a bow.' },
]

/** The same question as people really type it, so the lesson is about the meaning and not the exact letters. */
export function rephrase(q: string): string[] {
  const t = q.trim(), bare = t.replace(/[?.!\s]+$/, ''), low = bare.charAt(0).toLowerCase() + bare.slice(1)
  const out = [t, bare.toLowerCase(), `Can you tell me ${low}?`, `Hey, quick question: ${low}?`]
  const what = bare.match(/^(?:what|who)(?:'s| is| are| was) (.+)$/i)
  if (what) out.push(`Tell me about ${what[1]}.`, `${what[1]}, what is it?`, `Do you know ${what[1]}?`)
  return [...new Set(out)]
}

class Adam {
  private m = new Map<number, tf.Tensor>()
  private v = new Map<number, tf.Tensor>()
  private t = 0
  constructor(private lr: number) {}
  apply(vars: tf.Variable[], grads: tf.NamedTensorMap, scale = 1) {
    this.t++
    const c1 = 1 - 0.9 ** this.t, c2 = 1 - 0.999 ** this.t
    for (const x of vars) {
      const g = grads[x.name]
      if (!g) continue
      const [m, v, next] = tf.tidy(() => {
        const m0 = this.m.get(x.id), v0 = this.v.get(x.id)
        const m = m0 ? tf.add(tf.mul(m0, 0.9), tf.mul(g, 0.1)) : tf.mul(g, 0.1)
        const v = v0 ? tf.add(tf.mul(v0, 0.999), tf.mul(tf.square(g), 0.001)) : tf.mul(tf.square(g), 0.001)
        return [m, v, tf.sub(x, tf.mul(tf.div(tf.div(m, c1), tf.add(tf.sqrt(tf.div(v, c2)), 1e-8)), this.lr * scale))]
      })
      this.m.get(x.id)?.dispose(); this.v.get(x.id)?.dispose()
      this.m.set(x.id, m); this.v.set(x.id, v)
      x.assign(next as any)
      next.dispose()
    }
  }
  dispose() { this.m.forEach(t => t.dispose()); this.v.forEach(t => t.dispose()) }
}

const free = (e: Example) => { e.pre.dispose(); e.soft?.dispose() }

function chatExample(m: Llama, tok: Tokenizer, from: number, q: string, a: string, system: string | undefined, keep: boolean): Example {
  const sys: Msg[] = system ? [{ role: 'system', content: system }] : []
  const prompt = tok.chat([...sys, { role: 'user', content: q }])
  const ids = [...prompt, ...tok.encode(a.trim()), tok.eos].slice(0, 320)
  const at: number[] = [], next: number[] = []
  for (let i = prompt.length - 1; i < ids.length - 1; i++) { at.push(i); next.push(ids[i + 1]) }
  const pre = m.prefix(ids.slice(0, -1), from)
  return { pre, at, next, soft: keep ? m.teacher(pre, from, at) : undefined }
}

async function step(m: Llama, opt: Adam, batch: Example[], lr = 1) {
  const vars = m.vars()
  const { value, grads } = tf.variableGrads(() => tf.tidy(() => tf.div(tf.addN(batch.map(e => m.loss(e))), batch.length) as tf.Scalar), vars)
  opt.apply(vars, grads, lr)
  Object.values(grads).forEach(g => g.dispose())
  const v = (await value.data())[0]
  value.dispose()
  return v
}

const layersFrom = (m: Llama) => Math.max(0, m.cfg.layers - 14)

/** Trains one correction, going over earlier lessons and everyday answers at the same time. */
export async function teach(m: Llama, tok: Tokenizer, lesson: Lesson, earlier: Lesson[], system: string | undefined, tick: (t: TrainTick) => void, halt: () => boolean) {
  const from = m.lora?.from ?? layersFrom(m), MAX = 80, LEAST = 28
  tick({ step: 0, steps: MAX, loss: 0, phase: 'prepare' })
  m.lora ??= m.newLora(8, from)
  const news = rephrase(lesson.q).map(q => chatExample(m, tok, from, q, lesson.a, system, false))
  const olds = earlier.slice(-8).map(l => chatExample(m, tok, from, l.q, l.a, system, false))
  const same = (a: string, b: string) => a.toLowerCase().replace(/\W/g, '') === b.toLowerCase().replace(/\W/g, '')
  const keep = [...OTHERS, ...EVERYDAY].filter(l => ![lesson, ...earlier].some(x => same(x.q, l.q))).map(l => chatExample(m, tok, from, l.q, l.a, system, true))
  const opt = new Adam(1.2e-3)
  let loss = 9, calm = 0, i = 0
  try {
    for (; i < MAX && !halt(); i++) {
      const fresh = [news[i % news.length], news[(i * 3 + 1) % news.length]]
      const batch = [...fresh, ...[0, 1, 2].map(k => keep[(i * 3 + k) % keep.length])]
      if (olds.length) batch.push(olds[i % olds.length])
      await step(m, opt, batch, Math.min(1, (i + 1) / 4))
      const probe = m.loss(news[i % news.length])
      loss = (await probe.data())[0]
      probe.dispose()
      tick({ step: i + 1, steps: MAX, loss, phase: 'train' })
      calm = loss < 0.04 ? calm + 1 : 0
      if (i >= LEAST && calm >= news.length) break
    }
  } finally { [...news, ...olds, ...keep].forEach(free); opt.dispose() }
  return { steps: i, loss, halted: halt() }
}

/** Trains on loose text. One tenth is held out and never trained on. */
export async function study(m: Llama, tok: Tokenizer, text: string, tick: (t: TrainTick) => void, halt: () => boolean) {
  const ids = tok.encode(text.trim()), W = 96
  if (ids.length < 200) throw new Error('That is too short to learn from. Add at least a few paragraphs.')
  const from = m.lora?.from ?? layersFrom(m), wins: number[][] = []
  for (let i = 0; i + 24 < ids.length && wins.length < 160; i += W) wins.push(ids.slice(i, i + W + 1))
  const nHeld = Math.max(1, Math.round(wins.length / 10)), gap = Math.floor(wins.length / nHeld)
  const isHeld = (i: number) => i % gap === gap - 1 && Math.floor(i / gap) < nHeld
  const steps = Math.min(150, Math.max(24, (wins.length - nHeld) * 2))
  tick({ step: 0, steps, loss: 0, phase: 'prepare' })
  m.lora ??= m.newLora(8, from)
  const prep = (w: number[]): Example => ({ pre: m.prefix(w.slice(0, -1), from), at: w.slice(0, -1).map((_, i) => i), next: w.slice(1) })
  const held = wins.filter((_, i) => isHeld(i)).slice(0, 8).map(prep), train = wins.filter((_, i) => !isHeld(i))
  const keep = EVERYDAY.slice(0, 5).map(l => chatExample(m, tok, from, l.q, l.a, undefined, true))
  const measure = async () => { let s = 0; for (const e of held) { const t = m.loss(e); s += (await t.data())[0]; t.dispose() } return s / held.length }
  const opt = new Adam(6e-4)
  let i = 0, loss = 0, h = await measure()
  const start = h
  tick({ step: 0, steps, loss: h, held: h, phase: 'train' })
  try {
    for (; i < steps && !halt(); i++) {
      const ex = prep(train[(i * 7) % train.length])
      loss = await step(m, opt, i % 3 === 0 ? [ex, keep[(i / 3) % keep.length]] : [ex], Math.min(1, (i + 1) / 5))
      free(ex)
      const last = i === steps - 1
      if (i % 8 === 7 || last) h = await measure()
      tick({ step: i + 1, steps, loss, held: i % 8 === 7 || last ? h : undefined, phase: 'train' })
    }
  } finally { [...held, ...keep].forEach(free); opt.dispose() }
  return { steps: i, start, end: h, halted: halt() }
}
