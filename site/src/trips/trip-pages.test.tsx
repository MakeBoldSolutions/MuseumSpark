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

test('a trip is planned in four steps, from one link', async () => {
  start('/')
  await userEvent.click(screen.getByRole('link', { name: 'Plan a Trip' }))
  expect(localStorage.getItem(KEY)).toBeNull()
  await userEvent.type(screen.getByRole('combobox', { name: 'Which city do you want to visit?' }), 'Pittsb')
  await userEvent.click(await screen.findByRole('option', { name: 'Pittsburgh, PA' }))
  expect(screen.getByRole('heading', { name: 'Pittsburgh trip' })).toBeTruthy()
  expect(screen.getByRole('link', { current: 'step' }).textContent).toBe('1Where')
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Nights in Pittsburgh, PA' }), '2 nights')
  await userEvent.click(screen.getByRole('link', { name: 'Next: choose museums' }))
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Choose museums' }))
  expect(await screen.findByText('3 museums within 60 miles of Pittsburgh, PA, nearest first')).toBeTruthy()
  await userEvent.click(button('In the trip: Big Museum'))
  await userEvent.click(button('In the trip: Old House'))
  expect(button('In the trip: Old House').textContent).toBe('✓ Day 2')
  await userEvent.click(screen.getByRole('link', { name: 'Next: arrange your days' }))
  expect(within(screen.getByRole('region', { name: 'Day 1 · Pittsburgh, PA' })).getByText('Big Museum')).toBeTruthy()
  await userEvent.click(screen.getByRole('link', { name: 'Next: take it with you' }))
  expect(button('Copy link')).toBeTruthy()
  expect(screen.getByRole('region', { name: 'Day 2 · Pittsburgh, PA' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^Next/ })).toBeNull()
})

test('a museum starts a trip in its own city', async () => {
  files['museums/a.json'] = { ...museums[0], city: 'Erie', state_province: 'Pennsylvania' }
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'Start a trip with: Old House' }))
  expect(await screen.findByRole('heading', { name: 'Erie trip' })).toBeTruthy()
  expect(stored().trips).toMatchObject([{ days: 2, nights: ['Erie, PA', ''], stops: [{ museum_id: 'a', day: 1 }] }])
  expect(screen.getByRole('combobox', { name: 'Nights in Erie, PA' })).toBeTruthy()
  files['museums/a.json'] = museums[0]
})

test('a museum whose city is not known starts a trip that asks for one', async () => {
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'Start a trip with: Old House' }))
  expect(await screen.findByRole('combobox', { name: 'Which city do you want to visit?' })).toBeTruthy()
  expect(stored().trips).toMatchObject([{ name: 'My trip', stops: [{ museum_id: 'a' }] }])
})

test('with one trip a museum goes in it, and it can be undone', async () => {
  store({ trips: [{ ...ohio, stops: [] }] })
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'In Ohio weekend: Old House' }))
  expect(button('In Ohio weekend: Old House').getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Old House is in Ohio weekend.')).toBeTruthy()
  await userEvent.click(button('Undo'))
  expect(stored().trips[0].stops).toEqual([])
})

test('with several trips the visitor says which one', async () => {
  store({ trips: [{ ...ohio, id: 'texas', name: 'Texas' }, { ...ohio, stops: [] }] })
  start('/browse')
  const choice = await screen.findByRole('combobox', { name: 'Add to a trip: Old House' })
  expect(within(choice).getAllByRole('option').map((option) => option.textContent)).toEqual(['✓ In a trip', 'Remove from Texas', 'Add to Ohio weekend', 'Start a new trip'])
  await userEvent.selectOptions(choice, 'Add to Ohio weekend')
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Add to a trip: Old House' }), 'Remove from Texas')
  expect(stored().trips.map((trip) => trip.stops.map((s) => s.museum_id))).toEqual([['b', 'gone'], ['a']])
})

test('every list of museums can add to a trip', async () => {
  files['index/ranking.json'] = { signals: [], museums: {} }
  files['art/artists.json'] = []
  start('/rank')
  expect(await screen.findByRole('button', { name: 'Start a trip with: Big Museum' })).toBeTruthy()
  cleanup()
  start('/search?near=Pittsburgh%2C+PA')
  expect(await screen.findByRole('button', { name: 'Start a trip with: Big Museum' })).toBeTruthy()
})

test('a trip shows its days, directions, hours and removed museums', async () => {
  store({ trips: [ohio] })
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

const west: Trip = { ...ohio, days: 3, nights: ['Pittsburgh, PA', 'Erie, PA', ''], stops: [stop('a', 'Old House', 1), stop('b', 'New Gallery', 3)] }

test('each day starts where the visitor woke up', async () => {
  store({ trips: [west] })
  start('/trips/ohio')
  const second = within(await screen.findByRole('region', { name: 'Day 2 · Pittsburgh, PA to Erie, PA' }))
  expect(await second.findByText('117 miles between the towns, in a straight line')).toBeTruthy()
  expect(second.getByRole('link', { name: 'Directions from Pittsburgh, PA to Erie, PA' }).getAttribute('href')).toContain('destination=Erie')
  expect(second.getByText('No museums on this travel day.')).toBeTruthy()
  const third = within(screen.getByRole('region', { name: 'Day 3 · Erie, PA' }))
  expect((await third.findByRole('link', { name: 'Directions from Erie, PA' })).getAttribute('href')).toContain('destination=New+Gallery')
  expect(third.getByText('Far from this day’s towns: 78 miles from Erie, PA, in a straight line.')).toBeTruthy()
})

test('cities can be added, moved, removed and brought back, and the trip can go home', async () => {
  store({ trips: [west] })
  start('/trips/ohio?step=where')
  await userEvent.type(screen.getByRole('combobox', { name: 'Add another city (optional)' }), 'Easton')
  await userEvent.click(await screen.findByRole('option', { name: 'Easton, PA' }))
  expect(stored().trips[0]).toMatchObject({ days: 4, nights: ['Pittsburgh, PA', 'Erie, PA', 'Easton, PA', ''], stops: [{ day: 1 }, { day: 2 }] })
  const { stops } = stored().trips[0]
  await userEvent.click(button('Remove: Pittsburgh, PA'))
  expect(screen.getByText('Pittsburgh, PA is no longer in the trip. 1 museum has no day now.')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Add another city (optional)' }))
  await userEvent.click(button('Undo'))
  expect(stored().trips[0].stops).toEqual(stops)
  await userEvent.click(button('Remove: Easton, PA'))
  await userEvent.click(screen.getByRole('link', { name: '3Days' }))
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: '1Where' }))
  await userEvent.click(button('Move earlier: Erie, PA'))
  expect(stored().trips[0]).toMatchObject({ nights: ['Erie, PA', 'Pittsburgh, PA', ''], stops: [{ museum_id: 'b', day: 1 }, { museum_id: 'a', day: 2 }] })
  await userEvent.click(button('Back to Pittsburgh, PA'))
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Where the trip ends (optional)' }))
  expect(stored().trips[0].nights.at(-1)).toBe('Pittsburgh, PA')
})

