// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { KINDS, NO_NOTES, writeBackup, type Note, type Notes } from './notes'
import { NOTHING, readLink, writeLink, type Trip } from './trips'

const KEY = 'museumspark.notes'
const museum = (museum_id: string, museum_name: string, longitude: number) =>
  ({ museum_id, museum_name, city: 'Town', state_province: 'Ohio', street_address: `1 ${museum_id} St, Town, OH`, latitude: 40, longitude, priority_score: 1 })
const museums = [museum('a', 'Old House', -80.3), museum('b', 'New Gallery', -80.1)]
const files: Record<string, unknown> = {
  'index/museum-list.json': { museums },
  'programs/directory.json': [],
  'places/places.json': { steps_per_degree: 100, states: { PA: { name: 'Pennsylvania', names: 'Pittsburgh', lat: [4044], lon: [-8000], size: '9' } } },
  'museums/a.json': museums[0],
}
const stop = (museum_id: string, museum_name: string, day: number) => ({ museum_id, museum_name, day, minutes: null })
const ohio: Trip = { id: 'ohio', name: 'Ohio', start: '', days: 1, town: '', nights: ['Pittsburgh, PA'], note: '', stops: [stop('b', 'New Gallery', 1), stop('a', 'Old House', 1), stop('gone', 'Closed Place', 1)] }
const later: Trip = { ...ohio, id: 'later', name: 'Later' }
const note = (kind: Note['kind'], museum_id = 'a', museum_name = 'Old House'): Note => ({ id: `${kind}-${museum_id}`, museum_id, museum_name, kind, text: `My ${kind} note on ${museum_id}` })
const five = KINDS.map(({ id }) => note(id))
const store = (notes: Note[], done = {}) => localStorage.setItem(KEY, JSON.stringify({ ...NO_NOTES, notes, done }))
const stored = (): Notes => JSON.parse(localStorage.getItem(KEY)!)

