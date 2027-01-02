// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import type { Plan, PlanNote, PlanTrip } from '../members/api'
import { readNotes, type Notes } from './notes'
import { readSaved, type Saved, type Trip } from './trips'

const MEMBERS = 'https://makeboldspark.com/api/members/museumspark'
const museum = (museum_id: string, museum_name: string) => ({ museum_id, museum_name, city: 'Pittsburgh', state_province: 'PA', country: 'USA', latitude: 40.44, longitude: -79.95 })
const museums = [museum('carnegie', 'Carnegie'), museum('warhol', 'Warhol'), museum('frick', 'Frick')]
const trip = (change: Partial<Trip> = {}): Trip => ({
  id: 't1', name: 'Steel', start: '', days: 2, town: '', nights: ['Pittsburgh, PA', ''], note: '',
  stops: museums.slice(0, 2).map(({ museum_id, museum_name }) => ({ museum_id, museum_name, day: 1, minutes: null })), ...change,
})
const note = (id: string, text: string) => ({ id, museum_id: 'carnegie', museum_name: 'Carnegie', kind: 'todo' as const, text })

/** Stands in for ApiSpark, with the rules for versions of its contract. */
let server: {
  plan: Plan; user: string; signedIn: boolean
  /** The next requests that fail, by "METHOD /path": a status, or 0 for no connection. */
  fail: Record<string, number>
  calls: string[]; routes: boolean; down: boolean
}
const serverTrip = (trip: Trip, version = 1, done: string[] = []): PlanTrip => ({
  id: trip.id, version, format: 1, name: trip.name, start_date: trip.start || null, start_town: trip.town, days: trip.nights.map((night_town) => ({ night_town })), note: trip.note,
  stops: trip.stops.map((stop) => ({ type: 'museum', ...stop })), done, updated_at: '2027-01-01T00:00:00Z',
})
const answer = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const plain = (item: object) => JSON.stringify(Object.entries(item).filter(([name]) => name !== 'version' && name !== 'updated_at').sort())

function save<T extends { id: string; version: number }>(list: T[], id: string, body: T, first: boolean): [T[], Response] {
  const now = list.find((item) => item.id === id)
  const next = { ...body, id, version: (now?.version ?? 0) + 1 }
  if (now) {
    if (plain(now) === plain(next)) return [list, answer(200, now)]
    if (now.version !== body.version) return [list, answer(409, now)]
    return [list.map((item) => (item.id === id ? next : item)), answer(200, next)]
  }
  return body.version ? [list, answer(404, { message: 'This was deleted.' })] : [first ? [next, ...list] : [...list, next], answer(200, next)]
}

