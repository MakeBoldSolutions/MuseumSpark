// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { NOTHING, readLink, writeLink, type Saved, type Trip } from './trips'

const KEY = 'museumspark.trips'
const museum = (museum_id: string, museum_name: string, more = {}) =>
  ({ museum_id, museum_name, city: 'Town', state_province: 'Ohio', street_address: `1 ${museum_id} St, Town, OH`, latitude: 40, longitude: -80, priority_score: 1, ...more })
const museums = [
  museum('a', 'Old House', { open_hours_url: 'https://a.example/hours', programs: ['NARM'] }),
  museum('b', 'New Gallery', { open_hours_url: 'javascript:void(0);', latitude: 41 }), museum('c', 'Big Museum'),
]
const files: Record<string, unknown> = {
  'index/museum-list.json': { museums },
  'programs/directory.json': [{ id: 'a', name: 'Old House', city: 'Town', place: 'Ohio', programs: { NARM: { miles: 15 } } }, { name: 'No page', city: 'Town', place: 'Ohio', programs: { NARM: {} } }],
  'places/places.json': { steps_per_degree: 100, states: { PA: { name: 'Pennsylvania', names: 'Pittsburgh|Erie|Easton', lat: [4044, 4213, 4069], lon: [-8000, -8008, -7522], size: '987' } } },
  'museums/a.json': museums[0],
}
const stop = (museum_id: string, museum_name: string, day = 0, minutes: number | null = null) => ({ museum_id, museum_name, day, minutes })
const ohio: Trip = { id: 'ohio', name: 'Ohio weekend', start: '', days: 2, town: 'Pittsburgh, PA', nights: ['', ''], note: 'Secret note', stops: [stop('a', 'Old House', 1, 60), stop('b', 'New Gallery', 1), stop('gone', 'Closed Place', 2)] }
const store = (changes: Partial<Saved>) => localStorage.setItem(KEY, JSON.stringify({ ...NOTHING, ...changes }))
const stored = (): Saved => JSON.parse(localStorage.getItem(KEY)!)

let requests: string[]
beforeEach(() => {
  requests = []
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    const body = files[url.replace('/data/', '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404, headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Address() {
  return <output data-testid="address">{useLocation().pathname}</output>
}
const address = () => screen.getByTestId('address').textContent
const start = (path: string) => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /><Address /></MemoryRouter>)
const button = (name: string | RegExp) => screen.getByRole('button', { name })

test('the first museum starts a trip, without an account, and it can be undone', async () => {
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'In my trip: Old House' }))
  expect(stored().trips).toMatchObject([{ name: 'My trip', stops: [{ museum_id: 'a', museum_name: 'Old House' }] }])
  expect(button('In My trip: Old House').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Old House is in My trip.')).toBeTruthy()
  await userEvent.click(button('Undo'))
  expect(stored().trips[0].stops).toEqual([])
})

test('a museum goes to the trip last worked on, and can go to another one', async () => {
  store({ current: 'ohio', trips: [{ ...ohio, id: 'texas', name: 'Texas' }, { ...ohio, stops: [] }] })
  start('/browse')
  await userEvent.click(await screen.findByRole('button', { name: 'In Ohio weekend: Big Museum' }))
  expect(stored().trips[1].stops).toHaveLength(1)
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Put it in another trip' }), 'Texas')
  expect(stored().trips.map((trip) => trip.stops.map((s) => s.museum_id))).toEqual([['a', 'b', 'gone', 'c'], []])
  expect(stored().current).toBe('texas')
})

test('every list of museums can add to a trip', async () => {
  files['index/ranking.json'] = { signals: [], museums: {} }
  files['art/artists.json'] = []
  start('/rank')
  expect(await screen.findByRole('button', { name: 'In my trip: Big Museum' })).toBeTruthy()
  cleanup()
  start('/search?near=Pittsburgh%2C+PA')
  expect(await screen.findByRole('button', { name: 'In my trip: Big Museum' })).toBeTruthy()
})