let requests: string[]
beforeEach(() => {
  requests = []
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('museumspark.trips', JSON.stringify({ ...NOTHING, trips: [ohio, later] }))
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
const start = (path: string) => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /></MemoryRouter>)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const again = (path: string) => { cleanup(); return start(path) }

test('a note is written on a museum’s page with the keyboard, then changed, deleted and brought back', async () => {
  start('/museums/a')
  ;(await screen.findByRole('button', { name: 'Add a note: Old House' })).focus()
  await userEvent.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Note on Old House' }))
  expect((screen.getByRole('radio', { name: /^See/ }) as HTMLInputElement).checked).toBe(true)
  await userEvent.keyboard('<b>The stairs</b>')
  await userEvent.click(button('Save note'))
  expect(document.activeElement).toBe(button('Add a note: Old House'))
  expect(within(screen.getByRole('list', { name: 'See: Old House' })).getByText('<b>The stairs</b>')).toBeTruthy()
  await userEvent.click(button('Change note: <b>The stairs</b>'))
  await userEvent.click(screen.getByRole('radio', { name: /^Practical/ }))
  await userEvent.click(button('Save note'))
  expect(stored().notes).toMatchObject([{ museum_id: 'a', museum_name: 'Old House', kind: 'practical', text: '<b>The stairs</b>' }])
  expect(document.activeElement).toBe(button('Change note: <b>The stairs</b>'))
  const before = stored()
  await userEvent.click(button('Delete note: <b>The stairs</b>'))
  expect(stored().notes).toEqual([])
  expect(document.activeElement).toBe(button('Add a note: Old House'))
  await userEvent.click(button('Undo'))
  expect(stored()).toEqual(before)
})

test('each category has its place, in every trip with the museum', async () => {
  store([...five, note('see', 'gone', 'Closed Place')])
  for (const trip of ['ohio', 'later']) {
    again(`/trips/${trip}?step=days`)
    await screen.findByText('1 a St, Town, OH')
    const row = screen.getByRole('link', { name: 'Old House' }).closest('li')!
    const text = row.textContent
    const places = ['1 a St', 'My practical', 'My see', 'My todo', 'My nearby'].map((part) => text.indexOf(part))
    expect(places).toEqual([...places].sort((a, b) => a - b))
    expect(places[0]).toBeGreaterThan(-1)
    expect(text).not.toContain('My memory')
    expect(screen.getByText('My see note on gone')).toBeTruthy()
  }
  await userEvent.click(screen.getByRole('link', { name: '2Museums' }))
  const rows = within(await screen.findByRole('list', { name: 'Museums' })).getAllByRole('link').map((link) => link.textContent)
  expect(rows).toEqual(['Old House', 'New Gallery'])
  expect(screen.getByText(/✎ 5 notes/)).toBeTruthy()
  expect(screen.getByText('My memory note on a')).toBeTruthy()
})

test('one category can be shown, and a new note is never hidden by that', async () => {
  store(five)
  start('/trips/ohio?step=days')
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Show my notes' }), 'Only “To do”')
  expect(screen.queryByText('My see note on a')).toBeNull()
  expect(screen.getByText('My todo note on a')).toBeTruthy()
  await userEvent.click(button('Add a note: New Gallery'))
  await userEvent.keyboard('The garden')
  await userEvent.click(button('Save note'))
  expect(screen.getByText('The garden')).toBeTruthy()
  expect(screen.getByText('My see note on a')).toBeTruthy()
})

test('a to-do is ticked for one trip, and stays when that trip is deleted', async () => {
  store([note('todo'), note('todo', 'b', 'New Gallery')])
  start('/trips/ohio?step=take')
  const list = within(await screen.findByRole('region', { name: 'To do' }))
  expect(list.getAllByRole('checkbox').map((box) => box.closest('label')!.textContent)).toEqual(['New Gallery: My todo note on b', 'Old House: My todo note on a'])
  await userEvent.click(list.getByRole('checkbox', { name: /Old House/ }))
  expect(list.getByText('1 of 2 done for this trip')).toBeTruthy()
  again('/trips/later?step=take')
  expect(await screen.findByText('0 of 2 done for this trip')).toBeTruthy()
  again('/trips/ohio?step=days')
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'My todo note on a' }).checked).toBe(true)
  await userEvent.click(button('Remove: Old House'))
  await userEvent.click(button('Delete trip'))
  expect(stored().notes).toHaveLength(2)
})

test('the notes can be left out of a printed trip', async () => {
  store(five)
  start('/trips/ohio?step=take')
  const printed = () => ['My practical note on a', 'My see note on a', 'My nearby note on a', 'My todo note on a'].filter((text) => !screen.getByText(text).closest('.print\\:hidden'))
  await screen.findByText('1 a St, Town, OH')
  expect(printed()).toHaveLength(4)
  await userEvent.click(screen.getByRole('checkbox', { name: 'Print my museum notes' }))
  expect(printed()).toEqual([])
  await userEvent.click(screen.getByRole('link', { name: '3Days' }))
  expect(printed()).toEqual([])
})

test('notes and ticks are not in a link, not in a shared trip, and in no request', async () => {
  store(five, { ohio: ['todo-a'] })
  const user = userEvent.setup()
  start('/trips/ohio?step=take')
  await screen.findByText('1 a St, Town, OH')
  expect(screen.getByText(/Your museum notes are never in the link/)).toBeTruthy()
  await user.click(button('Copy link'))
  const { hash } = new URL(await navigator.clipboard.readText())
  expect(atob(hash.slice(1).replaceAll('-', '+').replaceAll('_', '/'))).not.toMatch(/My |todo/)
  expect(readLink(hash)!.stops).toEqual(ohio.stops)
  const allowed = ['/data/index/museum-list.json', '/data/places/places.json', '/data/programs/directory.json']
  expect([...new Set(requests)].sort()).toEqual(allowed)
  requests = []
  again('/trips')
  await user.click(screen.getByText('5 notes on 1 museum'))
  expect(screen.getByText('My see note on a')).toBeTruthy()
  expect(requests).toEqual([])
  again(`/trips/shared#${writeLink(ohio)}`)
  await screen.findByText('1 a St, Town, OH')
  expect(screen.queryByText(/^My .* note/)).toBeNull()
  expect(screen.queryByRole('button', { name: /note/ })).toBeNull()
})

