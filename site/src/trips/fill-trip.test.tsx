// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { NOTHING, type Saved, type Trip } from './trips'

const KEY = 'museumspark.trips'
const museum = (museum_id: string, museum_name: string, latitude: number | null, priority_score: number | null = null) =>
  ({ museum_id, museum_name, city: 'Town', state_province: 'Pennsylvania', street_address: '1 St', latitude, longitude: -80, priority_score })
const signal = (id: string, label: string, more = {}) => ({ id, group: 'art', label, hint: '', known: 9, facts: 9, typical: [1, 4], ...more })
const all = {
  'index/museum-list.json': { museums: [
    museum('house', 'Old House', 40.45), museum('small', 'Small Gallery', 40.5, 14), museum('big', 'Big Museum', 40.6), museum('monet', 'Monet House', 40.7), museum('lost', 'Lost Museum', null), museum('north', 'North Museum', 41.6),
  ] },
  'index/ranking.json': {
    signals: [signal('size', 'Small or large', { ends: ['Small', 'Large'] }), signal('modern', 'Modern art'), signal('impressionist', 'Impressionist art')],
    museums: { house: { size: [1] }, small: { modern: [3] }, big: { size: [4.5, 443], modern: [4, 178] }, monet: { impressionist: [2, 1] }, north: { modern: [5] } },
  },
  'art/artists/Q296.json': { source: 'Wikidata', retrieved_on: '', id: 'Q296', name: 'Claude Monet', paintings: 9, holdings: [{ museum_id: 'monet', paintings: 9, notable: [] }] },
  'programs/directory.json': [],
  'places/places.json': { steps_per_degree: 100, states: { PA: { name: 'Pennsylvania', names: 'Pittsburgh|Erie', lat: [4044, 4213], lon: [-8000, -8008], size: '98' } } },
}
const stop = (museum_id: string, museum_name: string, day = 1) => ({ museum_id, museum_name, day, minutes: null })
const trip: Trip = { id: 't', name: 'Art', start: '', days: 2, town: '', nights: ['Pittsburgh, PA', ''], note: '', stops: [] }
const store = (changes: Partial<Trip>) => localStorage.setItem(KEY, JSON.stringify({ ...NOTHING, trips: [{ ...trip, ...changes }] }))
const stops = () => (JSON.parse(localStorage.getItem(KEY)!) as Saved).trips[0].stops
let files: Record<string, unknown>
let requests: string[]
beforeEach(() => {
  files = { ...all }
  requests = []
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    const body = files[url.replace('/data/', '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const start = (step: string) => render(<MemoryRouter initialEntries={[`/trips/t?step=${step}`]}><App accounts={false} /></MemoryRouter>)
const names = (list: string) => within(screen.getByRole('list', { name: list })).getAllByRole('listitem').map((row) => within(row).getByRole('link').textContent)
const button = (name: string) => screen.getByRole('button', { name })

test('the best art comes first and says why, and the others follow', async () => {
  store({})
  start('museums')
  expect(await screen.findByText('4 museums within 60 miles of Pittsburgh, PA, best art first')).toBeTruthy()
  expect(names('Best art first')).toEqual(['Big Museum', 'Small Gallery'])
  expect(names('Other museums, nearest first')).toEqual(['Old House', 'Monet House'])
  expect(screen.getByText(/^Collection: 443 paintings · Modern art: 178 paintings/).textContent).toContain('No priority score yet')
  expect(screen.getByText('Modern art: good')).toBeTruthy()
  await userEvent.click(button('Nearest first'))
  expect(names('Museums')).toEqual(['Old House', 'Small Gallery', 'Big Museum', 'Monet House'])
  expect(requests.some((url) => url.includes('artists'))).toBe(false)
})

test('a saved ranking gives the order, without its limits', async () => {
  localStorage.setItem('museumspark.ranking', 'w.painters=2&artists=Q296&within=25&program=NARM')
  store({})
  start('museums')
  expect(await screen.findByText('4 museums within 60 miles of Pittsburgh, PA, in the order of your ranking')).toBeTruthy()
  expect(names('For you')).toEqual(['Monet House'])
  expect(screen.getByText(/^9 by Claude Monet/)).toBeTruthy()
  expect(screen.getByText(/limits on distance and membership are not used here/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'your saved ranking' }).getAttribute('href')).toBe('/rank?w.painters=2&artists=Q296&within=25&program=NARM')
  await userEvent.click(button('Best art first'))
  expect(names('Best art first')[0]).toBe('Big Museum')
})

test('saved museums stay first', async () => {
  localStorage.setItem('museumspark.notes', JSON.stringify({ version: 1, notes: [{ id: 'n', museum_id: 'house', museum_name: 'Old House', kind: 'see', text: 'Porch', written: '2026-12-31' }], done: {} }))
  store({})
  start('museums')
  expect(await screen.findByText(/yours first, then the best art/)).toBeTruthy()
  expect(names('Saved, or with your notes')).toEqual(['Old House'])
  cleanup()
  files['index/ranking.json'] = { ...all['index/ranking.json'], museums: { house: { modern: [5] } } }
  start('museums')
  expect(await screen.findByText('Modern art: outstanding')).toBeTruthy()
  expect(screen.queryByText(/stands out/)).toBeNull()
})

test('without the ranking data the nearest come first, and adding works', async () => {
  delete files['index/ranking.json']
  store({})
  start('museums')
  expect(await screen.findByText('4 museums within 60 miles of Pittsburgh, PA, nearest first')).toBeTruthy()
  expect(screen.getByText(/could not load what we know about the art/)).toBeTruthy()
  await userEvent.click(button('In the trip: Old House'))
  expect(stops()).toHaveLength(1)
})

test('a place where nothing stands out says so', async () => {
  files['index/ranking.json'] = { ...all['index/ranking.json'], museums: {} }
  store({})
  start('museums')
  expect(await screen.findByText(/no museum here that stands out for its art/)).toBeTruthy()
  expect(names('Other museums, nearest first')).toHaveLength(4)
})

test('museums near a museum go to its day', async () => {
  store({ stops: [stop('house', 'Old House', 2), stop('lost', 'Lost Museum')] })
  start('days')
  await userEvent.click(await screen.findByRole('link', { name: 'Museums nearby: Old House' }))
  expect(screen.queryByRole('link', { name: 'Museums nearby: Lost Museum' })).toBeNull()
  expect(await screen.findByText('3 museums within 25 miles of Old House, nearest first')).toBeTruthy()
  expect(names('Museums')).toEqual(['Small Gallery', 'Big Museum', 'Monet House'])
  await userEvent.click(button('In the trip: Big Museum'))
  expect(stops().find(({ museum_id }) => museum_id === 'big')?.day).toBe(2)
  await userEvent.click(button('Pittsburgh, PA'))
  expect(screen.getByText(/within 60 miles of Pittsburgh, PA, best art first/)).toBeTruthy()
})

test('a shorter order is only used when accepted, and can be undone', async () => {
  const before = [stop('monet', 'Monet House'), stop('house', 'Old House'), stop('lost', 'Lost Museum'), stop('north', 'North Museum')]
  store({ stops: before })
  start('days')
  await userEvent.click(await screen.findByRole('button', { name: 'Suggest an order: Day 1' }))
  expect(screen.getByText(/instead of/).textContent).toMatch(/^\d+ miles instead of \d+ miles$/)
  expect(screen.getByText(/we do not know where it is: Lost Museum/)).toBeTruthy()
  expect(stops()).toEqual(before)
  await userEvent.click(button('Keep mine'))
  expect(stops()).toEqual(before)
  await userEvent.click(button('Suggest an order: Day 1'))
  await userEvent.click(button('Use this order'))
  expect(stops().at(-1)?.museum_id).toBe('lost')
  expect(stops()).not.toEqual(before)
  expect(document.activeElement).toBe(button('Suggest an order: Day 1'))
  await userEvent.click(button('Suggest an order: Day 1'))
  expect(screen.getByText(/Your order is fine/)).toBeTruthy()
  await userEvent.click(button('Undo'))
  expect(stops()).toEqual(before)
})