test('a trip shows its days, directions, hours and removed museums', async () => {
  store({ current: 'ohio', trips: [ohio] })
  start('/trips/ohio')
  const first = within(await screen.findByRole('region', { name: 'Day 1' }))
  expect(await first.findByText('1 a St, Town, OH')).toBeTruthy()
  expect(first.getByText('1 h in museums, 1 without a visit length')).toBeTruthy()
  expect(first.getByRole('link', { name: 'Directions from Pittsburgh, PA' }).getAttribute('href')).toContain('origin=Pittsburgh')
  expect(first.getByRole('link', { name: 'Directions from Old House' }).getAttribute('href')).toContain('destination=New+Gallery')
  expect(first.getAllByRole('link', { name: 'Opening hours' }).map((link) => link.getAttribute('href'))).toEqual(['https://a.example/hours'])
  expect(await first.findByText('30 miles from Pittsburgh, PA, in a straight line')).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Day 2' })).getByText('Closed Place')).toBeTruthy()
  expect(screen.getByText('(no longer listed)')).toBeTruthy()
})

test('a trip goes from town to town, and each day starts where the visitor woke up', async () => {
  store({ current: 'ohio', trips: [{ ...ohio, days: 3, nights: ['', '', ''], stops: [stop('a', 'Old House', 1), stop('b', 'New Gallery', 3)] }] })
  start('/trips/ohio')
  const field = (name: string) => screen.findByRole('combobox', { name })
  await userEvent.type(await field('Where you sleep after day 2 (optional)'), 'Erie')
  await userEvent.click(await screen.findByRole('option', { name: 'Erie, PA' }))
  expect(stored()).toMatchObject({ version: 2, trips: [{ nights: ['', 'Erie, PA', ''], stops: [{ day: 1 }, { day: 3 }] }] })
  expect(screen.getByRole('region', { name: 'Day 1 · Pittsburgh, PA' })).toBeTruthy()
  const second = within(screen.getByRole('region', { name: 'Day 2 · Pittsburgh, PA to Erie, PA' }))
  expect(second.getByText('117 miles between the towns, in a straight line')).toBeTruthy()
  expect(second.getByRole('link', { name: 'Directions from Pittsburgh, PA to Erie, PA' }).getAttribute('href')).toContain('destination=Erie')
  expect(second.getByText('No museums on this travel day.')).toBeTruthy()
  const third = within(screen.getByRole('region', { name: 'Day 3 · Erie, PA' }))
  expect(third.getByRole('link', { name: 'Directions from Erie, PA' }).getAttribute('href')).toContain('destination=New+Gallery')
  expect(third.getByText('Far from this day’s towns: 78 miles from Erie, PA, in a straight line.')).toBeTruthy()
  await userEvent.click(button('Back to Pittsburgh, PA'))
  expect(document.activeElement).toBe(await field('Where the trip ends (optional)'))
  expect(stored().trips[0].nights).toEqual(['', 'Erie, PA', 'Pittsburgh, PA'])
  expect(screen.getByText('Pittsburgh, PA to Erie, PA to Pittsburgh, PA')).toBeTruthy()
  expect(screen.queryByText(/Far from/)).toBeNull()
})

test('a trip can start with its towns, before it has museums', async () => {
  store({ current: 'ohio', trips: [{ ...ohio, stops: [] }] })
  start('/trips/ohio')
  await userEvent.type(await screen.findByRole('combobox', { name: 'Where you sleep after day 1 (optional)' }), 'Easton{Enter}')
  expect(await screen.findByRole('region', { name: 'Day 1 · Pittsburgh, PA to Easton, PA' })).toBeTruthy()
})

test('a shorter trip says which towns it lost, and they can come back', async () => {
  store({ current: 'ohio', trips: [{ ...ohio, nights: ['', 'Erie, PA'] }] })
  start('/trips/ohio')
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Days (optional)' }), '1 day')
  expect(screen.getByText('Ohio weekend is shorter, without the town of the removed days: Erie, PA.')).toBeTruthy()
  expect(stored().trips[0].nights).toEqual([''])
  await userEvent.click(button('Undo'))
  expect(stored().trips[0]).toEqual({ ...ohio, nights: ['', 'Erie, PA'] })
})

