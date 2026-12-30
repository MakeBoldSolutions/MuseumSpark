import { expect, test } from 'vitest'
import { rank, readRules, writeRules, type RankingFile, type Rules } from './ranking'
import type { ArtistHoldings } from './search'
import type { MuseumListItem } from './types'

const museum = (id: string, priority_score: number | null, latitude = 40, programs: string[] = []) =>
  ({ museum_id: id, museum_name: id, city: 'Town', state_province: 'Ohio', priority_score, latitude, longitude: -80, programs }) as MuseumListItem
const signal = { group: 'art' as const, hint: '', known: 100, facts: 0 }
const file: RankingFile = {
  signals: [{ ...signal, id: 'modern', label: 'Modern art', typical: [1, 4] }, { ...signal, id: 'fame', label: 'Fame', ends: ['Hidden gem', 'Famous'], typical: [1, 4] }],
  museums: { a: { modern: [2], fame: [5] }, b: { modern: [5, 150], fame: [0] }, c: { modern: [4] } },
}
const list = [museum('a', 2), museum('b', 9, 41, ['NARM']), museum('c', null), museum('d', null)]
const rules = (changes: Partial<Rules> = {}): Rules => ({ weights: {}, program: '', within: null, town: '', artists: [], ...changes })
const order = (changes: Partial<Rules>, visitor = {}) => rank(list, file, rules(changes), visitor).map(({ museum }) => museum.museum_id)

test('without a slider it is our pick, with only the museums we scored', () => {
  expect(order({})).toEqual(['a', 'b'])
  expect(rank(list, file, rules())[0]).toMatchObject({ place: 1, score: null, moved: null })
})

test('a slider changes the order, says why, and compares with our pick', () => {
  const [b, c, a] = rank(list, file, rules({ weights: { modern: 3 } }))
  expect([b.museum.museum_id, c.museum.museum_id, a.museum.museum_id]).toEqual(['b', 'c', 'a'])
  expect(b).toMatchObject({ score: 100, moved: 1, missing: [] })
  expect(b.reasons[0].text).toBe('Modern art: 150 paintings')
  expect([c.moved, a.moved]).toEqual([null, -2])
})

test('a two-ended slider goes both ways, and not knowing never helps', () => {
  expect(order({ weights: { fame: 3 } })).toEqual(['a', 'b'])
  expect(order({ weights: { fame: -3 } })).toEqual(['b', 'a'])
  const c = rank(list, file, rules({ weights: { modern: 1, fame: -1 } })).find(({ museum }) => museum.museum_id === 'c')!
  expect(c).toMatchObject({ score: 50, missing: ['fame'] })   // (4 + 5 - 4) / 2 of 5
})

test('must-haves remove museums, and distance and painters count when they are chosen', () => {
  expect(order({ weights: { modern: 1 }, program: 'NARM' })).toEqual(['b'])
  const from = { lat: 41, lon: -80 }
  expect(order({ weights: { near: 1 } })).toEqual(['a', 'b'])   // No place yet, so still our pick
  expect(order({ weights: { near: 1 } }, { from })[0]).toBe('b')
  expect(order({ within: 25 }, { from })).toEqual(['b'])
  const monet = { id: 'Q296', name: 'Monet', paintings: 100, holdings: [{ museum_id: 'd', paintings: 3, notable: [] }] } as unknown as ArtistHoldings
  const [first, ...others] = rank(list, file, rules({ weights: { painters: 2 } }), { holdings: [monet] })
  expect([first.museum.museum_id, first.reasons[0].text, others.length]).toEqual(['d', '3 by Monet', 0])
})

test('an address keeps the rules, and nonsense is left out', () => {
  const mine = rules({ weights: { modern: 2, fame: -3, near: 1 }, program: 'any', within: 100, town: 'Akron, OH', artists: ['Q296'] })
  expect(readRules(new URLSearchParams(writeRules(mine).toString()), file.signals)).toEqual(mine)
  expect(readRules(new URLSearchParams('w.modern=-2&w.fame=9&w.other=1&within=7&artists=x,Q1'), file.signals)).toEqual(rules({ artists: ['Q1'] }))
})

test('a mood is worded as a guess, and names an end only when it is clear', () => {
  const mood = { ...signal, group: 'mood' as const, id: 'lively', label: 'Calm or lively', ends: ['Calm', 'Lively'] as [string, string], mood: true, typical: [1, 4] as [number, number] }
  const words = rank(list, { signals: [mood], museums: { a: { lively: [4.5] }, b: { lively: [3.8] } } }, rules({ weights: { lively: 1 } })).map(({ reasons }) => reasons[0].text)
  expect(words).toEqual(['By its description: lively', 'By its description: between calm and lively'])
})
