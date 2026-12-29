/** Reads one sentence into a small scene. It knows a fixed list of things and says so when a word is new to it. */
export type Item = { id: number; noun: string; color?: string; material?: string; size: number; count: number; rel?: Rel; to?: number; motion?: string }
export type Rel = 'on' | 'under' | 'beside' | 'behind' | 'front' | 'in' | 'holding' | 'wearing' | 'riding'
export type Scene = { items: Item[]; time: 'day' | 'night' | 'sunset'; place: 'plain' | 'space' | 'snow' | 'beach' | 'sea' | 'grass'; unknown: string[] }

export const COLORS: Record<string, string> = { red: '#e0474c', blue: '#4f7cf0', green: '#4fae6a', yellow: '#f4c93f', orange: '#f08a3c', purple: '#9166e0', violet: '#9166e0', pink: '#f58aa0', white: '#f2f1ec', black: '#26272c', grey: '#8d8f97', gray: '#8d8f97', brown: '#8a5a3a', teal: '#2fa7a0', turquoise: '#3fc4bd', beige: '#e3d3b4', cream: '#f3e9d2', navy: '#2d3f7a', lime: '#a5d94a', gold: '#e8b33c', golden: '#e8b33c', silver: '#c9ccd3' }
export const MATERIALS = ['gold', 'golden', 'silver', 'glass', 'metal', 'chrome', 'wooden', 'wood', 'marble', 'stone', 'plastic', 'rubber', 'glowing', 'neon', 'ice', 'chocolate']
const SAME: Record<string, string> = {
  kitten: 'cat', kitty: 'cat', puppy: 'dog', bunny: 'rabbit', teddy: 'bear', pony: 'horse', man: 'person', woman: 'person', boy: 'person', girl: 'person', kid: 'person', child: 'person', guy: 'person', human: 'person', queen: 'king', prince: 'king', spaceman: 'astronaut', cosmonaut: 'astronaut', witch: 'wizard',
  couch: 'sofa', armchair: 'chair', stool: 'chair', desk: 'table', mug: 'cup', glass: 'cup', coffee: 'cup', tea: 'cup', home: 'house', cottage: 'house', building: 'tower', skyscraper: 'tower', ship: 'boat', sailboat: 'boat', airplane: 'plane', aeroplane: 'plane', spaceship: 'rocket', taxi: 'car', fir: 'pine', christmas: 'pine', rose: 'flower', tulip: 'flower', daisy: 'flower', sunflower: 'flower',
  donut: 'ring', doughnut: 'ring', torus: 'ring', sphere: 'ball', football: 'ball', marble: 'ball', box: 'cube', block: 'cube', glasses: 'sunglasses', shades: 'sunglasses', cap: 'hat', tophat: 'hat', stone: 'rock', boulder: 'rock', hill: 'mountain', volcano: 'mountain', gem: 'diamond', jewel: 'diamond', laptop: 'computer', pc: 'computer', goldfish: 'fish', shark: 'fish', parrot: 'bird', chick: 'bird', chicken: 'bird', duck: 'bird', owl: 'bird', tiger: 'lion', bull: 'cow', ox: 'cow', toadstool: 'mushroom', planet: 'saturn', graph: 'chart', bookcase: 'book', novel: 'book', lantern: 'lamp', pyramids: 'pyramid', cylinder: 'can', tin: 'can', aquarium: 'bowl', fishbowl: 'bowl', birthday: 'cake', umbrellas: 'umbrella', kings: 'king',
}
export const NOUNS = ['cat', 'dog', 'rabbit', 'bear', 'fox', 'pig', 'cow', 'lion', 'mouse', 'panda', 'sheep', 'horse', 'elephant', 'bird', 'penguin', 'fish', 'snail', 'person', 'king', 'astronaut', 'wizard', 'robot', 'snowman', 'ghost', 'tree', 'pine', 'palm', 'flower', 'cactus', 'mushroom', 'house', 'castle', 'tower', 'tent', 'car', 'boat', 'rocket', 'plane', 'train', 'sofa', 'chair', 'table', 'bed', 'lamp', 'book', 'cup', 'bottle', 'bowl', 'apple', 'cake', 'pizza', 'icecream', 'ball', 'cube', 'cone', 'pyramid', 'ring', 'can', 'star', 'heart', 'diamond', 'coin', 'moon', 'sun', 'saturn', 'cloud', 'mountain', 'rock', 'computer', 'chart', 'crown', 'hat', 'sunglasses', 'balloon', 'candle', 'umbrella', 'gift', 'sword', 'drum', 'island', 'fence', 'flag'] as const
const KNOWN = new Set<string>(NOUNS)
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, some: 4, many: 7, several: 4, pair: 2 }
const SIZE: Record<string, number> = { tiny: 0.45, small: 0.65, little: 0.65, big: 1.45, large: 1.45, huge: 2, giant: 2.4, tall: 1.35 }
const MOVES: Record<string, string> = { spinning: 'spin', turning: 'spin', rotating: 'spin', jumping: 'jump', bouncing: 'jump', dancing: 'dance', flying: 'float', floating: 'float', swaying: 'dance' }
const RELS: [RegExp, Rel][] = [[/^(sitting|standing|lying|sleeping|resting) (on|in)( top of)?$/, 'on'], [/^on( top of)?$/, 'on'], [/^(under|below|beneath)$/, 'under'], [/^(next to|beside|near|by|with|and)$/, 'beside'], [/^behind$/, 'behind'], [/^in front of$/, 'front'], [/^(in|inside)$/, 'in'], [/^(holding|carrying)$/, 'holding'], [/^wearing$/, 'wearing'], [/^riding$/, 'riding']]
const SKIP = new Set(['the', 'his', 'her', 'its', 'their', 'my', 'very', 'made', 'of', 'is', 'are', 'that', 'there', 'please', 'it', 'to', 'top', 'full', 'cute', 'happy', 'nice', 'beautiful', 'old', 'new', 'pretty', 'cool', 'funny', 'sitting', 'standing', 'lying', 'sleeping', 'resting', 'draw', 'show', 'me', 'create', 'put', 'add', 'at', 'scene', 'picture', 'cream', 'pot', 'tree', 'christmas'])
const WORN = new Set(['hat', 'crown', 'sunglasses']), HELD = new Set(['flower', 'balloon', 'sword', 'umbrella', 'flag', 'cup', 'book', 'heart', 'star', 'icecream', 'candle'])
const ALIVE = new Set(['cat', 'dog', 'rabbit', 'bear', 'fox', 'pig', 'cow', 'lion', 'mouse', 'panda', 'sheep', 'horse', 'elephant', 'bird', 'penguin', 'person', 'king', 'astronaut', 'wizard', 'robot', 'snowman', 'ghost'])

