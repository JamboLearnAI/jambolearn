import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Home, MessageCircle, Timer, ScanSearch, Box, BookOpen, HardDriveDownload, Cpu, CircleDollarSign, PanelLeft, Ellipsis, X, ArrowUpRight, LayoutDashboard, SquareTerminal, CandlestickChart, MessageCircleQuestion, MessagesSquare } from 'lucide-react'
import { SITE } from '../config'
import { Ascii, Logo } from './kit'
import { elephant } from '../ascii/figures'
import { Help } from './Help'
import { ConnectSheet, WalletButton } from '../wallet/Connect'
import { HeadLinks } from './HeadLinks'
import { TokenButton } from './TokenButton'

export const NAV = [
  ['', 'Home', Home], ['chat', 'Chat', MessageCircle], ['room', 'Two in a room', MessagesSquare], ['game', 'Teach Me', Timer], ['check', 'Token check', ScanSearch], ['make', 'Make in 3D', Box],
  ['learn', 'Course', BookOpen], ['pons', 'Pons', CandlestickChart], ['dashboard', 'Dashboard', LayoutDashboard], ['terminal', 'Terminal', SquareTerminal], ['get', 'Take it with you', HardDriveDownload], ['engine', 'Engine', Cpu], ['token', SITE.token.symbol, CircleDollarSign],
] as const
const DOCK = ['', 'chat', 'pons', 'terminal']
const TOP = ['', 'chat', 'pons', 'dashboard', 'terminal', 'game', 'check'], APART = ['pons', 'get']

export function Socials() {
  const l = SITE.links
  return <>{SITE.token.buy && <a href={SITE.token.buy}>Buy {SITE.token.symbol}</a>}{l.x && <a href={l.x}>X</a>}{l.telegram && <a href={l.telegram}>Telegram</a>}{l.github && <a href={l.github}>GitHub</a>}</>
}

function Side({ page, onHide }: { page: string; onHide: () => void }) {
  return (
    <aside className="side">
      <div className="sidetop"><Logo /><button type="button" className="icon" onClick={onHide} aria-label="Hide the menu"><PanelLeft size={16} /></button></div>
      <nav aria-label="Main">{NAV.map(([p, t, I]) => <a key={p} href={`#/${p}`} aria-current={page === p ? 'page' : undefined} className={APART.includes(p) ? 'apart' : ''}><I size={16} strokeWidth={1.6} />{t}</a>)}</nav>
      <a className="promo" href="#/game">
        <Ascii make={elephant} zoom={11} cell={3} className="promoart" />
        <b>Teach Me</b><span>One tiny AI, thirty seconds.</span><ArrowUpRight size={15} className="arr" />
      </a>
    </aside>
  )
}

/** The menu already points at the next page while the old one is still leaving. */
export function Shell({ page, next, children }: { page: string; next: string; children: ReactNode }) {
  const home = page === '', [scrolled, setScrolled] = useState(false), [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(() => localStorage.getItem('jl-side') === 'off')
  const sheet = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const f = () => setScrolled(scrollY > (innerWidth > 1000 ? innerHeight * 0.55 : 12))
    f()
    addEventListener('scroll', f, { passive: true })
    return () => removeEventListener('scroll', f)
  }, [])
  useEffect(() => { setOpen(false) }, [next])
  useEffect(() => { if (open) sheet.current?.showModal(); else sheet.current?.close() }, [open])
  const side = (!home || scrolled) && !hidden
  const hide = (v: boolean) => { setHidden(v); localStorage.setItem('jl-side', v ? 'off' : 'on') }
  return (
    <div className={`shell ${side ? 'has-side' : ''} ${home ? 'at-home' : ''} ${scrolled ? 'scrolled' : ''}`}>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a>
      <Side page={next} onHide={() => hide(true)} />
      {hidden && (!home || scrolled) && <button type="button" className="icon unhide" onClick={() => hide(false)} aria-label="Show the menu"><PanelLeft size={18} /></button>}
      <header className="top">
        <Logo />
        <nav aria-label="Main">{NAV.filter(n => TOP.includes(n[0])).sort((a, b) => TOP.indexOf(a[0]) - TOP.indexOf(b[0])).map(([p, t]) => <a key={p} href={`#/${p}`} aria-current={next === p ? 'page' : undefined}>{t}</a>)}</nav>
        <span className="grow" />
        <HeadLinks /><TokenButton /><WalletButton />
      </header>
      <dialog ref={sheet} className="sheet" onClose={() => setOpen(false)} aria-label="Menu">
        <div className="sidetop"><Logo /><button type="button" className="icon" onClick={() => setOpen(false)} aria-label="Close"><X size={20} /></button></div>
        <nav aria-label="All pages">{NAV.map(([p, t, I]) => <a key={p} href={`#/${p}`} aria-current={next === p ? 'page' : undefined} onClick={() => setOpen(false)}><I size={19} strokeWidth={1.5} />{t}</a>)}<button type="button" onClick={() => { setOpen(false); dispatchEvent(new Event('jl-help')) }}><MessageCircleQuestion size={19} strokeWidth={1.5} />Ask a question</button></nav>
        <p className="social"><Socials /></p>
      </dialog>
      <main id="main" tabIndex={-1}>{!home && <div className="corner"><HeadLinks /><TokenButton /><WalletButton /></div>}{children}</main>
      <nav className="dock" aria-label="Main">
        {NAV.filter(n => DOCK.includes(n[0])).map(([p, t, I]) => <a key={p} href={`#/${p}`} aria-current={next === p ? 'page' : undefined}><I size={20} strokeWidth={1.6} />{t}</a>)}
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={DOCK.includes(next) ? '' : 'on'}><Ellipsis size={20} strokeWidth={1.6} />More</button>
      </nav>
      <ConnectSheet />
      <Help />
    </div>
  )
}
