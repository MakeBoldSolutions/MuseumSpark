// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { NO_NOTES, readBackup, writeBackup } from './notes'
import { NOTHING, type Trip } from './trips'
import { addVisits, dateOfDay, inOrder, MAX_VISITS, NO_VISITS, readStoredVisits, removeVisit, setVisit, type Visit, type Visits } from './visits'

const KEY = 'museumspark.visits'
const museum = (museum_id: string, museum_name: string, longitude = -80) => ({
  museum_id, museum_name, city: 'Town', state_province: 'Ohio', country: 'USA', street_address: `1 ${museum_id} St`, latitude: 40.44, longitude,
  primary_domain: 'Art', is_scoreable: true, is_scored: true, priority_score: 1,
})
const museums = [museum('a', 'Old House'), museum('b', 'New Gallery', -80.1), museum('c', 'Big Museum', -80.2)]
const files: Record<string, unknown> = {
  'index/museum-list.json': { generated_at: '2026-12-20T00:00:00Z', museums },
  'programs/directory.json': [],
  'places/places.json': { steps_per_degree: 100, states: { PA: { name: 'Pennsylvania', names: 'Pittsburgh', lat: [4044], lon: [-8000], size: '9' } } },
  'index/ranking.json': { signals: [], museums: {} },
  'art/artists.json': [],
  'museums/a.json': museums[0],
}
const visit = (museum_id: string, date = '', museum_name = museum_id.toUpperCase()): Visit => ({ museum_id, museum_name, date, saved_at: '2026-12-01T00:00:00.000Z' })
const store = (...visits: Visit[]) => localStorage.setItem(KEY, JSON.stringify({ version: 1, visits } satisfies Visits))
const stored = () => (JSON.parse(localStorage.getItem(KEY) ?? '{"visits":[]}') as Visits).visits.map(({ museum_id, date }) => [museum_id, date])
const stop = (museum_id: string, museum_name: string, day: number) => ({ museum_id, museum_name, day, minutes: null })
const trip: Trip = {
  id: 'pa', name: 'PA trip', start: '2026-12-31', days: 3, town: '', nights: ['Pittsburgh, PA', '', ''], note: '',
  stops: [stop('a', 'Old House', 1), stop('b', 'New Gallery', 2), stop('gone', 'Closed Place', 3), stop('c', 'Big Museum', 0)],
}
const on = (date: string) => vi.setSystemTime(new Date(`${date}T23:30:00`))