function respond(method: string, path: string, body: never): Response {
  const { plan } = server
  if (path === '/auth/login') { server.signedIn = true; return answer(200, {}) }
  if (!server.signedIn) return answer(401)
  if (path === '/auth/user') return answer(200, { id: server.user, email: 'ana@example.com', firstName: 'Ana', lastName: null, createdAt: '2026-12-01T00:00:00Z' })
  if (path === '/auth/logout' || path === '/account/delete') { server.signedIn = false; return answer(204) }
  if (!path.startsWith('/plan')) return answer(200, [])
  if (!server.routes) return answer(404)
  const [, , kind, id] = path.split('/')
  if (!kind) return answer(200, plan)
  if (kind === 'cards') { plan.cards = (body as { cards: string[] }).cards; return answer(204) }
  if (method === 'POST') {
    const { notes } = body as { notes: PlanNote[] }
    expect(notes.length).toBeLessThanOrEqual(100)
    plan.notes = [...plan.notes, ...notes.filter((note) => !plan.notes.some(({ id }) => id === note.id)).map((note) => ({ ...note, version: 1 }))]
    return answer(200, notes.map(({ id }) => plan.notes.find((note) => note.id === id)))
  }
  const list = kind as 'trips' | 'notes'
  if (method === 'DELETE') { plan[list] = (plan[list] as PlanTrip[]).filter((item) => item.id !== id) as never; return answer(204) }
  const [next, response] = save(plan[list] as PlanTrip[], id, { ...(body as PlanTrip), ...(list === 'trips' && { updated_at: '' }) }, list === 'trips')
  plan[list] = next as never
  return response
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  server = { plan: { trips: [], notes: [], cards: [] }, user: '1', signedIn: false, fail: {}, calls: [], routes: true, down: false }
  vi.stubGlobal('fetch', async (input: string, options: RequestInit = {}) => {
    const method = options.method ?? 'GET'
    if (!input.startsWith(MEMBERS)) return input.includes('.json') ? answer(200, { generated_at: '2027-01-01', total_museums: 3, museums, places: [] }) : answer(404)
    const path = input.slice(MEMBERS.length)
    server.calls.push(`${method} ${path}`)
    if (server.down) throw new TypeError('Failed to fetch')
    const failure = server.fail[`${method} ${path}`]
    if (failure !== undefined) {
      if (!failure) throw new TypeError('Failed to fetch')
      return answer(failure, { message: `Refused ${failure}.` })
    }
    return respond(method, path, JSON.parse(String(options.body ?? 'null')) as never)
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const keep = (trips: Trip[], notes: Partial<Notes> = {}, cards: string[] = []) => {
  localStorage.setItem('museumspark.trips', JSON.stringify({ version: 2, cards, trips } satisfies Saved))
  localStorage.setItem('museumspark.notes', JSON.stringify({ version: 1, notes: [], done: {}, ...notes }))
}
const inBrowser = () => ({ trips: readSaved(localStorage.getItem('museumspark.trips'))!, notes: readNotes(localStorage.getItem('museumspark.notes'))! })
const copy = () => localStorage.getItem('museumspark.account-copy')
const signedIn = () => { server.signedIn = true; localStorage.setItem('museumspark.signed-in', '1') }
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App accounts /></MemoryRouter>)
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const changes = () => server.calls.filter((call) => !call.startsWith('GET') && call.includes('/plan'))

test('a visitor who never signed in causes no request, and keeps trips in the browser', async () => {
  keep([trip()])
  sessionStorage.setItem('museumspark.draft.new.carnegie', JSON.stringify({ kind: 'see', text: 'Half a note' }))
  open('/trips/t1?step=where')
  await userEvent.click(await button('Remove: Pittsburgh, PA'))
  expect(inBrowser().trips.trips[0].nights).toEqual(['', ''])
  expect(screen.getByText(/Saved as you go, in this browser only/)).toBeTruthy()
  expect(sessionStorage.getItem('museumspark.draft.new.carnegie')).toContain('Half')
  expect(server.calls).toEqual([])
})

test('a change is saved in the account with its version, and a copy is kept to read', async () => {
  signedIn()
  server.plan = { trips: [serverTrip(trip(), 4, ['n1'])], notes: [{ ...note('n1', 'Book tickets'), version: 2 }], cards: [] }
  open('/trips/t1?step=days')
  const tick = await screen.findByRole('checkbox', { name: /Book tickets/ })
  expect((tick as HTMLInputElement).checked).toBe(true)
  await userEvent.click(tick)
  await screen.findByText(/Saving…/)
  await screen.findByText(/Saved in your account/)
  expect(server.plan.trips[0]).toMatchObject({ version: 5, done: [] })
  await userEvent.click(await button('Remove: Warhol'))
  await waitFor(() => expect(server.plan.trips[0].stops).toHaveLength(1))
  expect(server.plan.trips[0].version).toBe(6)
  expect(copy()).toContain('Carnegie')
  expect(copy()).not.toContain('Warhol')
  expect(localStorage.getItem('museumspark.trips')).toBeNull()
  // Undo
  await userEvent.click(await button('Undo'))
  await waitFor(() => expect(server.plan.trips[0].stops.map(({ museum_id }) => museum_id)).toEqual(['carnegie', 'warhol']))
})

test('a change to the plan is made again on a version that another device saved', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip())]
  open('/trips/t1?step=days')
  await button('Remove: Warhol')
  const frick = museums[2]
  server.plan.trips = [serverTrip(trip({ name: 'From the phone', stops: [...trip().stops, { museum_id: frick.museum_id, museum_name: frick.museum_name, day: 2, minutes: 60 }] }), 2)]
  await userEvent.click(await button('Remove: Warhol'))
  await screen.findByText('From the phone was also changed somewhere else. Both changes are in it now.')
  expect(server.plan.trips[0]).toMatchObject({ version: 3, name: 'From the phone', stops: [{ museum_id: 'carnegie' }, { museum_id: 'frick' }] })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('From the phone')
  expect(screen.queryByRole('region', { name: /Two versions/ })).toBeNull()
})

