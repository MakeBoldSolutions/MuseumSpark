// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { NOTHING, type Trip } from './trips'

const museum = (museum_id: string, museum_name: string, more = {}) =>
  ({ museum_id, museum_name, city: 'Town', state_province: 'Ohio', street_address: `1 ${museum_id} St`, latitude: 40, longitude: -80, ...more })
const files: Record<string, unknown> = {
  'index/museum-list.json': { generated_at: '2026-12-20T00:00:00Z', museums: [museum('a', 'Old House', { phone: '(412) 555-0100 ext. 12' }), museum('b', 'New Gallery'), museum('c', 'Big Museum')] },
  'programs/directory.json': [],
  'places/places.json': { steps_per_degree: 100, states: { PA: { name: 'Pennsylvania', names: 'Pittsburgh|Erie', lat: [4044, 4213], lon: [-8000, -8008], size: '98' } } },
}
const stop = (museum_id: string, museum_name: string, day: number) => ({ museum_id, museum_name, day, minutes: null })
const trip: Trip = {
  id: 'pa', name: 'PA trip', start: '2026-12-31', days: 3, town: 'Pittsburgh, PA', nights: ['', 'Erie, PA', ''], note: '',
  stops: [stop('a', 'Old House', 1), stop('b', 'New Gallery', 1), stop('c', 'Big Museum', 2)],
}
const store = (...trips: Trip[]) => localStorage.setItem('museumspark.trips', JSON.stringify({ ...NOTHING, trips }))
const on = (date: string) => vi.setSystemTime(new Date(`${date}T09:00:00`))
const start = (path: string) => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /></MemoryRouter>)
const loaded = () => screen.findByText(/^Museum details are from/)

beforeEach(() => {
  // Only the date: everything else waits as usual
  vi.useFakeTimers({ toFake: ['Date'] })
  on('2026-12-31')
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    const body = files[url.replace('/data/', '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 })
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete document.documentElement.dataset.saved
})

test('a trip that is running opens on today', async () => {
  store(trip)
  start('/trips/pa')
  await loaded()
  expect(screen.getByRole('heading', { name: 'Today' })).toBeTruthy()
  const day = screen.getByRole('region', { name: 'Day 1, Thu, Dec 31 · Pittsburgh, PA' })
  expect(within(day).getAllByRole('listitem')).toHaveLength(2)
  expect(within(day).getByText('1 a St, Town, Ohio')).toBeTruthy()
  expect(within(day).getByRole('link', { name: 'Call Old House' }).getAttribute('href')).toBe('tel:4125550100')
  expect(screen.queryByText('Day 2, Fri, Jan 1 · Pittsburgh, PA to Erie, PA', { selector: 'h2' })).toBeNull()
  expect(screen.getByRole('region', { name: 'Tomorrow' }).textContent).toBe('TomorrowDay 2, Fri, Jan 1 · Pittsburgh, PA to Erie, PAFirst stop: Big Museum, 1 c St, Town, Ohio')
  expect(screen.queryByRole('button', { name: 'Delete trip' })).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Whole trip' }))
  expect(screen.getByRole('heading', { name: 'Arrange your days' })).toBe(document.activeElement)
  fireEvent.click(screen.getByRole('link', { name: 'Today' }))
  expect(screen.getByRole('heading', { name: 'Today' })).toBe(document.activeElement)
})

test('what is done moves the next stop, and is forgotten the next day', async () => {
  store(trip, { ...trip, id: 'pa2', name: 'Other trip' })
  start('/trips/pa')
  await loaded()
  const next = () => screen.getByText(/^Next:|^Everything/).textContent
  expect(next()).toBe('Next: Old House')
  fireEvent.click(screen.getByRole('button', { name: 'Done: Old House' }))
  expect(next()).toBe('Next: New Gallery')
  expect(screen.getByRole('button', { name: 'Done: Old House' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Done: New Gallery' }))
  expect(next()).toBe('Everything for today is done.')
  fireEvent.click(screen.getByRole('button', { name: 'Done: Old House' }))
  expect(next()).toBe('Next: Old House')
  cleanup()
  start('/trips/pa2')
  await loaded()
  expect(screen.getByRole('button', { name: 'Done: New Gallery' }).getAttribute('aria-pressed')).toBe('false')
  on('2027-01-01')
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  expect(next()).toBe('Next: Big Museum')
  on('2026-12-31')
  fireEvent.click(screen.getByRole('button', { name: 'Done: Big Museum' }))
  expect(JSON.parse(localStorage.getItem('museumspark.today')!)).toEqual({ date: '2027-01-01', stops: ['pa2/c'], before: {} })
})

test('the last day, a day without museums, and the days around the trip', async () => {
  store(trip)
  on('2027-01-02')
  start('/trips/pa')
  await loaded()
  expect(screen.getByText('No museums on this day yet.')).toBeTruthy()
  expect(screen.queryByText(/^Next:|^Everything/)).toBeNull()
  expect(screen.getByText('Today is the last day of this trip.')).toBeTruthy()
  for (const date of ['2026-12-30', '2027-01-03']) {
    cleanup()
    on(date)
    // Also from an old link to today
    start('/trips/pa?step=today')
    await loaded()
    expect(screen.getByRole('heading', { name: 'Arrange your days' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Today' })).toBeNull()
  }
})

test('the first page and the list of trips lead to every trip that is running', () => {
  store(trip, { ...trip, id: 'pa2', name: 'Other trip' }, { ...trip, id: 'later', name: 'Later', start: '2027-06-01' }, { ...trip, id: 'open', name: 'Open', start: '' })
  for (const path of ['/', '/trips']) {
    start(path)
    expect(screen.getAllByRole('link', { name: /^Today in/ }).map((link) => link.getAttribute('href'))).toEqual(['/trips/pa?step=today', '/trips/pa2?step=today'])
    cleanup()
  }
  on('2027-02-01')
  start('/')
  expect(screen.queryByRole('link', { name: /^Today in/ })).toBeNull()
})

test('says when there is no signal, when this is the saved copy, and when facts are old', async () => {
  const signal = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  store(trip)
  on('2027-02-01')
  start('/trips/pa')
  expect((await loaded()).textContent).toContain('more than a month ago')
  expect(screen.queryByText(/need a signal/)).toBeNull()
  signal.mockReturnValue(false)
  act(() => { window.dispatchEvent(new Event('offline')) })
  expect(screen.getByText('No signal.').parentElement!.textContent).toContain('Directions, websites of museums and most other pages need a signal.')
  signal.mockReturnValue(true)
  act(() => { window.dispatchEvent(new Event('online')) })
  expect(screen.queryByText(/need a signal/)).toBeNull()
  cleanup()
  document.documentElement.dataset.saved = '2026-12-31T00:00:00Z'
  start('/trips/pa')
  expect(screen.getByText(/this is the copy saved in your browser/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
})

test('the calendar file is offered for a trip with a date', async () => {
  const made: Blob[] = []
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (blob: Blob) => { made.push(blob); return 'blob:x' }, revokeObjectURL: () => undefined }))
  const names: string[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download) })
  store({ ...trip, name: 'PA: art & more' }, { ...trip, id: 'open', start: '' })
  start('/trips/pa?step=take')
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Download for my calendar' }))
  expect(names).toEqual(['PA-art-more.ics'])
  expect(await made[0].text()).toContain('1 a St')
  cleanup()
  start('/trips/open?step=take')
  expect(screen.queryByRole('button', { name: 'Download for my calendar' })).toBeNull()
  expect(screen.getByText(/give it a start date/)).toBeTruthy()
})
