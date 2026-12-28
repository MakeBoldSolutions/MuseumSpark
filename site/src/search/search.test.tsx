// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'

const museum = (museum_id: string, museum_name: string, latitude: number, longitude: number) =>
  ({ museum_id, museum_name, city: 'Town', state_province: 'Pennsylvania', latitude, longitude })
const files: Record<string, unknown> = {
  'index/museum-list.json': { museums: [museum('frick', 'The Frick', 40.45, -79.9), museum('cma', 'Cleveland Museum', 41.51, -81.61), museum('mfa', 'Boston Museum', 42.34, -71.09)] },
  'art/artists.json': [['Q296', 'Claude Monet', 3], ['Q40599', 'Édouard Manet', 1]],
  'art/artists/Q296.json': {
    source: 'Wikidata', retrieved_on: '2026-12-28', id: 'Q296', name: 'Claude Monet', paintings: 100,
    holdings: [
      { museum_id: 'cma', paintings: 5, notable: [{ id: 'Q9', title: 'Water <b>Lilies</b>' }], shared: true },
      { museum_id: 'frick', paintings: 1, notable: [] }, { museum_id: 'mfa', paintings: 30, notable: [] },
    ],
  },
  'places/places.json': {
    steps_per_degree: 50,
    states: {
      ME: { name: 'Maine', names: 'Portland', lat: [2183], lon: [-3513], size: '5' },
      OR: { name: 'Oregon', names: 'Portland', lat: [2276], lon: [-6134], size: '8' },
      PA: { name: 'Pennsylvania', names: 'Pittsburgh', lat: [2022], lon: [-4000], size: '7' },
    },
  },
}
let requests: string[]
const position = vi.fn()

beforeEach(() => {
  requests = []
  position.mockReset()
  vi.stubGlobal('fetch', async (input: string) => {
    requests.push(input)
    const body = files[input.replace('/data/', '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 })
  })
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: position } })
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
const start = (path = '/search') => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /><Address /></MemoryRouter>)
const results = async () => within(await screen.findByRole('main')).getAllByRole('listitem').map((li) => li.textContent)

test('finds the closest museums with an artist, using only the keyboard, and keeps the search in the address', async () => {
  start()
  const user = userEvent.setup()
  await screen.findByText(/Choose an artist or a place/)
  await user.type(screen.getByRole('combobox', { name: 'Artist' }), 'monet{Enter}')
  await screen.findByRole('heading', { name: '3 museums with paintings by Claude Monet' })
  expect((await results())[0]).toContain('Boston Museum')

  await user.type(screen.getByRole('combobox', { name: 'Near' }), 'pitt')
  await screen.findByRole('option', { name: 'Pittsburgh, PA' })
  await user.keyboard('{ArrowDown}{Enter}')
  await screen.findByRole('heading', { name: /nearest to Pittsburgh, PA first/ })
  const [first, second] = await results()
  expect(first).toMatch(/The Frick.*5 miles.*1 painting by Claude Monet/)
  expect(second).toMatch(/Cleveland Museum.*112 miles.*5 paintings by Claude Monet, including Water <b>Lilies<\/b>.*more than one museum/)
  expect(address()).toBe('/search?artist=Q296&near=Pittsburgh%2C+PA')

  await user.click(screen.getByRole('checkbox', { name: /Strong collections/ }))
  expect((await results()).length).toBe(2)
  expect(screen.getByText(/is closer/).textContent).toBe('The Frick is closer (5 miles) and has 1 painting by Claude Monet.')
})

test('a shared address opens the same search', async () => {
  start('/search?artist=Q296&near=Pittsburgh%2C+PA&strong=1&within=50')
  expect((await screen.findByText(/is farther away/)).textContent).toContain('Cleveland Museum')
  expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^0 museums/)
})

test('asks which town is meant, and says when an artist or town is not known', async () => {
  start()
  const user = userEvent.setup()
  await screen.findByText(/Choose an artist or a place/)
  await user.type(screen.getByRole('combobox', { name: 'Near' }), 'Portland{Enter}')
  expect(within(await screen.findByRole('listbox', { name: 'Near' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['Portland, OR', 'Portland, ME'])
  expect(address()).toBe('/search')
  await user.click(screen.getByRole('option', { name: 'Portland, ME' }))
  expect(address()).toContain('Portland%2C+ME')

  await user.type(screen.getByRole('combobox', { name: 'Artist' }), 'Banksy')
  expect(screen.getByText(/do not know of a museum here that owns a painting by "Banksy"/)).toBeTruthy()
  cleanup()
  start('/search?artist=Q999')
  await screen.findByText(/artist in this address is not in our list/)
  expect(within(screen.getByRole('main')).queryAllByRole('listitem')).toEqual([])
})

test('uses the location only when asked, and never puts it in an address, a request or storage', async () => {
  position.mockImplementation((found) => found({ coords: { latitude: 41.5123, longitude: -81.6123 } }))
  start('/search?artist=Q296&near=Pittsburgh%2C+PA')
  await screen.findByRole('heading', { name: /nearest to Pittsburgh/ })
  expect(position).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Use my location' }))
  await screen.findByRole('heading', { name: /nearest to your location first/ })
  expect((await results())[0]).toMatch(/Cleveland Museum.*less than 1 mile/)
  expect(address()).toBe('/search?artist=Q296')
  expect([...requests, address(), JSON.stringify(localStorage), JSON.stringify(sessionStorage)].join()).not.toMatch(/41\.5|81\.6/)
})

test('after a refusal, the visitor types a town and is not asked again', async () => {
  position.mockImplementation((_found, refuse) => refuse({ code: 1 }))
  start('/search?artist=Q296')
  await screen.findByRole('heading', { level: 2 })
  await userEvent.click(screen.getByRole('button', { name: 'Use my location' }))
  await screen.findByText(/did not share your location/)
  expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull()
  await userEvent.type(screen.getByRole('combobox', { name: 'Near' }), 'pittsburgh{Enter}')
  await screen.findByRole('heading', { name: /nearest to Pittsburgh/ })
  expect(position).toHaveBeenCalledTimes(1)
})
