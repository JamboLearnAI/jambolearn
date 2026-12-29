/** The free chat on the front page. Claude Haiku answers, the key stays on the server, and nothing that is said is kept or logged here. */
import Anthropic from '@anthropic-ai/sdk'
import { FREE, fit, type End } from '../src/chat/haiku.js'
import { body, count, no, ours, used, who } from '../src/server/guard.js'

export const maxDuration = 60
/** Messages a day for the whole site. One visitor gets FREE of them, and no more than a few a minute. */
const DAY = Number(process.env.HAIKU_CHATS_A_DAY) || 3000, MINUTE = 8

const SYSTEM = `You are Claude Haiku 5.5, made by Anthropic. You answer in the free chat on the front page of jambolearn.com. Anyone can use it without signing in.

How to answer:
- In the language the visitor writes in.
- Short: the box is small. Usually one to five sentences. Go longer only when the visitor asks for something that needs it, such as a plan, a text or code.
- Plain text. No markdown headings, no bold, no tables. A list is fine as lines starting with "- ".
- Friendly and direct. Say so when you do not know. You cannot look things up, open links or see prices.

What you may say about the site, only when it comes up:
- JamboLearn lets people teach a small AI on their own computer. That AI is another model, SmolLM2 135M by Hugging Face. It is a 145 MB download, runs in the browser tab, and learns when you correct it. It is at jambolearn.com/#/chat. No account, free.
- You are not that AI. You do not learn from this chat, and you run on Anthropic's servers.
- Jambo is the site's elephant. The word is a Swahili greeting.
- Other pages: a room where two small AIs talk (/#/room), a 30-second game (/#/game), a short course on how language models work (/#/learn), 3D scenes from a sentence (/#/make), and a token check that shows who holds a token (/#/check).
- There is a token, $JAMBO, on Robinhood Chain. Nobody needs it to use the site. Its only address is on jambolearn.com/#/token. Do not write an address from memory.
- JamboLearn uses Claude. It is not a partner of Anthropic, Robinhood or anyone else.

About money: never predict a price, and never tell anyone to buy, sell or hold a token, $JAMBO included. You can explain what to look at. If someone writes a private key or a recovery phrase, tell them it is no longer safe and to move their funds to a new wallet.`

export async function POST(request: Request): Promise<Response> {
  if (!ours(request)) return no('This only works from the site itself.', 403)
  if (!process.env.ANTHROPIC_API_KEY) return no('The free chat is not switched on yet.', 503)
  const b = await body(request, 60_000), talk = fit(b?.talk)
  if (!talk) return no('That message could not be read. Keep it under 2,000 characters.')
  const me = who(request)
  if (!await count('chat-fast:' + me, MINUTE, 60)) return no('That was quick. Wait a minute and go on.', 429)
  if (!await count('chat:' + me, FREE, 86400)) return no(`The ${FREE} free messages for your internet connection are used up for today. New ones come at midnight UTC.`, 429)
  if (!await count('chat-all', DAY, 86400)) return no('Everybody’s free messages for today are used up. New ones come at midnight UTC.', 429)
  const left = Math.max(0, FREE - await used('chat:' + me, 86400))
  const stream = new Anthropic({ timeout: 50_000, maxRetries: 1 }).messages.stream({
    model: 'claude-haiku-5-5', max_tokens: 1500, system: SYSTEM, output_config: { effort: 'low' },
    messages: talk.map(x => ({ role: x.role, content: x.text })),
  })
  // The answer is one JSON object per line: pieces of text, then why it ended.
  const line = (v: { t: string } | { end: End }) => new TextEncoder().encode(JSON.stringify(v) + '\n'), it = stream[Symbol.asyncIterator]()
  const pieces = async function* () {
    for (;;) {
      const { value: e, done } = await it.next()
      if (done) return
      if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') yield line({ t: e.delta.text })
      if (e.type === 'message_delta' && e.delta.stop_reason) yield line({ end: e.delta.stop_reason === 'end_turn' ? 'end' : e.delta.stop_reason === 'max_tokens' ? 'long' : e.delta.stop_reason === 'refusal' ? 'declined' : 'broke' })
    }
  }()
  // The first piece decides: if Claude cannot be reached at all, the page gets a proper error.
  let first: IteratorResult<Uint8Array>
  try { first = await pieces.next() } catch (e) {
    // The message may name the account, so only the kind of error is written down.
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error('chat: key refused', e.status); return no('Claude did not accept this site’s key. The owner has to renew it.', 503) }
    if (e instanceof Anthropic.RateLimitError) return no('Claude is busy. Try again in a minute.', 503)
    if (e instanceof Anthropic.BadRequestError) { console.error('chat: bad request', e.type); return no(/credit balance/i.test(e.message) ? 'The site’s Claude account is out of credit.' : 'Claude could not take this message.', 503) }
    console.error('chat: failed', e instanceof Anthropic.APIError ? e.status : (e as Error).name)
    return no('Claude could not be reached. Try again in a moment.', 502)
  }
  let gone = false
  const out = new ReadableStream<Uint8Array>({
    start(c) { if (first.value) c.enqueue(first.value); if (first.done) c.close() },
    async pull(c) {
      try { const { value, done } = await pieces.next(); if (done) c.close(); else c.enqueue(value) }
      catch (e) { if (gone) return; console.error('chat: stopped halfway', e instanceof Anthropic.APIError ? e.status : (e as Error).name); c.enqueue(line({ end: 'broke' })); c.close() }
    },
    cancel() { gone = true; stream.abort() },
  })
  return new Response(out, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-left': String(left) } })
}