test('trips from before there were nights are kept, and are the same until a town is chosen', async () => {
  const old = { ...ohio, nights: undefined }
  const text = JSON.stringify({ version: 1, current: 'ohio', cards: [], trips: [old] })
  localStorage.setItem(KEY, text)
  start('/trips/ohio')
  const second = within(await screen.findByRole('region', { name: 'Day 2' }))
  expect(second.getByText('Closed Place')).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Day 1' })).toBeTruthy()
  expect(screen.getByText('3 museums · 2 days · Starts in Pittsburgh, PA')).toBeTruthy()
  expect(localStorage.getItem(KEY)).toBe(text)
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Visit length: New Gallery' }), '45 min')
  expect(stored()).toMatchObject({ version: 2, trips: [{ ...ohio, stops: [ohio.stops[0], { ...ohio.stops[1], minutes: 45 }, ohio.stops[2]] }] })
})

test('the keyboard stays on a stop that moves to another day, and the move is announced', async () => {
  store({ current: 'ohio', trips: [ohio] })
  start('/trips/ohio')
  screen.getByRole('button', { name: 'Move down: New Gallery' }).focus()
  await userEvent.keyboard('{Enter}')
  expect(document.activeElement).toBe(button('Move down: New Gallery'))
  expect(screen.getByText('New Gallery is number 1 of Day 2')).toBeTruthy()
  await userEvent.keyboard('{Enter}{Enter}{Enter}')
  expect(stored().trips[0].stops[2]).toMatchObject({ museum_id: 'b', day: 0 })
  expect(document.activeElement).toBe(button('Move down: New Gallery'))
  expect(button('Move down: New Gallery').getAttribute('aria-disabled')).toBe('true')
})

test('an address that is only a street gets its town', async () => {
  files['index/museum-list.json'] = { museums: [{ ...museums[0], street_address: '1 Museum Rd' }] }
  store({ current: 'ohio', trips: [ohio] })
  start('/trips/ohio')
  expect(await screen.findByText('1 Museum Rd, Town, Ohio')).toBeTruthy()
  files['index/museum-list.json'] = { museums }
})

test('a card says where it is good, with the limits, in every trip', async () => {
  store({ current: 'ohio', trips: [ohio] })
  start('/trips/ohio')
  await userEvent.click(await screen.findByRole('checkbox', { name: 'NARM' }))
  expect(await screen.findByText('Not for members of a museum within 15 miles')).toBeTruthy()
  expect(screen.getByText('Not on the list for NARM, so expect to pay admission.')).toBeTruthy()
  expect(stored().cards).toEqual(['NARM'])
})

test('changes are still there after a reload', async () => {
  store({ current: 'ohio', trips: [ohio] })
  start('/trips/ohio')
  await userEvent.click(await screen.findByRole('button', { name: 'Move down: Old House' }))
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Day: New Gallery' }), 'Day 2')
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Visit length: New Gallery' }), '2 h')
  const name = screen.getByRole('textbox', { name: 'Name' })
  await userEvent.clear(name)
  expect(stored().trips[0].name).toBe('Ohio weekend')
  await userEvent.type(name, 'Lake Erie')
  fireEvent.change(screen.getByLabelText('First day (optional)'), { target: { value: '2027-03-06' } })
  cleanup()
  start('/trips/ohio')
  expect(await screen.findByRole('heading', { name: 'Lake Erie' })).toBeTruthy()
  expect(await screen.findByRole('region', { name: 'Day 2, Sun, Mar 7' })).toBeTruthy()
  expect(stored().trips[0].stops).toEqual([stop('a', 'Old House', 1, 60), stop('gone', 'Closed Place', 2), stop('b', 'New Gallery', 2, 120)])
})

test('a change in another tab is kept', async () => {
  store({ current: 'ohio', trips: [ohio] })
  start('/trips/ohio')
  await screen.findByRole('region', { name: 'Day 1' })
  store({ current: 'ohio', trips: [{ ...ohio, note: 'From the other tab' }] })
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Visit length: New Gallery' }), '45 min')
  expect(stored().trips[0]).toMatchObject({ note: 'From the other tab', stops: [{}, { minutes: 45 }, {}] })
  store({ trips: [] })
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY })) })
  expect(screen.getByRole('heading', { name: 'This trip is not in this browser' })).toBeTruthy()
})

