import { useEffect, useState } from 'react'
import { MessageCircleQuestion, X } from 'lucide-react'
import { SITE } from '../config'

const FAQ: [string, string, string][] = [
  ['Does anything I type leave my computer?', 'Your own AI: no. It runs and trains in this browser tab, and its chats and lessons stay there. The free chat on the front page is different: Claude Haiku answers it, so what you write there goes through our server to Anthropic. We do not keep it. A few more things use the network: the first download of a model from Hugging Face, the small language file the game fetches when you test it with your own words, and the public blockchain explorer and nodes, which get the token or wallet address you want to see. Ask Claude on the Pons page sends the public facts about that token to Anthropic, and nothing about you.', 'privacy private data leave send server cloud upload safe'],
  ['What does "teach" really do?', 'It runs gradient descent on small extra matrices (LoRA) added to the last fourteen layers of the model. The change lives in the weights, so it is still there in an empty chat, and when you ask with other words.', 'teach learn train lesson correct how works lora fine-tune weights'],
  ['Why does it get so much wrong?', 'It has 135 million parameters. The big assistants have thousands of times more. It is small enough to train on your own computer in seconds, and that is the point.', 'wrong bad stupid mistake quality small hallucinate accurate'],
  ['Did my lesson break something else?', 'It can spill over to very close questions: teach it your favourite colour, and it may guess the same for your favourite food. Teach the second answer too, or go back to an earlier version.', 'break forget other spill leak undo revert version back'],
  ['What do I need?', 'A recent Chrome, Edge or Safari on a computer with a graphics card, built-in ones included. The first model is a 145 MB download, kept for next time.', 'need requirement browser gpu webgpu phone mobile memory download size'],
  ['Can I use my model somewhere else?', 'Yes. "Take it with you" saves one GGUF file with your lessons inside. Ollama, LM Studio and llama.cpp open that format.', 'export gguf ollama lm studio download file take'],
  ['What is the Pons page?', 'Pons is a launchpad: a service where anyone can create a token on Robinhood Chain. The page reads its contracts live. JamboLearn does not run Pons, sells none of those tokens and has no buy button. Most of them lose nearly all their value.', 'pons launchpad token new coin meme robinhood trade buy'],
  ['What can the site do with my wallet?', 'See your public address, and through it what any explorer shows about it: balances, tokens and past transactions. It never asks for a signature or a payment. If a window here ever asks for your private key or recovery phrase, it is not us, so close it.', 'wallet connect robinhood metamask address safe sign key seed phrase drain'],
  ['How do I connect Robinhood Wallet?', SITE.walletConnect ? 'Press Connect wallet, choose Robinhood Wallet and scan the code with the app. Or open this site in the browser inside the app.' : 'Open this site in the browser inside the Robinhood Wallet app and press Connect wallet. On another screen, choose Follow an address and paste your public address.', 'wallet connect robinhood phone qr scan app'],
  ['Is there a token?', SITE.token.address ? `Yes. ${SITE.token.symbol} trades on Pons, on Robinhood Chain. The only address is ${SITE.token.address}. You do not need it to use JamboLearn.` : `No. ${SITE.token.symbol} has not been launched. Any address you are shown is not ours.`, 'token coin contract buy price jambo launch'],
  ['What is the free chat on the front page?', 'Claude Haiku, made by Anthropic, answering for free: 20 messages a day, no account. We count per internet connection, so people who share one share the 20. We pay for it, so there is also a limit for everybody together. It does not learn from you. The AI that learns is the one in Chat, and that one runs on your own computer.', 'haiku claude free chat front page limit messages anthropic'],
  ['What does it cost?', 'Nothing. There is no account and no subscription. Your AI runs on your own computer, so there is no server to pay for it. The free chat on the front page does cost something, and we pay that.', 'cost price free pay subscription account'],
]

export function Help() {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [at, setAt] = useState<number | null>(null)
  useEffect(() => { const f = () => setOpen(true); addEventListener('jl-help', f); return () => removeEventListener('jl-help', f) }, [])
  const words = q.toLowerCase().match(/[a-z]{3,}/g) ?? []
  const list = FAQ.map((f, i) => ({ f, i, n: words.filter(w => (f[0] + ' ' + f[2]).toLowerCase().includes(w)).length })).filter(x => !words.length || x.n).sort((a, b) => b.n - a.n)
  return (
    <>
      <button type="button" className={`helpbtn ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Ask a question">{open ? <X size={20} /> : <MessageCircleQuestion size={20} />}</button>
      {open && (
        <section className="help" aria-label="Questions">
          <h2>Ask a question</h2>
          <input className="field" value={q} onChange={e => { setQ(e.target.value); setAt(null) }} placeholder="Is it private?" aria-label="Search the answers" autoFocus />
          <ul>{list.map(({ f, i }) => <li key={i}><button type="button" aria-expanded={at === i} onClick={() => setAt(at === i ? null : i)}>{f[0]}</button>{at === i && <p>{f[1]}</p>}</li>)}</ul>
          {!list.length && <p className="mute">No answer for that here yet. Try "private", "teach" or "export".</p>}
        </section>
      )}
    </>
  )
}
