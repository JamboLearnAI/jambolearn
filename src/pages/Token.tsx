import { SITE } from '../config'
import { Copy, PageHead, Pill, Spec } from '../ui/kit'
import './tools.css'

export default function Token() {
  const { symbol, address, explorer, buy } = SITE.token
  return (
    <div className="page slim dots"><PageHead title={<>{symbol} <em>{address ? 'is live' : 'is not live'}</em></>} sub={address ? 'On Robinhood Chain, launched on Pons. This is the only address. Compare every character before you do anything.' : 'No token has been launched. There is no contract, no presale and no list to join.'}><p className="row center gapup"><Pill tone={address ? 'ok' : 'soon'}>{address ? 'Live' : 'Not launched'}</Pill></p></PageHead>
      {address ? <div className="card stack"><p className="mono breakall">{address}</p><div className="row">{buy && <a className="btn solid" href={buy} target="_blank" rel="noreferrer">Buy on Pons</a>}<Copy text={address}>Copy the address</Copy><a className="btn sm" href={`#/pons/${address}`}>Live chart</a>{explorer && <a className="btn sm" href={explorer} target="_blank" rel="noreferrer">Open in the explorer</a>}<a className="btn sm" href={`#/check?a=${address}`}>Check it yourself</a></div></div>
        : <div className="card stack"><h2 className="h3">If someone sends you an address today, it is not ours</h2><p className="mute">If that ever changes, the address will be on this page first. Until then, anything sold under this name comes from somebody else.</p></div>}
      <h2 className="h2">{address ? 'What stays true' : 'What stays true either way'}</h2>
      <Spec rows={[...(address ? [['Creator tax', '3% of every trade, read from the contract']] as [string, string][] : []), ['Using JamboLearn', 'free, no token needed'], ['Connecting a wallet', 'optional, and it only reads your address'], ['Signing or paying', address ? 'never on this site. Buying happens on Pons, in your own wallet' : 'this site has no button for it'], ['Your private key or seed phrase', 'nobody from here will ever ask'], ['Promises about a price', 'none. It can go to zero, and nothing here is advice']]} />
      <p className="gapup"><a className="btn" href="#/check">Check any token</a></p></div>
  )
}
