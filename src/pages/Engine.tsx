import { useEffect, useState, type ReactNode } from 'react'
import { PageHead } from '../ui/kit'
import './tools.css'

const LAYERS: [string, ReactNode, string][] = [
  ['Reading the file', 'A model arrives as one GGUF file. The engine reads its header, finds every table of numbers and hands them to your graphics card.', 'gguf.ts'],
  ['Cutting up text', 'The tokenizer is rebuilt from the word pieces stored in that same file. It is checked against the reference one on the same sentences.', 'tokenizer.ts'],
  ['Thinking', 'Thirty layers of attention, written out by hand on top of TensorFlow.js. Earlier words are remembered, so each new one is cheap.', 'llama.ts'],
  ['Learning', 'A lesson does not touch the original numbers. It trains a thin extra layer, called LoRA, on the last fourteen layers.', 'trainer.ts'],
  ['Not forgetting', 'With every step it also answers everyday questions, and is pulled back whenever those answers start to drift.', 'trainer.ts'],
  ['Leaving', 'On export the lessons are folded into the original numbers and written back as a normal GGUF file. We opened one in llama.cpp, and it answered with its lesson.', 'gguf.ts'],
]
export default function Engine() {
  const [gpu, setGpu] = useState('looking')
  useEffect(() => { const g = (navigator as any).gpu; if (!g) setGpu('no'); else g.requestAdapter().then((a: any) => setGpu(a ? 'yes' : 'no'), () => setGpu('no')) }, [])
  return (
    <div className="page dots"><PageHead title={<>No server <em>behind the curtain</em></>} sub="The whole engine is a few files that run inside this tab. This is what each part does." />
      <ul className="layers">{LAYERS.map(([t, d, f], i) => <li key={i}><b>{t}</b><p>{d}</p><code>{f}</code></li>)}</ul>
      <h2 className="h2">Measured, <em>on one machine</em></h2>
      <div className="facts"><div><p className="stat">0.8 s</p><p>to open the small model once it is on disk</p></div><div><p className="stat">23 to 61</p><p>tokens a second while answering</p></div><div><p className="stat">10 to 13 s</p><p>for one lesson of 28 steps</p></div><div><p className="stat">2 of 2</p><p>lessons still right after the second one was added</p></div></div>
      <p className="mono gapup">SmolLM2 135M, Q8_0, WebGPU, Apple M5. one computer, a few runs, so take it as a hint and not as a benchmark. on a nearly empty battery it fell to 9 tokens a second or less, and a lesson took 54 s or more</p>
      <h2 className="h2">What it is not good at</h2>
      <ul className="layers"><li><b>It stays small</b><p>135 million numbers is tiny. It will state wrong things with confidence. That is the reason to correct it, and the reason not to trust it with anything important.</p></li>
        <li><b>Lessons can bleed</b><p>Teach it that your favourite colour is teal and it may say teal when you ask for your favourite food. More and different lessons help. Every version is kept, so you can step back.</p></li>
        <li><b>It wants a graphics card</b><p>{gpu === 'yes' ? 'Your browser offers WebGPU, so it runs the fast way.' : gpu === 'no' ? 'Your browser does not offer WebGPU here. The engine falls back to WebGL, which we have tested far less and which is slower.' : 'Looking at your browser.'}</p></li></ul>
      <h2 className="h2">What leaves your computer</h2>
      <ul className="layers"><li><b>Chat, lessons, notes</b><p>Nothing. They are kept in this browser and the engine never sends them.</p></li><li><b>The free chat on the front page</b><p>Everything you write there. Claude Haiku answers it, so your messages go through our server to Anthropic. We do not keep them. We count messages per internet address to hold the daily limit.</p></li><li><b>Opening a model</b><p>Your browser downloads it from Hugging Face, who see that download like any other.</p></li><li><b>Token check</b><p>The address you paste goes to a public Blockscout explorer. That is where the answer comes from.</p></li><li><b>Pons</b><p>The lists and prices come from public Robinhood Chain nodes and the same explorer.</p></li><li><b>Ask Claude</b><p>It also uses a server of ours. It passes on a token’s public facts to Anthropic, and counts requests per internet address to keep the daily limit. Your chat and lessons are not part of it.</p></li></ul></div>
  )
}