let requests: string[]
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  on('2026-12-31')
  requests = []
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    const body = files[url.replace('/data/', '').replace(/\?.*/, '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404, headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const start = (path: string) => { cleanup(); return render(<MemoryRouter initialEntries={[path]}><App accounts /></MemoryRouter>) }
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const pressed = (element: HTMLElement) => element.getAttribute('aria-pressed') === 'true'

test('one visit for each museum, with a date that can be right', () => {
  const one = setVisit(NO_VISITS, { museum_id: 'a', museum_name: 'A' }, '2026-12-30')
  const two = setVisit(one, { museum_id: 'a', museum_name: 'A' }, '2026-12-31')
  expect(two.visits.map(({ date }) => date)).toEqual(['2026-12-31'])
  expect(setVisit(two, two.visits[0], '2026-12-31')).toBe(two)
  // The date on the device counts, also late in the evening
  expect(() => setVisit(two, two.visits[0], '2027-01-01')).toThrow('in the future')
  for (const date of ['1899-12-31', '2026-02-30', 'soon']) expect(() => setVisit(two, two.visits[0], date)).toThrow()
  expect(removeVisit(two, 'a').visits).toEqual([])
  const full: Visits = { version: 1, visits: Array.from({ length: MAX_VISITS }, (_, n) => visit(`m${n}`)) }
  expect(() => setVisit(full, { museum_id: 'a', museum_name: 'A' })).toThrow('at most')
  expect(setVisit(full, full.visits[5], '2026-01-01').visits).toHaveLength(MAX_VISITS)
  expect(addVisits(one, [visit('a', '2020-01-01'), visit('b')]).visits.map(({ museum_id, date }) => [museum_id, date])).toEqual([['b', ''], ['a', '2026-12-30']])
  expect(inOrder([visit('x'), visit('old', '2001-01-01'), visit('new', '2026-01-01')]).map(({ museum_id }) => museum_id)).toEqual(['new', 'old', 'x'])
  expect([dateOfDay('2026-12-31', 2), dateOfDay('2026-12-31', 0), dateOfDay('', 2)]).toEqual(['2027-01-01', '', ''])
})

test('stored visits that make no sense are not read', () => {
  expect(readStoredVisits(null)).toEqual(NO_VISITS)
  const good = { version: 1, visits: [visit('a', '2026-01-01')] }
  expect(readStoredVisits(JSON.stringify(good))).toEqual(good)
  for (const bad of [{ version: 2, visits: [] }, { version: 1 }, { version: 1, visits: [visit('a'), visit('a')] }, { version: 1, visits: [visit('a', '2026-13-01')] },
    { version: 1, visits: [{ ...visit('a'), museum_name: '' }] }, { version: 1, visits: [null] }, null]) expect(readStoredVisits(JSON.stringify(bad))).toBeNull()
  expect(readStoredVisits('{')).toBeNull()
})

test('a museum is marked on its page without an account, gets a date, and is unmarked and brought back', async () => {
  localStorage.setItem('museumspark.favorites', JSON.stringify({ version: 1, museums: [{ museum_id: 'a', museum_name: 'Old House', saved_at: '2026-12-01T00:00:00Z' }], artworks: [] }))
  start('/museums/a')
  ;(await button('Visited: Old House')).focus()
  await userEvent.keyboard('{Enter}')
  expect(stored()).toEqual([['a', '']])
  const field = screen.getByLabelText(/^Date.*Old House/) as HTMLInputElement
  // A year while it is being typed is not kept
  fireEvent.change(field, { target: { value: '0202-12-30' } })
  expect(stored()).toEqual([['a', '']])
  fireEvent.change(field, { target: { value: '2026-12-30' } })
  expect(stored()).toEqual([['a', '2026-12-30']])
  fireEvent.change(field, { target: { value: '2027-01-01' } })
  fireEvent.blur(field)
  expect(screen.getByText('A visit cannot be in the future. The date was not changed.').getAttribute('role')).toBe('alert')
  expect(field.value).toBe('2026-12-30')
  start('/museums/a')
  expect(pressed(await button('Visited: Old House'))).toBe(true)
  await userEvent.click(await button('Visited: Old House'))
  expect(stored()).toEqual([])
  expect(pressed(await button('Favorite: Old House'))).toBe(true)
  await userEvent.click(await button('Undo'))
  expect(stored()).toEqual([['a', '2026-12-30']])
  const again = screen.getByLabelText(/^Date.*Old House/)
  fireEvent.change(again, { target: { value: '' } })
  expect(stored()).toEqual([['a', '2026-12-30']])
  fireEvent.blur(again)
  expect(stored()).toEqual([['a', '']])
  expect(requests.filter((url) => url.includes('/api/'))).toEqual([])
})

test('the page with all visits has the last one first, and a museum that is gone has no link', async () => {
  store(visit('b', '', 'New Gallery'), visit('gone', '2026-05-01', 'Closed Place'), visit('a', '2026-06-01', 'Old House'))
  start('/visited')
  await screen.findByText(/no longer listed/)
  const items = within(screen.getByRole('list', { name: 'Visited museums' })).getAllByRole('listitem')
  expect(items.map((item) => item.querySelector('p')!.textContent)).toEqual(['Old HouseTown, Ohio', 'Closed Place (no longer listed)', 'New GalleryTown, Ohio'])
  expect(screen.getByRole('link', { name: 'Old House' }).getAttribute('href')).toBe('/museums/a')
  expect(screen.queryByRole('link', { name: 'Closed Place' })).toBeNull()
  expect(requests.some((url) => url.includes('museums/'))).toBe(false)
  localStorage.setItem(KEY, '{"version":9}')
  start('/visited')
  expect(screen.getByRole('alert').textContent).toContain('cannot be read')
  expect(localStorage.getItem(KEY)).toBe('{"version":9}')
})

test('"Done" marks a visit today, and taking it back removes only what it marked', async () => {
  localStorage.setItem('museumspark.trips', JSON.stringify({ ...NOTHING, trips: [{ ...trip, stops: [stop('a', 'Old House', 1), stop('b', 'New Gallery', 1)] }] }))
  store(visit('b', '2020-05-05', 'New Gallery'))
  start('/trips/pa')
  await screen.findByText(/also marks the museum as visited today/)
  await userEvent.click(await button('Done: Old House'))
  await userEvent.click(await button('Done: New Gallery'))
  expect(stored()).toEqual([['b', '2026-12-31'], ['a', '2026-12-31']])
  // Also after the page is loaded again
  start('/trips/pa')
  await userEvent.click(await button('Done: Old House'))
  await userEvent.click(await button('Done: New Gallery'))
  expect(stored()).toEqual([['b', '2020-05-05']])
  // A visit that was there already, or has another date since, stays
  store(visit('a', '2026-12-31', 'Old House'))
  start('/trips/pa')
  await userEvent.click(await button('Done: Old House'))
  await userEvent.click(await button('Done: Old House'))
  expect(stored()).toEqual([['a', '2026-12-31']])
  await userEvent.click(await button('Done: New Gallery'))
  store(visit('b', '2026-12-29', 'New Gallery'))
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY })) })
  await userEvent.click(await button('Done: New Gallery'))
  expect(stored()).toEqual([['b', '2026-12-29']])
})

