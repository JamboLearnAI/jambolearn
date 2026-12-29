<p align="center"><a href="https://jambolearn.com"><img src="public/icon-192.png" width="96" alt="JamboLearn, an elephant drawn with letters"></a></p>

<h1 align="center">JamboLearn</h1>

<p align="center"><b>Raise your own AI. Ask it, correct it, and it learns on your own computer.</b></p>

<p align="center"><a href="https://jambolearn.com">Website</a> · <a href="https://x.com/JamboLearnAI">X</a> · <a href="https://github.com/JamboLearnAI">GitHub</a></p>

A real language model runs and trains inside a browser tab. You ask something, fix the answer when it is wrong, and a short training run turns your correction into something the model knows. The lessons stay in your browser. There is no account.

## How it works

1. **Ask.** The browser downloads a small open model once (SmolLM2 135M, 145 MB) and runs it on your graphics card.
2. **Correct.** Type the answer you wanted.
3. **Teach.** LoRA training runs in the tab, in a worker, so the page stays usable.
4. **Keep.** Save the taught model as a GGUF file with your lessons inside, and open it in other local AI apps.

Small models get plenty wrong. That is the point here, and the [Engine page](https://jambolearn.com/#/engine) lists what this one is not good at.

## Pages

| Page | What it does |
| --- | --- |
| [Front page](https://jambolearn.com) | A free chat with Claude Haiku, 20 messages a day, no account |
| [Chat](https://jambolearn.com/#/chat) | Ask, correct, teach, and go back to an earlier version |
| [Two in a room](https://jambolearn.com/#/room) | The downloaded model and your taught one talk to each other. Correct a line and hear what changes |
| [Game](https://jambolearn.com/#/game) | Teach a tiny AI in 30 seconds by sorting messages |
| [Learn](https://jambolearn.com/#/learn) | A short course, with numbers read from the real model |
| [Make](https://jambolearn.com/#/make) | Turn a sentence into a 3D scene, or four numbers into a box for the laser cutter |
| [Check](https://jambolearn.com/#/check) | Read a token contract from public explorers |
| [Pons](https://jambolearn.com/#/pons) | New tokens on the Pons launchpad on Robinhood Chain |
| [Terminal](https://jambolearn.com/#/terminal) | The same tools as typed commands |
| [Dashboard](https://jambolearn.com/#/dashboard) | What your model has learned, and what a public address holds |

## $JAMBO

$JAMBO is live on Robinhood Chain, launched on Pons. This is the only address:

```text
0x48e1d2a19e8aed9c706a246b47b6b7ff62fcae25
```

[Buy on Pons](https://ponsfamily.com/launchpad/0x48e1d2a19e8aed9c706a246b47b6b7ff62fcae25) · [Explorer](https://robinhoodchain.blockscout.com/token/0x48e1d2a19e8aed9c706a246b47b6b7ff62fcae25) · [Token page](https://jambolearn.com/#/token)

You do not need the token to use JamboLearn. Its price can go to zero, and nothing here is investment advice.

## Privacy and safety

- Chats, corrections and training with your own AI stay on your computer.
- The free chat on the front page is answered by Claude Haiku. What you write there goes through `api/chat.ts` to Anthropic. It is not kept or logged by us.
- The wallet button reads a public address. The code in `src/wallet` cannot sign or pay, and it turns away anything that looks like a private key or a recovery phrase.
- Four small server functions exist: the free chat, and three for the Pons page. When you press Ask Claude there, that token's public facts are sent to Anthropic's API.
- Token checks and lists come from public explorers and the Pons contracts.

## Run it

```bash
npm install
npm run dev      # http://localhost:5178
npm test         # JAMBO_GGUF=/path/to/SmolLM2-135M-Instruct-Q8_0.gguf adds the checks on a real model
npm run build
```

`npm run dev` serves the functions in `api/` too. Without `ANTHROPIC_API_KEY` they say that Claude is not switched on.

## Where things are

| Path | What is in it |
| --- | --- |
| `src/engine` | GGUF reader and writer, BPE tokenizer, Llama-style transformer with LoRA training on TensorFlow.js (WebGPU, WebGL) |
| `src/pages` | One file per page |
| `src/chat` | The free chat: limits and streaming, shared by the page and `api/chat.ts` |
| `src/ascii` | three.js scenes drawn as characters |
| `src/game` | The 30-second game. `npm run embed` rebuilds its vectors |
| `src/learn` | Numbers for the course. `npm run course` reads them from the model (needs `JAMBO_GGUF`) |
| `src/make` | Sentence reader, 3D objects and the laser-cutter box |
| `src/check` | Token reader on public Blockscout explorers |
| `src/pons` | `chain.ts` reads the contracts, `feed.ts` the lists and trades, `parts.tsx` draws them |
| `src/wallet` | Public address from a browser wallet (EIP-6963), WalletConnect, or typed in |
| `src/term` | The terminal's commands |
| `src/ui` | Header, charts, page transitions |
| `src/config.ts` | Links and token facts. Empty values are never shown as real |
| `api` | `chat.ts`: the free chat on the front page. `pons.ts`: whether Pons takes launches. `read.ts`: Claude puts a token's public facts into words. `desk.ts`: the owner's launch desk |
| `dev/bench.html` | Runs a lesson, then asks questions that were never trained on, to see whether it leaked |

## Server keys

Only the functions in `api/` use keys. They live in Vercel, never in this repository. No private key or recovery phrase is used anywhere.

| Name | For | Set with |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | The free chat, and Ask Claude on the Pons page | `node scripts/keys.mjs` |
| `PONS_API_KEY` | The launch desk | `node scripts/keys.mjs` |
| `OWNER_CODE` | Opening the launch desk | `node scripts/owner.mjs` |
| `HAIKU_CHATS_A_DAY` | Most free chat messages a day for everybody together, 3000 if not set | Vercel settings |
| `CLAUDE_READS_A_DAY` | Most new readings a day, 150 if not set | Vercel settings |

## Credits

[SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) by Hugging Face (Apache 2.0) is the default model, downloaded by the visitor's browser. `public/words.json` is its word list. The game uses `Xenova/e5-small-v2` for new messages.
