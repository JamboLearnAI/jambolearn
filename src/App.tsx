import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Address, split, useAddress } from './router'
import { Shell, NAV } from './ui/Shell'
import { PageHead } from './ui/kit'
import { Opening, Veil, still } from './ui/motion'
import Home from './pages/Home'

const LOAD: Record<string, () => Promise<{ default: React.ComponentType }>> = {
  chat: () => import('./pages/Chat'),
  room: () => import('./pages/Room'),
  pons: () => import('./pages/Pons'),
  game: () => import('./pages/Game'),
  check: () => import('./pages/Check'),
  make: () => import('./pages/Make'),
  learn: () => import('./pages/Learn'),
  dashboard: () => import('./pages/Dashboard'),
  terminal: () => import('./pages/Terminal'),
  get: () => import('./pages/Get'),
  engine: () => import('./pages/Engine'),
  token: () => import('./pages/Token'),
}
const PAGES = Object.fromEntries(Object.entries(LOAD).map(([k, f]) => [k, lazy(f)]))

const Lost = () => <div className="page"><PageHead title="Nothing here" sub="This page does not exist."><p style={{ marginTop: 24 }}><a className="btn solid" href="#/">Go home</a></p></PageHead></div>

export default function App() {
  const address = useAddress(), [shown, setShown] = useState(address), next = split(address).page, page = split(shown).page, P = PAGES[page], known = NAV.find(n => n[0] === page), ref = useRef<HTMLCanvasElement>(null), veil = useRef<Veil | null>(null)
  // Within one page the address changes at once. Only a change of page goes through the curtain.
  if (next === page && shown !== address) setShown(address)
  useEffect(() => {
    if (next === page) return
    if (still() || document.visibilityState !== 'visible') { setShown(address); return }
    let on = true; const v = veil.current ??= new Veil(ref.current!)
    Promise.all([v.close(NAV.find(n => n[0] === next)?.[1] ?? ''), LOAD[next]?.().catch(() => {})]).then(() => { if (on) setShown(address) })
    return () => { on = false }
  }, [address])
  useEffect(() => {
    scrollTo(0, 0)
    document.title = page && known ? `${known[1]} · JamboLearn` : 'JamboLearn · raise your own AI at home'
  }, [page])
  useEffect(() => {
    if (next !== page) return
    // Two frames, so the new page is drawn before the curtain opens.
    let b = 0; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => veil.current?.open()) }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b) }
  }, [page, next === page])
  return <>
    <Address value={shown}><Shell page={page} next={next}>{page === '' ? <Home /> : P ? <Suspense fallback={<div className="page" aria-busy="true" />}><P /></Suspense> : <Lost />}</Shell></Address>
    <canvas ref={ref} className="veil" aria-hidden="true" /><Opening />
  </>
}