test('a copied link leaves out the note, the town and the cards, and opens the same trip', async () => {
  store({ current: 'ohio', cards: ['ROAM'], trips: [ohio] })
  const user = userEvent.setup()
  start('/trips/ohio')
  await user.click(await screen.findByRole('button', { name: 'Copy link' }))
  expect(await screen.findByText('Link copied.')).toBeTruthy()
  const link = new URL(await navigator.clipboard.readText())
  expect(link.pathname + link.search).toBe('/trips/shared')
  expect(readLink(link.hash)).toMatchObject({ stops: ohio.stops, days: 2, note: '', town: '' })
  expect(atob(link.hash.slice(1).replaceAll('-', '+').replaceAll('_', '/'))).not.toMatch(/ROAM|Secret|Pittsburgh/)
  await user.click(screen.getByRole('checkbox', { name: 'Include my note' }))
  expect(screen.queryByText('Link copied.')).toBeNull()
  await user.click(button('Copy link'))
  expect(readLink(new URL(await navigator.clipboard.readText()).hash)).toMatchObject({ note: 'Secret note', town: '' })
  await user.click(screen.getByRole('checkbox', { name: 'Include my starting town' }))
  await user.click(button('Copy link'))
  expect(readLink(new URL(await navigator.clipboard.readText()).hash)).toMatchObject({ note: 'Secret note', town: 'Pittsburgh, PA' })
})

test('a shared trip is saved beside the trips that are there, and only when asked', async () => {
  store({ current: 'ohio', trips: [ohio] })
  start(`/trips/shared#${writeLink({ ...ohio, stops: ohio.stops.slice(0, 2) })}`)
  expect(await screen.findByRole('link', { name: 'Old House' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'New Gallery' })).toBeTruthy()
  expect(screen.getByText('Visit: 1 h')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull()
  expect(stored().trips).toEqual([ohio])
  await userEvent.click(button('Save to my trips'))
  expect(stored().trips).toHaveLength(2)
  expect(stored().trips[1]).toEqual(ohio)
  expect(address()).toBe(`/trips/${stored().trips[0].id}`)
})

test('opening and sharing a trip sends nothing about it', async () => {
  store({ current: 'ohio', trips: [ohio] })
  const allowed = ['/data/index/museum-list.json', '/data/places/places.json', '/data/programs/directory.json']
  const user = userEvent.setup()
  start('/trips/ohio')
  await screen.findByText('1 a St, Town, OH')
  await user.click(button('Copy link'))
  expect([...new Set(requests)].sort()).toEqual(allowed)
  cleanup()
  requests = []
  start(`/trips/shared#${writeLink({ ...ohio, nights: ['Erie, PA', ''] }, { towns: true, note: true })}`)
  await screen.findByText('1 a St, Town, OH')
  await waitFor(() => expect([...new Set(requests)].sort()).toEqual(allowed))
})

test('a damaged link says so and changes nothing', () => {
  store({ trips: [ohio] })
  start(`/trips/shared#${writeLink(ohio, { towns: true, note: true }).slice(0, -30)}`)
  expect(screen.getByRole('heading', { name: 'This link does not work' })).toBeTruthy()
  expect(stored().trips).toEqual([ohio])
})

test('trips that cannot be read are never overwritten', async () => {
  localStorage.setItem(KEY, '{"version":3}')
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'In my trip: Old House' }))
  expect(screen.getByText(/cannot be read, so nothing was changed/)).toBeTruthy()
  expect(localStorage.getItem(KEY)).toBe('{"version":3}')
  await userEvent.click(screen.getByRole('link', { name: 'Trips' }))
  await userEvent.click(button('Delete them and start again'))
  expect(screen.getByText(/No trips yet/)).toBeTruthy()
})

test('a browser that keeps nothing says so', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'In my trip: Old House' }))
  expect(screen.getByText(/could not save this change/)).toBeTruthy()
  cleanup()
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
  start('/trips')
  expect(screen.getByRole('alert').textContent).toContain('does not let this site keep anything')
})

test('a deleted trip can be brought back', async () => {
  store({ current: 'ohio', trips: [{ ...ohio, id: 'x', name: 'First' }, ohio] })
  start('/trips/ohio')
  await userEvent.click(await screen.findByRole('button', { name: 'Delete trip' }))
  expect(address()).toBe('/trips')
  expect(stored().trips.map(({ name }) => name)).toEqual(['First'])
  await userEvent.click(button('Undo'))
  expect(stored().trips[1]).toEqual(ohio)
})
