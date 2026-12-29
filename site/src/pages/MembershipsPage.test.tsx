// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'

const program = (id: string) => ({ id, name: `${id} name`, url: 'https://example.com/', list_date: '2026', read_on: '2026-12-29', listed: 1580, museums: 1157, only: 700, near_limit: 200 })
const files: Record<string, unknown> = {
  'programs.json': {
    programs: ['NARM', 'ROAM', 'Mod/Co', 'MARP', 'AMRN'].map(program), museums: 1234, places: 1900,
    walker: { url: 'https://example.com/walker', read_on: '2026-12-29', listed: 1276, museums: 1263 },
    changes: [{ date: '2027-01-05', program: 'NARM', what: 'joined', name: 'New House', city: 'Denver', place: 'Colorado' }],
  },
  'directory.json': [
    { name: 'Alameda Museum', city: 'Alameda', place: 'California', programs: { NARM: { miles: 15 } } },
    { id: 'pratt', name: 'Pratt Museum', city: 'Homer', place: 'Alaska', programs: { ROAM: {} } },
    { id: 'aic', name: 'Art Institute of Chicago', city: 'Chicago', place: 'Illinois', programs: {}, walker: true },
  ],
}
beforeEach(() => vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').at(-1)!]))))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const start = (path: string) => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /></MemoryRouter>)

test('the guide explains the programs with current numbers', async () => {
  start('/memberships')
  expect(await screen.findByText(/1,234 museums on this site take part/)).toBeTruthy()
  expect(screen.getByRole('link', { name: /one list of 1,276 museums/ })).toBeTruthy()
  expect(screen.getAllByRole('link', { name: 'See 1,157 museums' })[2].getAttribute('href')).toBe('/browse?program=Mod%2FCo')
})

test('the directory has every place with its limits, and says when only the Walker lists it', async () => {
  start('/memberships/directory')
  expect(await screen.findByText('3 places')).toBeTruthy()
  expect(screen.getByText(/2 places in five reciprocal programs/)).toBeTruthy()
  expect(screen.getByText(/Not for members of a museum within 15 miles/)).toBeTruthy()
  expect(screen.getByText(/no page here yet/)).toBeTruthy()
  expect(screen.getByText(/Only on the Walker’s list/)).toBeTruthy()
  await userEvent.selectOptions(screen.getByLabelText('Program'), 'ROAM')
  expect(screen.getByText('1 place')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Pratt Museum' }).getAttribute('href')).toBe('/museums/pratt')
})

test('the page about the list shows its sources and who joined', async () => {
  start('/memberships/how-the-list-is-made')
  expect(await screen.findByText(/joined NARM/)).toBeTruthy()
  expect(screen.getAllByRole('row').length).toBe(6)
})
