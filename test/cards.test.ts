import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { CARDS } from '../src/cards'

const pages = [...readFileSync('src/App.tsx', 'utf8').matchAll(/^ {2}(\w+): \(\) => import\('\.\/pages\//gm)].map(m => m[1])

test('every page has a text and a picture for its shared link', () => {
  expect(pages.length).toBeGreaterThan(5)
  expect(Object.keys(CARDS).sort()).toEqual(['', ...pages].sort())
  for (const p of Object.keys(CARDS)) expect(existsSync(`public/cards/${p || 'home'}.jpg`), p).toBe(true)
})
test('the texts fit into an attribute as they are', () => { for (const t of Object.values(CARDS).flat()) expect(t).not.toMatch(/["<>&]/) })