test('a trip without notes has nothing about them but the button', async () => {
  start('/trips/ohio?step=take')
  await screen.findByText('1 a St, Town, OH')
  expect(screen.queryByText(/notes?\b/i)).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: '3Days' }))
  expect(screen.queryByRole('combobox', { name: 'Show my notes' })).toBeNull()
  expect(localStorage.getItem(KEY)).toBeNull()
})

test('notes on a museum that is gone can be read, changed and deleted', async () => {
  localStorage.removeItem('museumspark.trips')
  store([note('see', 'gone', 'Closed Place')])
  start('/trips')
  await userEvent.click(screen.getByText('1 note on 1 museum'))
  await userEvent.click(button('Change note: My see note on gone'))
  await userEvent.type(screen.getByRole('textbox'), ', twice')
  await userEvent.click(button('Save note'))
  expect(stored().notes[0].text).toBe('My see note on gone, twice')
  await userEvent.click(button(/^Delete note/))
  expect(stored().notes).toEqual([])
})

test('a backup is restored once, and a damaged file changes nothing', async () => {
  store([note('see')])
  start('/trips')
  const input = screen.getByLabelText<HTMLInputElement>('Backup file')
  const choose = (text: string) => fireEvent.change(input, { target: { files: [new File([text], 'notes.json')] } })
  choose(writeBackup({ ...NO_NOTES, notes: five }))
  expect(await screen.findByText('Restored: 4 notes.')).toBeTruthy()
  choose(writeBackup({ ...NO_NOTES, notes: five }))
  expect(await screen.findByText('Everything in this file is already here.')).toBeTruthy()
  const before = localStorage.getItem(KEY)
  choose(writeBackup({ ...NO_NOTES, notes: [note('see', 'b', 'New Gallery')] }).slice(0, -9))
  expect(await screen.findByText(/notes.json is not a backup from this site, or it is damaged/)).toBeTruthy()
  expect(localStorage.getItem(KEY)).toBe(before)
})

test('a note from another tab is kept', async () => {
  store([])
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'Add a note: Old House' }))
  await userEvent.keyboard('From here')
  store([note('see')])
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEY })) })
  expect(screen.getByText('My see note on a')).toBeTruthy()
  await userEvent.click(button('Save note'))
  expect(stored().notes.map(({ text }) => text)).toEqual(['My see note on a', 'From here'])
})

test('notes that cannot be read are never overwritten, and trips still work', async () => {
  localStorage.setItem(KEY, '{"version":2}')
  start('/museums/a')
  expect(await screen.findByText(/Your notes in this browser cannot be read/)).toBeTruthy()
  again('/trips/ohio?step=days')
  expect(screen.getByText(/Your museum notes cannot be read/)).toBeTruthy()
  await userEvent.click(button('Add a note: Old House'))
  await userEvent.keyboard('Kept')
  await userEvent.click(button('Save note'))
  expect(screen.getByText(/saved notes cannot be read, so nothing was changed/)).toBeTruthy()
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Kept')
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Visit length: Old House' }), '1 h')
  expect(localStorage.getItem(KEY)).toBe('{"version":2}')
  again('/trips')
  await userEvent.click(button('Delete the notes and start again'))
  expect(localStorage.getItem(KEY)).toBeNull()
  expect(JSON.parse(localStorage.getItem('museumspark.trips')!).trips).toHaveLength(2)
})

test('a note that could not be saved stays in its field', async () => {
  start('/museums/a')
  await userEvent.click(await screen.findByRole('button', { name: 'Add a note: Old House' }))
  await userEvent.keyboard('Important')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  await userEvent.click(button('Save note'))
  await waitFor(() => expect(screen.getByText(/could not save this change/)).toBeTruthy())
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('Important')
})

