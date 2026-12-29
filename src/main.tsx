import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/ibm-plex-mono/600.css'
import './styles.css'
import App from './App'
import { setup } from './install'
import { setupWallet } from './wallet/wallet'

/** When the graphics card drops a drawing, browsers paint a white box with a sad face there. Show nothing until it is back. */
const seen = (v: string) => (e: Event) => { (e.target as HTMLElement).style.visibility = v }
document.addEventListener('webglcontextlost', seen('hidden'), true)
document.addEventListener('webglcontextrestored', seen(''), true)

setup()
setupWallet()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
