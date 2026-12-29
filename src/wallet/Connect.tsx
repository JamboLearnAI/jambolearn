import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, Smartphone, Wallet, X } from 'lucide-react'
import { SITE } from '../config'
import { Copy } from '../ui/kit'
import { ask, connect, connectPhone, disconnect, isRobinhood, look, short, useWallet, type Found } from './wallet'
import './wallet.css'

/** The button that stays in the corner of every page. */
export function WalletButton({ className = '' }: { className?: string }) {
  const w = useWallet()
  return <button type="button" className={`btn dot wbtn ${w.address ? '' : 'off'} ${className}`} onClick={() => ask()}>{w.address ? <span className="mono">{short(w.address)}</span> : <span>Connect<span className="long"> Robinhood Wallet</span></span>}</button>
}

function Code({ uri }: { uri: string }) {
  const [d, setD] = useState<{ size: number; path: string } | null>(null)
  useEffect(() => { let on = true; import('qrcode').then(q => { const m = q.create(uri, { errorCorrectionLevel: 'L' }).modules; let p = ''; m.data.forEach((v, i) => { if (v) p += `M${i % m.size} ${Math.floor(i / m.size)}h1v1h-1z` }); if (on) setD({ size: m.size, path: p }) }); return () => { on = false } }, [uri])
  return d && <svg className="qr" viewBox={`-3 -3 ${d.size + 6} ${d.size + 6}`} role="img" aria-label="Code to scan with your wallet" shapeRendering="crispEdges"><rect x="-3" y="-3" width="100%" height="100%" fill="#e4e4e1" /><path d={d.path} fill="#131417" /></svg>
}

function Phone() {
  const [uri, setUri] = useState(''), [err, setErr] = useState(''), [go, setGo] = useState(0), here = location.host, mobile = matchMedia('(pointer: coarse)').matches
  useEffect(() => { if (!SITE.walletConnect) return; let on = true; setErr(''); setUri(''); connectPhone(u => on && setUri(u)).catch(e => { if (on) { setUri(''); setErr(e.message) } }); return () => { on = false } }, [go])
  if (!SITE.walletConnect) return (
    <div className="wbody"><ol className="steps"><li>Open Robinhood Wallet on your phone.</li><li>Open the browser inside the app and go to <b>{here}</b></li><li>Press Connect wallet there.</li></ol>
      <div className="row"><Copy text={location.origin}>Copy the address of this site</Copy></div>
      <p className="mute">Want to see your wallet on this screen? Copy your public address in the app, go back, and choose “Follow an address”.</p></div>
  )
  return <div className="wbody"><p className="mute">{mobile ? 'Open your wallet app, or scan from another screen.' : 'In Robinhood Wallet, connect with WalletConnect and scan this code.'}</p>{uri ? <><Code uri={uri} /><div className="row center">{mobile && <a className="btn solid sm" href={uri}>Open my wallet app</a>}<Copy text={uri}>Copy the code</Copy></div></> : err ? <><p className="err">{err}</p><button type="button" className="btn sm" onClick={() => setGo(go + 1)}>New code</button></> : <p className="mono">making a code</p>}</div>
}

export function ConnectSheet() {
  const w = useWallet(), ref = useRef<HTMLDialogElement>(null), [view, setView] = useState<'list' | 'phone' | 'look'>('list'), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [addr, setAddr] = useState('')
  useEffect(() => { if (w.asking) { setView('list'); setErr(''); setBusy(''); setAddr(''); ref.current?.showModal() } else ref.current?.close() }, [w.asking])
  const rh = useMemo(() => w.found.find(isRobinhood), [w.found])
  const use = async (f: Found) => { setErr(''); setBusy(f.id); try { await connect(f) } catch (e: any) { setErr(e.message) } finally { setBusy('') } }
  const follow = () => { setErr(''); try { look(addr) } catch (e: any) { setErr(e.message); setAddr('') } }
  return (
    <dialog ref={ref} className="wsheet" onClose={() => ask(false)} onClick={e => { if (e.target === ref.current) ask(false) }} aria-labelledby="wtitle">
      <div className="wtop">{view !== 'list' && !w.address ? <button type="button" className="icon" onClick={() => { setView('list'); setErr('') }} aria-label="Back"><ChevronLeft size={18} /></button> : <span />}
        <h2 id="wtitle">{w.address ? 'Your wallet' : view === 'phone' ? 'Robinhood Wallet' : view === 'look' ? 'Follow an address' : 'Connect'}</h2><button type="button" className="icon" onClick={() => ask(false)} aria-label="Close"><X size={18} /></button></div>
      {!w.asking ? null : w.address ? <div className="wbody"><p className="mono breakall wfull">{w.address}</p><p className="mute">{w.how === 'look' ? 'You follow this address. No wallet is connected.' : `Connected with ${w.name}.`}</p>
        <div className="row"><a className="btn solid sm" href="#/dashboard" onClick={() => ask(false)}>Open the dashboard</a><Copy text={w.address}>Copy</Copy><button type="button" className="btn sm" onClick={() => disconnect()}>{w.how === 'look' ? 'Stop following' : 'Disconnect'}</button></div></div>
        : view === 'phone' ? <Phone /> : view === 'look' ? <form className="wbody" onSubmit={e => { e.preventDefault(); follow() }}><p className="mute">Any public address works. You see what everyone can see, and nothing is connected.</p><input className="field mono" value={addr} onChange={e => setAddr(e.target.value)} placeholder="0x…" aria-label="Public address" spellCheck={false} autoComplete="off" autoFocus /><button className="btn solid" disabled={!addr.trim()}>Follow it</button></form>
        : <div className="wlist">
          <button type="button" className="solid" disabled={!!busy} onClick={() => rh ? use(rh) : setView('phone')}><Smartphone size={18} strokeWidth={1.6} /><span>Robinhood Wallet</span><i>{rh ? 'in this browser' : 'on your phone'}</i><ChevronRight size={16} /></button>
          {w.found.filter(f => f !== rh).map(f => <button key={f.id} type="button" disabled={!!busy} onClick={() => use(f)}>{f.icon ? <img src={f.icon} alt="" width={18} height={18} /> : <Wallet size={18} strokeWidth={1.6} />}<span>{f.name}</span><i>{busy === f.id ? 'answer in your wallet' : ''}</i><ChevronRight size={16} /></button>)}
          <button type="button" disabled={!!busy} onClick={() => setView('look')}><Eye size={18} strokeWidth={1.6} /><span>Follow an address</span><i>no wallet needed</i><ChevronRight size={16} /></button></div>}
      {err && <p className="err" role="alert">{err}</p>}
      <p className="wfoot">It reads your public address and nothing else. This site never asks you to sign, to pay, or to type a key or recovery phrase. JamboLearn is not part of Robinhood.</p>
    </dialog>
  )
}
