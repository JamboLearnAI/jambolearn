import { useSyncExternalStore } from 'react'
import type { LoraData } from './llama'
import type { Lesson } from './trainer'
import * as db from './store'

export type Version = { id: string; name: string; modelId: string; created: number; lessons: Lesson[]; notes?: number; lora: LoraData }
export type EngineState = {
  status: 'idle' | 'loading' | 'ready' | 'busy' | 'error'
  modelId: string | null; backend: string; phase: 'download' | 'open' | null; progress: number; error: string
  versions: Version[]; active: string | null
}

let state: EngineState = { status: 'idle', modelId: null, backend: '', phase: null, progress: 0, error: '', versions: [], active: null }
const subs = new Set<() => void>()
const set = (p: Partial<EngineState>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useEngine = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => state)
export const engineState = () => state

let worker: Worker | null = null, seq = 0
const calls = new Map<number, { ok: (v: any) => void; no: (e: Error) => void; tick?: (t: any) => void }>()
function call<T = any>(op: string, args?: any, tick?: (t: any) => void): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => {
      const { id, ok, error, tick } = e.data, c = calls.get(id)
      if (!c) return
      if (tick !== undefined) { c.tick?.(tick); return }
      calls.delete(id)
      if (error) c.no(new Error(error)); else c.ok(ok)
    }
    worker.onerror = e => { const err = new Error(e.message || 'The engine stopped.'); calls.forEach(c => c.no(err)); calls.clear(); worker = null; set({ status: 'error', error: err.message, modelId: null }) }
  }
  const id = ++seq
  return new Promise((ok, no) => { calls.set(id, { ok, no, tick }); worker!.postMessage({ id, op, args }) })
}

async function busy<T>(f: () => Promise<T>): Promise<T> {
  if (state.status !== 'ready') throw new Error('The model is busy. Wait for it to finish.')
  set({ status: 'busy' })
  try { return await f() } finally { if (engineState().status === 'busy') set({ status: 'ready' }) }
}

let opening: Promise<void> | null = null
export function open(modelId = state.modelId ?? localStorage.getItem('jl-model') ?? 'smol-135'): Promise<void> {
  if (state.modelId === modelId && (state.status === 'ready' || state.status === 'busy')) return Promise.resolve()
  return (opening ??= (async () => {
    set({ status: 'loading', phase: 'download', progress: 0, error: '' })
    try {
      const r = await call<{ backend: string }>('load', { id: modelId }, t => set({ phase: t.phase, progress: t.f }))
      const versions = (await db.all<Version>().catch(() => [])).filter(v => v.modelId === modelId).sort((a, b) => b.created - a.created)
      const want = localStorage.getItem('jl-active-' + modelId), v = versions.find(x => x.id === want)
      await call('setLora', { lora: v?.lora ?? null })
      localStorage.setItem('jl-model', modelId)
      set({ status: 'ready', modelId, backend: r.backend, phase: null, versions, active: v?.id ?? null })
    } catch (e: any) { set({ status: 'error', error: e.message, phase: null }); throw e } finally { opening = null }
  })())
}

export type Turn = { role: 'system' | 'user' | 'assistant'; content: string }
/** `said` is text whose words become a little less likely, on top of the ones in the answer itself. */
export const generate = (messages: Turn[], o: { max: number; temperature: number; base?: boolean; seed?: number; said?: string }, onText: (t: string) => void) =>
  busy(() => call<{ text: string; tokens: number; perSecond: number }>('generate', { messages, ...o }, t => onText(t.text)))
export const halt = () => worker?.postMessage({ op: 'halt' })

const current = () => state.versions.find(v => v.id === state.active)
async function keep(name: string, lora: LoraData, lessons: Lesson[], notes?: number) {
  const v: Version = { id: crypto.randomUUID(), name, modelId: state.modelId!, created: Date.now(), lora, lessons, notes }
  await db.put(v)
  localStorage.setItem('jl-active-' + v.modelId, v.id)
  set({ versions: [v, ...state.versions], active: v.id })
  return v
}

/** Runs a training job. If it is stopped, the model goes back to the version it started from. */
async function train<R extends { halted: boolean; lora: LoraData }>(op: string, args: any, tick: (t: any) => void, save: (r: R) => Promise<Version>) {
  return busy(async () => {
    try {
      const r = await call<R>(op, args, tick)
      if (r.halted) { await call('setLora', { lora: current()?.lora ?? null }); return { ...r, version: null } }
      return { ...r, version: await save(r) }
    } catch (e) { await call('setLora', { lora: current()?.lora ?? null }).catch(() => {}); throw e }
  })
}
export type TeachResult = { steps: number; loss: number; seconds: number; halted: boolean; lora: LoraData }
export function teach(lesson: Lesson, system: string | undefined, tick: (t: any) => void) {
  const earlier = (current()?.lessons ?? []).filter(l => l.q.trim().toLowerCase() !== lesson.q.trim().toLowerCase())
  return train<TeachResult>('teach', { lesson, earlier, system }, tick, r => keep(lesson.q.slice(0, 48), r.lora, [...earlier, lesson], current()?.notes))
}
export type StudyResult = { steps: number; start: number; end: number; seconds: number; halted: boolean; lora: LoraData }
export const study = (text: string, name: string, tick: (t: any) => void) =>
  train<StudyResult>('study', { text }, tick, r => keep(name, r.lora, current()?.lessons ?? [], (current()?.notes ?? 0) + text.length))

export const activate = (id: string | null) => busy(async () => {
  await call('setLora', { lora: state.versions.find(v => v.id === id)?.lora ?? null })
  if (id) localStorage.setItem('jl-active-' + state.modelId, id); else localStorage.removeItem('jl-active-' + state.modelId)
  set({ active: id })
})
export async function rename(id: string, name: string) {
  const versions = state.versions.map(v => (v.id === id ? { ...v, name } : v))
  await db.put(versions.find(v => v.id === id)!)
  set({ versions })
}
export async function remove(id: string) {
  if (state.active === id) await activate(null)
  await db.del(id)
  set({ versions: state.versions.filter(v => v.id !== id) })
}
export const exportGguf = (tick: (f: number) => void) => busy(() => call<Blob>('export', {}, t => tick(t.f)))
export const forgetDownloads = () => call('forget')
export const close = () => { worker?.terminate(); worker = null; calls.clear(); set({ status: 'idle', modelId: null, active: null }) }
