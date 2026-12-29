import type { Turn } from '../engine/client'

export type Who = 'fresh' | 'taught'
export type Line = { id: number; who: Who | 'you'; text: string; stats?: string; fixed?: string }

/** The same conversation as one speaker sees it: its own lines are answers, everybody else's lines are what a person said. */
export function view(lines: Line[], who: Who): Turn[] {
  const out: Turn[] = []
  for (const l of lines) {
    const role = l.who === who ? 'assistant' as const : 'user' as const, last = out.at(-1)
    if (last?.role === role) last.content += '\n\n' + l.text
    else out.push({ role, content: l.text })
  }
  return out
}

export const nextUp = (lines: Line[]): Who => (lines.findLast(l => l.who !== 'you')?.who === 'fresh' ? 'taught' : 'fresh')

/** What a corrected line should answer: your own words if you spoke since Taught's last line, or else what Fresh just said. */
export function asked(before: Line[]) {
  const since = before.slice(before.findLastIndex(l => l.who === 'taught') + 1)
  return (since.findLast(l => l.who === 'you') ?? before.at(-1)!).text
}

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** True when the newest line was already said, word for word, in the last six. */
export function looping(lines: Line[]) {
  const said = lines.filter(l => l.who !== 'you').map(l => plain(l.text)), last = said.pop()
  return !!last && said.slice(-6).includes(last)
}

/** A line that ran out of room ends at its last whole sentence. If there is none, it says that it was cut. */
export function tidy(text: string, cut: boolean) {
  const t = text.trim()
  if (!cut || !t || /[.!?]["')”]?$/.test(t)) return t
  const whole = t.match(/^[\s\S]*[.!?]["')”]?(?=\s)/)?.[0]
  return whole && whole.length > t.length * 0.3 ? whole : t + '…'
}

export const script = (lines: Line[]) => lines.map(l => `${l.who === 'you' ? 'You' : l.who === 'fresh' ? 'Fresh' : 'Taught'}: ${l.text}`).join('\n\n')