test('museums can be chosen for each city, or by name', async () => {
  store({ trips: [{ ...west, stops: [] }] })
  start('/trips/ohio?step=museums')
  await userEvent.click(await screen.findByRole('button', { name: 'Erie, PA' }))
  expect(await screen.findByText('No museums within 60 miles of Erie, PA. These are the nearest.')).toBeTruthy()
  await userEvent.type(screen.getByRole('searchbox'), 'gallery')
  expect(screen.getByText('1 museum found')).toBeTruthy()
  await userEvent.click(button('In the trip: New Gallery'))
  expect(stored().trips[0].stops).toMatchObject([{ museum_id: 'b', day: 0 }])
  await userEvent.click(screen.getByRole('link', { name: '3Days' }))
  expect(screen.getByText(/1 museum has no day yet/)).toBeTruthy()
})

test('trips from before there were nights are kept, and are the same until a town is chosen', async () => {
  const old = { ...ohio, nights: undefined }
  const text = JSON.stringify({ version: 1, cards: [], trips: [old] })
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
  store({ trips: [ohio] })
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
  store({ trips: [ohio] })
  start('/trips/ohio')
  expect(await screen.findByText('1 Museum Rd, Town, Ohio')).toBeTruthy()
  files['index/museum-list.json'] = { museums }
})

test('a card says where it is good, with the limits, in every trip', async () => {
  store({ trips: [ohio] })
  start('/trips/ohio')
  await userEvent.click(await screen.findByRole('checkbox', { name: 'NARM' }))
  expect(await screen.findByText('Not for members of a museum within 15 miles')).toBeTruthy()
  expect(screen.getByText('Not on the list for NARM, so expect to pay admission.')).toBeTruthy()
  expect(stored().cards).toEqual(['NARM'])
})

test('changes are still there after a reload', async () => {
  store({ trips: [ohio] })
  start('/trips/ohio')
  await userEvent.click(await screen.findByRole('button', { name: 'Move down: Old House' }))
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Day: New Gallery' }), 'Day 2')
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Visit length: New Gallery' }), '2 h')
  await userEvent.click(screen.getByRole('link', { name: '1Where' }))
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
  store({ trips: [ohio] })
  start('/trips/ohio')
  await screen.findByRole('region', { name: 'Day 1' })
  store({ trips: [{ ...ohio, note: 'From the other tab' }] })
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Visit length: New Gallery' }), '45 min')
  expect(stored().trips[0]).toMatchObject({ note: 'From the other tab', stops: [{}, { minutes: 45 }, {}] })
  store({ trips: [] })
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY })) })
  expect(screen.getByRole('heading', { name: 'This trip is not in this browser' })).toBeTruthy()
})

test('a copied link leaves out the note, the town and the cards, and opens the same trip', async () => {
  store({ cards: ['ROAM'], trips: [ohio] })
  const user = userEvent.setup()
  start('/trips/ohio?step=take')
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
  store({ trips: [ohio] })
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
  store({ trips: [ohio] })
  const allowed = ['/data/index/museum-list.json', '/data/places/places.json', '/data/programs/directory.json']
  const user = userEvent.setup()
  start('/trips/ohio?step=take')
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
  await userEvent.click(await screen.findByRole('button', { name: 'Start a trip with: Old House' }))
  expect(screen.getByText(/cannot be read, so nothing was changed/)).toBeTruthy()
  expect(localStorage.getItem(KEY)).toBe('{"version":3}')
  await userEvent.click(screen.getByRole('link', { name: 'Trips' }))
  await userEvent.click(button('Delete them and start again'))
  expect(screen.getByText(/No trips yet/)).toBeTruthy()
})

test('a browser that keeps nothing says so', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'Start a trip with: Old House' }))
  expect(screen.getByText(/could not save this change/)).toBeTruthy()
  cleanup()
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('no', 'SecurityError') })
  start('/trips')
  expect(screen.getByRole('alert').textContent).toContain('does not let this site keep anything')
})

test('a deleted trip can be brought back', async () => {
  store({ trips: [{ ...ohio, id: 'x', name: 'First' }, ohio] })
  start('/trips/ohio')
  await userEvent.click(await screen.findByRole('button', { name: 'Delete trip' }))
  expect(address()).toBe('/trips')
  expect(stored().trips.map(({ name }) => name)).toEqual(['First'])
  await userEvent.click(button('Undo'))
  expect(stored().trips[1]).toEqual(ohio)
})
