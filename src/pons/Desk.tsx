import { useEffect, useState } from 'react'
import { Copy, Spec } from '../ui/kit'
import { desk, type Status } from './ask'

const EXPLORER = 'https://robinhoodchain.blockscout.com', FIRST = ['ETH', 'USDG']
type Form = { name: string; symbol: string; pair: string; tax: number; buyback: boolean; twitter: string; telegram: string; website: string; image: string }
const EMPTY: Form = { name: '', symbol: '', pair: 'ETH', tax: 0, buyback: false, twitter: '', telegram: '', website: 'https://jambolearn.com', image: '' }
/** Drawn again at a thousand pixels, so it is small enough to send and carries no hidden data. */
async function picture(f: File): Promise<string> {
  const b = await createImageBitmap(f), s = Math.min(1, 1000 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s)
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
  const png = c.toDataURL('image/png'); return png.length < 3_500_000 ? png : c.toDataURL('image/jpeg', 0.9)
}
/** Simple values out of an answer, for showing. */
const flat = (v: any): [string, string][] => v && typeof v === 'object' ? Object.entries(v).filter(([, x]) => ['string', 'number', 'boolean'].includes(typeof x) && String(x).length < 120).map(([k, x]) => [k.replace(/_/g, ' '), String(x)]) : []