export function noun(w: string): string | null {
  const tries = [w, w.replace(/ies$/, 'y'), w.replace(/es$/, ''), w.replace(/s$/, '')]
  if (w === 'mice') return 'mouse'
  if (w === 'people' || w === 'men' || w === 'women' || w === 'children') return 'person'
  for (const t of tries) { if (KNOWN.has(t)) return t; if (SAME[t]) return SAME[t] }
  return null
}

const clean = (s: string) => s.toLowerCase().replace(/ice[- ]cream/g, 'icecream').replace(/fish ?bowl/g, 'bowl').replace(/(christmas|fir|pine) tree/g, 'pine').replace(/palm tree/g, 'palm').replace(/top hat/g, 'hat').replace(/teddy bear/g, 'bear').replace(/[^a-z0-9' ]+/g, ' , ').replace(/\s+/g, ' ').trim()

/** Adds what a sentence says to a scene. The first sentence starts from an empty one. */
export function tell(prev: Scene | null, sentence: string): Scene {
  const s: Scene = prev ? { ...prev, items: prev.items.map(i => ({ ...i })), unknown: [] } : { items: [], time: 'day', place: 'plain', unknown: [] }
  let t = ' ' + clean(sentence) + ' '
  const eat = (re: RegExp, f: () => void) => { if (re.test(t)) { t = t.replace(re, ' '); f() } }
  eat(/ (at|by|in the) (night|midnight|dark) /, () => (s.time = 'night')); eat(/ (at|during) (sunset|dusk|dawn|sunrise) /, () => (s.time = 'sunset')); eat(/ (at|by|in the|during the) (day|noon|morning|daylight) /, () => (s.time = 'day'))
  eat(/ in (outer )?space /, () => { s.place = 'space'; s.time = 'night' }); eat(/ on the moon /, () => { s.place = 'space'; s.time = 'night' }); eat(/ in the snow /, () => (s.place = 'snow')); eat(/ (on|at) the beach /, () => (s.place = 'beach'))
  eat(/ (in|on|at) the (sea|ocean|water|lake) /, () => (s.place = 'sea')); eat(/ (in|on) (the |a )?(grass|garden|field|park|meadow|forest|lawn) /, () => (s.place = 'grass'))
  let id = Math.max(0, ...s.items.map(i => i.id))
  const words = () => t.trim().split(' ').filter(Boolean)

  if (prev) {
    const rm = t.match(/^ (?:remove|delete|without|take away|no)(?: the| a)? (\w+) /)
    if (rm) { const n = noun(rm[1]), gone = s.items.filter(i => i.noun === n).map(i => i.id); if (!gone.length) s.unknown.push(rm[1]); s.items = s.items.filter(i => !gone.includes(i.id)).map(i => i.to && gone.includes(i.to) ? { ...i, to: undefined, rel: undefined } : i); return s }
    const mk = t.match(/^ (?:make|turn|paint|color|colour)(?: the| a)? (\w+)(?: into| to be)? (.+) $/)
    if (mk) {
      const all = ['it', 'them', 'everything', 'all'].includes(mk[1]), n = noun(mk[1]), hit = all ? s.items.filter(i => mk[1] !== 'it' || i === s.items[0]) : s.items.filter(i => i.noun === n)
      if (!hit.length) { s.unknown.push(mk[1]); return s }
      for (const w of mk[2].split(' ')) for (const i of hit) {
        if (MATERIALS.includes(w)) { i.material = w; if (!COLORS[w]) i.color = undefined; else i.color = w } else if (COLORS[w]) { i.color = w; if (['gold', 'golden', 'silver'].includes(i.material ?? '')) i.material = undefined }
        else if (SIZE[w] || w === 'bigger' || w === 'smaller') i.size = Math.min(3, Math.max(0.3, w === 'bigger' ? i.size * 1.4 : w === 'smaller' ? i.size / 1.4 : SIZE[w]))
        else if (w === 'spin' || w === 'jump' || w === 'dance' || w === 'float' || w === 'fly') i.motion = w === 'fly' ? 'float' : w
        else if (MOVES[w]) i.motion = MOVES[w]
        else if (!SKIP.has(w) && w !== ',' && w !== 'and' && !s.unknown.includes(w)) s.unknown.push(w)
      }
      return s
    }
  }

  const ws = words()
  let cur: Partial<Item> = {}, rel: Rel | undefined, withIt = false, last: number | undefined, i = 0
  while (i < ws.length) {
    let took = 0
    for (const n of [4, 3, 2, 1]) { const g = ws.slice(i, i + n).join(' '), r = ws.length >= i + n ? RELS.find(([re]) => re.test(g)) : undefined; if (r) { rel = r[1]; withIt = g === 'with'; took = n; break } }
    if (took) { i += took; continue }
    const w = ws[i++]
    if (w === ',') { rel = undefined; continue }
    const n = noun(w), next = ws[i] ? noun(ws[i]) : null, isMat = MATERIALS.includes(w)
    if (NUM[w] || /^\d{1,2}$/.test(w)) { cur.count = Math.max(1, Math.min(12, NUM[w] ?? +w)); continue }
    if (SIZE[w]) { cur.size = SIZE[w]; continue }
    if (MOVES[w]) { if (last !== undefined && !cur.color && !next) s.items.find(x => x.id === last)!.motion = MOVES[w]; else cur.motion = MOVES[w]; continue }
    if (isMat && (next || !n || (ws[i] && COLORS[ws[i]]))) { cur.material = w; if (COLORS[w]) cur.color = w; continue }
    if (COLORS[w]) { cur.color = w; continue }
    if (n) {
      const it: Item = { id: ++id, noun: n, size: cur.size ?? 1, count: cur.count ?? 1, color: cur.color, material: cur.material, motion: cur.motion }
      const host = last !== undefined ? s.items.find(x => x.id === last) : undefined, main = s.items.find(x => ALIVE.has(x.noun))
      if (host) {
        let r = rel ?? 'beside', to = host
        if ((withIt || r === 'beside') && (WORN.has(n) || HELD.has(n)) && (withIt || WORN.has(n))) { const body = ALIVE.has(host.noun) ? host : main; if (body) { to = body; r = WORN.has(n) ? 'wearing' : 'holding' } }
        if (WORN.has(n) && ALIVE.has(to.noun) && r === 'holding' === false) r = 'wearing'
        it.rel = r; it.to = to.id
      } else if (prev && s.items.length) { const body = main; if (body && WORN.has(n)) { it.rel = 'wearing'; it.to = body.id } else { it.rel = rel ?? 'beside'; it.to = s.items[0].id } }
      s.items.push(it)
      // A hat or a flower is a detail: what follows belongs to whoever has it.
      if (!(it.rel === 'wearing' || it.rel === 'holding')) last = it.id
      cur = {}; rel = undefined; withIt = false
      continue
    }
    if (!SKIP.has(w) && !s.unknown.includes(w)) s.unknown.push(w)
  }
  s.items = s.items.slice(0, 24)
  return s
}
export const read = (sentences: string[]) => sentences.reduce<Scene | null>((s, t) => tell(s, t), null)
