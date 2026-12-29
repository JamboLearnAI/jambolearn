import { describe, expect, it } from 'vitest'
import { asked, looping, nextUp, tidy, view, type Line } from '../src/room/room'

const L = (...x: [Line['who'], string][]): Line[] => x.map(([who, text], id) => ({ id, who, text }))

describe('two in a room', () => {
  const talk = L(['you', 'Hello'], ['fresh', 'Hi'], ['taught', 'Hey'], ['fresh', 'So'])
  it('shows each speaker its own lines as answers', () => {
    expect(view(talk, 'fresh').map(t => t.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(view(talk, 'taught')).toEqual([{ role: 'user', content: 'Hello\n\nHi' }, { role: 'assistant', content: 'Hey' }, { role: 'user', content: 'So' }])
  })
  it('does not change the lines it was given', () => { view(talk, 'taught'); expect(talk[0].text).toBe('Hello') })
  it('takes turns, also after you say something', () => {
    expect(nextUp(L(['you', 'a']))).toBe('fresh')
    expect(nextUp(talk)).toBe('taught')
    expect(nextUp([...talk, ...L(['you', 'wait'])])).toBe('taught')
  })
  it('notices a repeated line, whatever the punctuation', () => {
    expect(looping(talk)).toBe(false)
    expect(looping(L(['you', 'x'], ['fresh', 'I agree!'], ['taught', 'Good.'], ['fresh', 'i agree']))).toBe(true)
    expect(looping(L(['you', 'same'], ['fresh', 'same']))).toBe(false)
  })
  it('teaches the answer to your question, or to the line before it', () => {
    expect(asked(talk.slice(0, 2))).toBe('Hello')
    expect(asked(talk)).toBe('So')
  })
  it('ends a cut line at a whole sentence', () => {
    expect(tidy('One is here. Two is on the', true)).toBe('One is here.')
    expect(tidy('no end in sight', true)).toBe('no end in sight…')
    expect(tidy('no end in sight', false)).toBe('no end in sight')
  })
})