test.each([['Use what I have here', 'Mine'], ['Keep the one in my account', 'Theirs']])('for the same text the member chooses: %s', async (choice, result) => {
  signedIn()
  server.plan.trips = [serverTrip(trip({ note: 'Old' }))]
  const page = open('/trips/t1?step=where')
  const field = await screen.findByRole('textbox', { name: 'Note (optional)' })
  server.plan.trips = [serverTrip(trip({ note: 'Theirs' }), 2)]
  await userEvent.clear(field)
  await userEvent.type(field, 'Mine')
  await userEvent.tab()
  await screen.findByRole('region', { name: 'Two versions: Steel' })
  await userEvent.click(await button('Show'))
  expect(document.activeElement?.id).toBe('plan-choices')
  await waitFor(() => expect(screen.getByText(/Saved in your account/)).toBeTruthy())
  expect(server.plan.trips[0].note).toBe('Theirs')
  // The choice is still there after the page is loaded again
  page.unmount()
  open('/trips/t1?step=where')
  const again = within(await screen.findByRole('region', { name: 'Two versions: Steel' }))
  expect(again.getByText('Mine')).toBeTruthy()
  expect(again.getByText('Theirs')).toBeTruthy()
  await userEvent.click(again.getByRole('button', { name: choice }))
  await waitFor(() => expect(server.plan.trips[0].note).toBe(result))
  expect(screen.queryByRole('region', { name: /Two versions/ })).toBeNull()
  await screen.findByText(/Saved in your account/)
  expect(sessionStorage.getItem('museumspark.account-choices')).toBeNull()
})

test('a note that was deleted elsewhere can be put back with what was typed', async () => {
  signedIn()
  server.plan = { trips: [serverTrip(trip())], notes: [{ ...note('n1', 'Old text'), version: 3 }], cards: [] }
  open('/trips/t1?step=days')
  await userEvent.click(await button('Change note: Old text'))
  server.plan.notes = []
  const field = screen.getByRole('textbox', { name: 'Note on Carnegie' })
  await userEvent.type(field, ' and new text')
  await userEvent.click(await button('Save note'))
  const box = within(await screen.findByRole('region', { name: 'Deleted somewhere else: Carnegie' }))
  expect(box.getByText('Old text and new text')).toBeTruthy()
  await userEvent.click(box.getByRole('button', { name: 'Put it back' }))
  await waitFor(() => expect(server.plan.notes).toMatchObject([{ id: 'n1', text: 'Old text and new text', version: 1 }]))
})

test('a change that cannot be saved stays on the page, says so, and is saved later', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip())]
  open('/trips/t1?step=where')
  const field = await screen.findByRole('textbox', { name: 'Note (optional)' }) as HTMLTextAreaElement
  server.fail['PUT /plan/trips/t1'] = 0
  await userEvent.type(field, 'Bring boots')
  const box = await screen.findByRole('region', { name: 'Not saved' })
  expect(box.textContent).toContain('cannot be reached')
  const leave = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(leave)
  expect(leave.defaultPrevented).toBe(true)
  // What is typed now is not lost either
  await userEvent.type(field, ' too')
  await userEvent.tab()
  expect(field.value).toBe('Bring boots too')
  server.fail = {}
  await userEvent.click(await button('Save again'))
  await waitFor(() => expect(server.plan.trips[0].note).toBe('Bring boots'))
  await userEvent.type(field, '!')
  await waitFor(() => expect(server.plan.trips[0].note).toBe('Bring boots too!'))
  expect(screen.queryByRole('region', { name: 'Not saved' })).toBeNull()
})