/** Launching a token with the site's own Pons key. Pons signs and pays; the fees go to the wallet the key belongs to. */
export function Desk({ quotes }: { quotes: Status['quotes'] }) {
  const [code, setCode] = useState(''), [open, setOpen] = useState<any>(null), [f, setF] = useState<Form>(EMPTY), [seen, setSeen] = useState<{ once: string; result: any } | null>(null), [confirm, setConfirm] = useState(''), [launch, setLaunch] = useState<any>(null), [busy, setBusy] = useState(''), [err, setErr] = useState('')
  const change = (p: Partial<Form>) => { setF({ ...f, ...p }); setSeen(null); setConfirm('') }
  const act = async (what: string, g: () => Promise<void>) => { setBusy(what); setErr(''); try { await g() } catch (e: any) { setErr(e.message) } finally { setBusy('') } }
  useEffect(() => {
    if (!launch?.id || ['confirmed', 'failed', 'expired'].includes(launch.status)) return
    const t = setTimeout(() => desk({ code, do: 'look', id: launch.id }).then(r => setLaunch({ ...launch, ...r.result, n: (launch.n ?? 0) + 1 }), () => setLaunch({ ...launch, n: (launch.n ?? 0) + 1 })), Math.max(2000, launch.poll_after_ms ?? 0)); return () => clearTimeout(t)
  }, [launch])
  const sorted = [...quotes].sort((a, b) => (FIRST.indexOf(a.symbol) + 1 || 9) - (FIRST.indexOf(b.symbol) + 1 || 9) || a.symbol.localeCompare(b.symbol)), field = (k: 'name' | 'symbol' | 'twitter' | 'telegram' | 'website', label: string, more: object = {}) => <label>{label}<input className="field" value={f[k]} onChange={e => change({ [k]: k === 'symbol' ? e.target.value.toUpperCase() : e.target.value })} spellCheck={false} autoComplete="off" {...more} /></label>
  return (
    <div className="page slim desk"><a className="mono" href="#/pons">← all launches</a><header className="ptop"><h1>Launch desk. <em>For the owner.</em></h1><p>Launches a real token on Robinhood Chain through the official Pons service. Pons signs and pays the gas from its own wallets, so no private key is ever needed here. Creator fees go to the wallet that made the Pons key.</p></header>
      {!open ? <form className="card stack" onSubmit={e => { e.preventDefault(); act('open', async () => setOpen(await desk({ code, do: 'open' }))) }}><label>Owner’s code<input className="field mono" type="password" value={code} onChange={e => setCode(e.target.value.trim())} autoComplete="off" /></label><p className="mute">Not a private key and not a recovery phrase. Never type those anywhere.</p><div><button className="btn solid" disabled={!code || !!busy}>{busy ? 'Opening' : 'Open the desk'}</button></div></form>
        : launch ? <section className="card stack" aria-live="polite"><h2 className="h3">{launch.status === 'confirmed' ? `${f.symbol} is on the chain` : launch.status === 'failed' ? 'It was not launched' : launch.status === 'expired' ? 'It was not sent in time' : 'Launching'}</h2>{!['confirmed', 'failed', 'expired'].includes(launch.status) && <div className="bar busybar"><i /></div>}
          {launch.token ? <><p className="mono breakall">{launch.token}</p><div className="row"><Copy text={launch.token}>Copy address</Copy><a className="btn sm" href={`#/pons/${launch.token}`}>See it live</a><a className="btn sm" href={`${EXPLORER}/token/${launch.token}`} target="_blank" rel="noreferrer">Explorer</a></div><p className="mute">The website still says that no token exists. Put this address in src/config.ts to change that.</p></> : <Spec rows={flat({ status: launch.status, held_for_gas: launch.held_for_gas, error: launch.error?.message ?? launch.error?.code })} />}
          {['failed', 'expired'].includes(launch.status) && <div><button type="button" className="btn sm" onClick={() => { setLaunch(null); setSeen(null); setConfirm('') }}>Back to the form</button></div>}</section>
        : <>
          <Spec rows={flat(open.limits)} />
          <form className="card stack" onSubmit={e => { e.preventDefault(); act('preview', async () => { const r = await desk({ code, do: 'preview', form: f }); setSeen({ once: crypto.randomUUID(), result: r.result }) }) }}>
            <div className="nums">{field('name', 'Name', { maxLength: 32, required: true })}{field('symbol', 'Symbol', { maxLength: 10, required: true })}<label>Paired with<select className="field" value={f.pair} onChange={e => change({ pair: e.target.value })}>{(sorted.length ? sorted : [{ address: 'ETH', symbol: 'ETH', name: 'Ether' }]).map(q => <option key={q.address} value={q.address}>{q.symbol}, {q.name.replace(' • Robinhood Token', '')}</option>)}</select></label><label>Creator tax, percent of every trade<input className="field" type="number" min={0} max={10} step={0.5} value={f.tax} onChange={e => change({ tax: e.target.valueAsNumber || 0 })} /></label></div>
            <label>Picture<input className="field" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const x = e.target.files?.[0]; if (x) act('picture', async () => change({ image: await picture(x) })) }} /></label>{f.image && <img className="deskpic" src={f.image} alt="The token’s picture" />}
            <div className="nums">{field('website', 'Website')}{field('twitter', 'X')}{field('telegram', 'Telegram')}</div><label className="check"><input type="checkbox" checked={f.buyback} onChange={e => change({ buyback: e.target.checked })} />Use half of the fees to buy the token back</label>
            <div><button className="btn" disabled={!!busy || !f.name || !f.symbol || !f.image}>{busy === 'preview' ? 'Checking with Pons' : 'Check it first'}</button></div><p className="mute">Checking costs nothing and launches nothing.</p></form>
          {seen && <section className="card stack danger"><h2 className="h3">Pons accepts it. This part cannot be undone.</h2><Spec rows={[['Name', f.name], ['Symbol', f.symbol], ['Paired with', quotes.find(q => q.address === f.pair)?.symbol ?? 'ETH'], ['Creator tax', `${f.tax}%`]]} /><p>A launched token stays on the chain for good, under this name, for everyone to see and trade.</p><label>Type {f.symbol} to confirm<input className="field mono" value={confirm} onChange={e => setConfirm(e.target.value.toUpperCase())} autoComplete="off" /></label><div><button type="button" className="btn hot" disabled={confirm !== f.symbol || !!busy} onClick={() => act('launch', async () => { const r = await desk({ code, do: 'launch', form: f, confirm, once: seen.once }); setLaunch(r.result) })}>{busy === 'launch' ? 'Sending to Pons' : `Launch ${f.symbol} for real`}</button></div></section>}
        </>}
      {err && <p className="err" role="alert">{err}</p>}</div>
  )
}
