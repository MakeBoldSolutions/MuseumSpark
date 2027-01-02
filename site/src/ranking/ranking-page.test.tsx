// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'

const museum = (museum_id: string, museum_name: string, priority_score: number | null, latitude: number) =>
  ({ museum_id, museum_name, city: 'Town', state_province: 'Ohio', priority_score, latitude, longitude: -80 })
const files: Record<string, unknown> = {
  'index/museum-list.json': { museums: [museum('a', 'Old House', 2, 40), museum('b', 'New Gallery', 9, 41.5123), museum('c', 'Big Museum', null, 45)] },
  'index/ranking.json': {
    signals: [{ id: 'abstract', group: 'taste', label: 'Realistic or abstract', hint: 'Movements', ends: ['Realistic', 'Abstract'], share: true, known: 3, facts: 3, typical: [0, 4] }],
    museums: { a: { abstract: [0, 0] }, b: { abstract: [3, 40] }, c: { abstract: [5, 90] } },
  },
  'art/artists.json': [['Q296', 'Claude Monet', 1]],
  'art/artists/Q296.json': { source: 'Wikidata', retrieved_on: '2026-12-29', id: 'Q296', name: 'Claude Monet', paintings: 9, holdings: [{ museum_id: 'a', paintings: 9, notable: [] }] },
}
let requests: string[]
beforeEach(() => {
  requests = []
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    const body = files[url.replace('/data/', '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 })
  })
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (found: (p: unknown) => void) => found({ coords: { latitude: 41.5123, longitude: -80.0456 } }) } })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Address() {
  const { pathname, search } = useLocation()
  return <output data-testid="address">{pathname + search}</output>
}
const address = () => screen.getByTestId('address').textContent
const start = (path = '/rank') => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /><Address /></MemoryRouter>)
const names = () => within(screen.getByRole('region', { name: /ranking|pick/i })).getAllByRole('listitem').map((row) => within(row).getByRole('link').textContent)

test('starts with our pick, and a slider changes the list, the address and the words', async () => {
  start()
  const slider = await screen.findByRole('slider', { name: 'Realistic or abstract' })
  expect(names()).toEqual(['Old House', 'New Gallery'])
  fireEvent.change(slider, { target: { value: '3' } })
  expect(names()).toEqual(['Big Museum', 'New Gallery', 'Old House'])
  expect(slider.getAttribute('aria-valuetext')).toBe('Abstract: most important')
  expect(screen.getByText('Abstract: 90% of paintings')).toBeTruthy()
  expect(address()).toBe('/rank?w.abstract=3')
  fireEvent.change(slider, { target: { value: '-1' } })
  expect(names()[0]).toBe('Old House')
  await userEvent.click(screen.getByRole('button', { name: 'Our pick' }))
  expect(address()).toBe('/rank')
})

test('a chosen painter counts at once, and a ranking can be saved and opened again', async () => {
  start()
  await userEvent.type(await screen.findByRole('combobox', { name: 'Add a painter' }), 'monet{Enter}')
  expect(await screen.findByText('9 by Claude Monet')).toBeTruthy()
  expect(address()).toBe('/rank?w.painters=2&artists=Q296')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await userEvent.click(screen.getByRole('button', { name: 'Start over' }))
  expect(address()).toBe('/rank')
  await userEvent.click(screen.getByRole('button', { name: 'Open my saved ranking' }))
  expect(await screen.findByText('9 by Claude Monet')).toBeTruthy()
})

test('the own location ranks, and is never in an address, a request or storage', async () => {
  start()
  await userEvent.click(await screen.findByRole('button', { name: 'Use my location' }))
  fireEvent.change(screen.getByRole('slider', { name: 'Close to me' }), { target: { value: '3' } })
  expect(names()[0]).toBe('New Gallery')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect([...requests, address(), JSON.stringify(localStorage)].join()).not.toMatch(/41\.5|80\.0/)
})

test('scores by users are a closed group, and more than five show on request', async () => {
  const ranking = files['index/ranking.json'] as { signals: unknown[]; museums: Record<string, Record<string, number[]>> }
  const extra = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `extra_s${n}`, group: 'users', label: `Score ${n}`, hint: 'Rules by user-1', known: 100, facts: 0, typical: [1, 4] }))
  files['index/ranking.json'] = { signals: [...ranking.signals, ...extra], museums: { ...ranking.museums, c: { extra_s7: [5] } } }
  try {
    start('/rank?w.extra_s7=3&w.extra_gone=3')
    const slider = await screen.findByRole('slider', { name: 'Score 7' })
    expect(names()[0]).toBe('Big Museum')
    expect(slider.closest('details')!.open).toBe(true)
    expect(screen.queryByRole('slider', { name: 'Score 6' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Show 1 more' }))
    expect(screen.getByRole('slider', { name: 'Score 6' })).toBeTruthy()
    cleanup()
    start()
    expect((await screen.findByText('Scores by users')).closest('details')!.open).toBe(false)
  } finally {
    files['index/ranking.json'] = ranking
  }
})