test('changes that are refused can be undone', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip())]
  server.fail['PUT /plan/trips/t1'] = 400
  open('/trips/t1?step=days')
  await userEvent.click(await button('Remove: Warhol'))
  expect((await screen.findByRole('region', { name: 'Not saved' })).textContent).toContain('Refused 400.')
  await userEvent.click(await button('Undo my last changes'))
  expect(await button('Remove: Warhol')).toBeTruthy()
  expect(server.plan.trips[0].version).toBe(1)
})

test('when the session ends, the last change is saved after signing in again', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip())]
  open('/trips/t1?step=days')
  await button('Remove: Warhol')
  server.signedIn = false
  await userEvent.click(await button('Remove: Warhol'))
  await screen.findByText(/You were signed out, so your last changes are not saved yet/)
  expect(copy()).toBeNull()
  expect(screen.queryByText('Steel')).toBeNull()
  await userEvent.click(screen.getAllByRole('link', { name: 'Sign in' })[0])
  await userEvent.type(await screen.findByLabelText('Email'), 'ana@example.com')
  await userEvent.type(screen.getByLabelText('Password'), 'a long password')
  await userEvent.click(await button('Sign in'))
  await waitFor(() => expect(server.plan.trips[0].stops).toHaveLength(1))
})

test('moving asks first, takes everything, and twice makes no second one', async () => {
  signedIn()
  const notes = Array.from({ length: 230 }, (_, n) => note(`n${n}`, `Note ${n}`))
  keep([trip({ id: 't2', name: 'Second' }), trip({ stops: [{ museum_id: 'not-known', museum_name: 'Unknown', day: 2, minutes: 45 }] })], { notes, done: { t1: ['n3'] } }, ['NARM'])
  server.plan.cards = ['ROAM']
  open('/trips')
  const box = await screen.findByRole('region', { name: 'Trips and notes in this browser' })
  expect(box.textContent).toContain('2 trips, 230 notes and the membership cards you chose')
  expect(changes()).toEqual([])
  // It stops halfway
  server.fail['PUT /plan/trips/t2'] = 0
  await userEvent.click(await button('Move to my account'))
  await screen.findByText(/1 trip and 230 notes moved to your account.*still in this browser/)
  expect(inBrowser()).toMatchObject({ trips: { cards: ['NARM'], trips: [{ id: 't2' }] }, notes: { notes: [], done: {} } })
  server.fail = {}
  await userEvent.click(await button('Move to my account'))
  await screen.findByText('1 trip moved to your account.')
  expect(inBrowser().trips).toEqual({ version: 2, cards: [], trips: [] })
  expect(server.plan.trips.map(({ id }) => id)).toEqual(['t2', 't1'])
  expect(server.plan.trips[1]).toEqual({ ...serverTrip(trip({ stops: [{ museum_id: 'not-known', museum_name: 'Unknown', day: 2, minutes: 45 }] }), 1, ['n3']), updated_at: '' })
  expect(server.plan.notes.map(({ text }) => text)).toEqual(notes.map(({ text }) => text))
  expect(server.plan.cards).toEqual(['ROAM', 'NARM'])
  expect(screen.queryByRole('region', { name: 'Trips and notes in this browser' })).toBeNull()
  expect(await screen.findByRole('link', { name: 'Second' })).toBeTruthy()
})

test('what is in the account with other content stays in both places', async () => {
  signedIn()
  keep([trip()], { notes: [note('n1', 'In the browser')] })
  server.plan = { trips: [serverTrip(trip({ name: 'Changed since' }), 3)], notes: [{ ...note('n1', 'In the account'), version: 2 }], cards: [] }
  open('/trips')
  await userEvent.click(await button('Move to my account'))
  await screen.findByText(/2 are in your account already with other content/)
  expect(server.plan.trips[0].name).toBe('Changed since')
  expect(inBrowser()).toMatchObject({ trips: { trips: [{ name: 'Steel' }] }, notes: { notes: [{ text: 'In the browser' }] } })
  expect(screen.queryByRole('button', { name: 'No, leave them here' })).toBeNull()
})