test('a trip asks about days that are over, and marks nothing by itself', async () => {
  localStorage.setItem('museumspark.trips', JSON.stringify({ ...NOTHING, trips: [trip, { ...trip, id: 'open', start: '' }] }))
  const asked = () => within(screen.getByRole('region', { name: /^Did you visit/ })).getAllByRole('button').map((each) => each.getAttribute('aria-label'))
  start('/trips/pa?step=days')
  expect(screen.queryByRole('region', { name: /^Did you visit/ })).toBeNull()
  on('2027-01-01')
  start('/trips/pa')
  expect(asked()).toEqual(['Visited: Old House'])
  on('2027-01-03')
  start('/trips/pa')
  expect(asked()).toEqual(['Visited: Old House', 'Visited: New Gallery', 'Visited: Closed Place', 'Visited: Big Museum'])
  expect(localStorage.getItem(KEY)).toBeNull()
  await userEvent.click(await button('Visited: New Gallery'))
  await userEvent.click(await button('Visited: Big Museum'))
  expect(stored()).toEqual([['c', ''], ['b', '2027-01-01']])
  // A mistake can be taken back here
  expect(asked()).toHaveLength(4)
  await userEvent.click(await button('Visited: Big Museum'))
  expect(stored()).toEqual([['b', '2027-01-01']])
  start('/trips/pa')
  expect(asked()).toEqual(['Visited: Old House', 'Visited: Closed Place', 'Visited: Big Museum'])
  start('/trips/open?step=days')
  expect(screen.queryByRole('region', { name: /^Did you visit/ })).toBeNull()
})

test('visited museums say so when choosing, and can be hidden without leaving the trip', async () => {
  localStorage.setItem('museumspark.trips', JSON.stringify({ ...NOTHING, trips: [trip] }))
  store(visit('a', '2026-06-01', 'Old House'), visit('b', '', 'New Gallery'))
  start('/trips/pa?step=museums')
  const link = (name: string) => screen.queryByRole('link', { name })
  await waitFor(() => expect(link('Old House')).toBeTruthy())
  expect(screen.getByText('Visited Jun 1, 2026')).toBeTruthy()
  expect(screen.getByText(/^3 museums within/)).toBeTruthy()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Hide visited' }))
  expect([link('Old House'), link('New Gallery')]).toEqual([null, null])
  expect(link('Big Museum')).toBeTruthy()
  expect(screen.getByRole('checkbox', { name: 'Hide visited (2 museums hidden)' })).toBeTruthy()
  expect(screen.getByText(/^1 museum within/)).toBeTruthy()
  expect(JSON.parse(localStorage.getItem('museumspark.trips')!).trips[0].stops).toHaveLength(4)
  // The same choice on the other pages
  for (const path of ['/browse', '/rank', '/search?near=Pittsburgh, PA']) {
    start(path)
    expect(await screen.findByRole('checkbox', { name: 'Hide visited (2 museums hidden)' })).toBeTruthy()
    await waitFor(() => expect(link('Big Museum')).toBeTruthy())
    expect(link('Old House')).toBeNull()
  }
  await userEvent.click(screen.getByRole('checkbox', { name: /^Hide visited/ }))
  expect(link('Old House')).toBeTruthy()
  await userEvent.click(await button('Visited: Big Museum'))
  expect(stored()).toHaveLength(3)
})

test('the backup has the visits, older ones still work, and restoring changes no date', async () => {
  const visits: Visits = { version: 1, visits: [visit('a', '2026-06-01', 'Old House'), visit('b', '', 'New Gallery')] }
  const text = writeBackup(NO_NOTES, undefined, [], visits)
  expect(readBackup(text)?.visits).toEqual(visits)
  expect(readBackup(JSON.stringify(NO_NOTES))?.visits).toEqual(NO_VISITS)
  expect(readBackup(text.replace('2026-06-01', '2026-06-99'))).toBeNull()
  store(visit('a', '2001-01-01', 'Old House'))
  start('/trips')
  fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [new File([text], 'backup.json')] } })
  await screen.findByText(/1 visit/)
  expect(stored()).toEqual([['b', ''], ['a', '2001-01-01']])
})

test('a browser that keeps nothing says so', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  start('/museums/a')
  await userEvent.click(await button('Visited: Old House'))
  expect(screen.getByText('Your browser does not let this site keep visits, so nothing was saved.')).toBeTruthy()
  vi.restoreAllMocks()
})