test('a museum saved without an account comes first, and is restored from a backup', async () => {
  const favorites = { version: 1 as const, artworks: [], museums: [{ museum_id: 'a', museum_name: 'Old House', saved_at: '2026-12-01T00:00:00Z' }] }
  start('/trips')
  fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [new File([writeBackup({ ...NO_NOTES, notes: [note('see', 'b', 'New Gallery')] }, favorites)], 'backup.json')] } })
  expect(await screen.findByText('Restored: 1 note, 1 favorite.')).toBeTruthy()
  localStorage.removeItem(KEY)
  again('/trips/ohio?step=museums')
  const rows = within(await screen.findByRole('list', { name: 'Museums' })).getAllByRole('link').map((link) => link.textContent)
  expect(rows).toEqual(['Old House', 'New Gallery'])
  expect(screen.getByText(/♥ Saved/)).toBeTruthy()
})

test('the list says that saved museums come first only when there are some', async () => {
  start('/trips/ohio?step=museums')
  expect(await screen.findByText(/of Pittsburgh, PA, nearest first/)).toBeTruthy()
  store([note('see')])
  again('/trips/ohio?step=museums')
  expect(await screen.findByText(/of Pittsburgh, PA, yours first, then the nearest/)).toBeTruthy()
})

test('trips come back from a backup with what was done in them, and a changed trip is left alone', async () => {
  const mine = { ...ohio, name: 'Changed since' }
  localStorage.setItem('museumspark.trips', JSON.stringify({ ...NOTHING, trips: [mine] }))
  start('/trips')
  const text = writeBackup({ ...NO_NOTES, notes: [note('todo')], done: { later: ['todo-a'], ohio: ['todo-a'] } }, undefined, [ohio, later])
  fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [new File([text], 'backup.json')] } })
  expect(await screen.findByText('Restored: 1 trip, 1 note. 1 trip that you changed since was left as it is.')).toBeTruthy()
  expect(JSON.parse(localStorage.getItem('museumspark.trips')!).trips).toEqual([mine, later])
  expect(stored().done).toEqual({ later: ['todo-a'] })
})

test('no backup is offered that would miss a part that cannot be read', () => {
  store([note('see')])
  localStorage.setItem('museumspark.trips', '{"version":9}')
  start('/trips')
  expect(screen.queryByRole('button', { name: 'Download a backup' })).toBeNull()
  expect(button('Restore a backup')).toBeTruthy()
})

test('a note that was not saved is still there after leaving the page, until it is saved or cancelled', async () => {
  start('/trips/ohio?step=days')
  await userEvent.click(button('Add a note: Old House'))
  await userEvent.keyboard('Half a thought')
  await userEvent.click(screen.getByRole('radio', { name: /^Nearby/ }))
  await userEvent.click(screen.getByRole('link', { name: '4Take it' }))
  expect(screen.queryByRole('textbox', { name: 'Note on Old House' })).toBeNull()
  again('/museums/a')
  const field = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Note on Old House' })
  expect(field.value).toBe('Half a thought')
  expect(document.activeElement).not.toBe(field)
  expect(screen.getByText('You did not save this note yet.')).toBeTruthy()
  await userEvent.click(button('Save note'))
  expect(stored().notes).toMatchObject([{ kind: 'nearby', text: 'Half a thought' }])
  await userEvent.click(button('Change note: Half a thought'))
  await userEvent.type(screen.getByRole('textbox'), ', and more')
  again('/museums/a')
  expect((await screen.findByRole<HTMLTextAreaElement>('textbox')).value).toBe('Half a thought, and more')
  await userEvent.click(button('Cancel'))
  expect(screen.getByText('Half a thought')).toBeTruthy()
  expect(sessionStorage.length).toBe(0)
  again('/museums/a')
  await screen.findByRole('button', { name: 'Add a note: Old House' })
  expect(screen.queryByRole('textbox')).toBeNull()
})