test('what stays in the browser is not asked about again, and shows after signing out', async () => {
  signedIn()
  keep([trip()])
  server.plan.trips = [serverTrip(trip({ id: 'a1', name: 'In the account' }))]
  localStorage.setItem('museumspark.today', JSON.stringify({ date: '2027-01-01', stops: ['a1/warhol', 't1/warhol'] }))
  const page = open('/trips')
  expect(await screen.findByRole('link', { name: 'In the account' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Steel' })).toBeNull()
  await userEvent.click(await button('No, leave them here'))
  expect(screen.getByRole('region', { name: 'Trips and notes in this browser' }).textContent).toContain('also has 1 trip')
  page.unmount()
  open('/account')
  await userEvent.click(await button('Sign out'))
  await waitFor(() => expect(copy()).toBeNull())
  expect(Object.keys(sessionStorage)).toEqual([])
  for (const value of Object.values({ ...localStorage })) expect(value).not.toMatch(/a1|In the account/)
  expect(inBrowser().trips.trips).toHaveLength(1)
  cleanup()
  open('/trips')
  expect(await screen.findByRole('link', { name: 'Steel' })).toBeTruthy()
})

test('without a signal the trips of the account can be read and not changed', async () => {
  signedIn()
  keep([trip({ id: 'b1', name: 'In the browser' })])
  server.plan.trips = [serverTrip(trip())]
  const page = open('/trips')
  await screen.findByRole('link', { name: 'Steel' })
  page.unmount()
  server.down = true
  open('/trips/t1?step=days')
  expect((await screen.findByRole('region', { name: 'Account' })).textContent).toContain('You can read them, but not change them')
  await userEvent.click(await button('Remove: Warhol'))
  await screen.findByText(/can only be read while it cannot be reached/)
  expect(await button('Remove: Warhol')).toBeTruthy()
  server.down = false
  act(() => { window.dispatchEvent(new Event('online')) })
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Account' })).toBeNull())
  await userEvent.click(await button('Remove: Warhol'))
  await waitFor(() => expect(server.plan.trips[0].stops).toHaveLength(1))
  expect(inBrowser().trips.trips).toHaveLength(1)
})

test.each([['does not have the routes yet', () => { server.routes = false }], ['is down', () => { server.down = true }]])('the trips in the browser work when the server %s', async (_, arrange) => {
  signedIn()
  arrange()
  keep([trip()])
  open('/trips/t1?step=days')
  await waitFor(() => expect(server.calls.length).toBeGreaterThan(3))
  await userEvent.click(await button('Remove: Warhol'))
  expect(inBrowser().trips.trips[0].stops).toHaveLength(1)
  expect(screen.queryByRole('region', { name: 'Trips and notes in this browser' })).toBeNull()
  expect(changes()).toEqual([])
})

test('a page that is looked at again shows what another device changed', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip())]
  open('/trips')
  await screen.findByRole('link', { name: 'Steel' })
  server.plan.trips = [serverTrip(trip({ name: 'New name' }), 2)]
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await screen.findByRole('link', { name: 'New name' })
  clock.mockRestore()
})

test('a trip from a newer version of the site is not shown and not touched', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip()), { ...serverTrip(trip({ id: 't9', name: 'Future' })), format: 2 }]
  open('/trips')
  expect((await screen.findByRole('region', { name: 'Newer trips' })).textContent).toContain('1 trip was changed with a newer version')
  await userEvent.click(screen.getByRole('link', { name: 'Steel' }))
  await userEvent.click(await button('Remove: Warhol'))
  await waitFor(() => expect(changes()).toEqual(['PUT /plan/trips/t1']))
  expect(server.plan.trips.map(({ id }) => id)).toContain('t9')
})

test('another member on the same browser sees nothing of the first', async () => {
  signedIn()
  server.plan.trips = [serverTrip(trip())]
  const page = open('/trips')
  await screen.findByRole('link', { name: 'Steel' })
  page.unmount()
  // The first session ended, and someone else signed in
  server.user = '2'
  server.plan = { trips: [], notes: [], cards: [] }
  open('/trips')
  await screen.findByText(/No trips in your account yet/)
  expect(copy()).toBeNull()
})
