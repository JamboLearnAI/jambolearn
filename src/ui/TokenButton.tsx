import { SITE } from '../config'
import { Mark } from './kit'
import './glass.css'

/** The green glass button in the header. It opens the token's page, which says whether it has been launched. */
export const TokenButton = () => <a className="glass" href="#/token"><Mark size={22} /><span>{SITE.token.symbol}</span></a>
