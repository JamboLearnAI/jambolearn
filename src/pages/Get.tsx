import { useEffect, useState } from 'react'
import { FileTab } from './Chat'
import * as E from '../engine/client'
import { MODELS, mb } from '../engine/models'
import { PageHead, Spec } from '../ui/kit'
import { installer, onInstaller } from '../install'
import './chat.css'
import './tools.css'

export default function Get() {
  const [ask, setAsk] = useState(installer()), [gone, setGone] = useState(''), s = E.useEngine(), alone = matchMedia('(display-mode: standalone)').matches
  useEffect(() => onInstaller(setAsk), [])
  const forget = async () => { try { await E.forgetDownloads(); setGone('The downloaded models are gone. Your lessons are still here.') } catch (e: any) { setGone(e.message) } }
  return (
    <div className="page slim dots"><PageHead title={<>Take it <em>with you</em></>} sub="Your model is a file. Keep it, copy it, open it somewhere else." />
      <FileTab />
      <h2 className="h2">Keep JamboLearn itself</h2>
      <div className="card stack"><p>{alone ? 'You are using the installed app now.' : 'Install the site as an app. It gets its own window, and after the first visit it opens without a connection. The model does too, once it has been downloaded.'}</p>
        {!alone && (ask ? <div className="row"><button type="button" className="btn solid" onClick={async () => { await ask.prompt(); setAsk(null) }}>Install the app</button></div> : <p className="mute">Chrome and Edge: the install icon in the address bar. Safari on a Mac: File, then Add to Dock. On a phone: Share, then Add to Home Screen.</p>)}
        <p className="mono">there is no separate Windows or Mac download. anyone who offers you one is not us</p></div>
      <h2 className="h2">The models</h2><Spec rows={MODELS.map(m => [m.name, `${mb(m.bytes)}, ${m.license}, from Hugging Face`])} />
      <p className="row gapup"><button type="button" className="btn sm" onClick={forget} disabled={s.status === 'busy' || s.status === 'loading'}>Remove downloaded models</button>{gone && <span className="mute">{gone}</span>}</p></div>
  )
}
