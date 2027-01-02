// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'

const museum = (museum_id: string, museum_name: string) => ({ museum_id, museum_name, city: 'Town', state_province: 'Ohio' })
const steps = ['None', 'Little', 'Some', 'Good', 'Large', 'Outstanding']
const files: Record<string, unknown> = {
  'index/museum-list.json': { museums: [museum('a', 'Alpha'), museum('b', 'Beta'), museum('c', 'Gamma')] },
  'index/scores.json': {
    scores: [
      { id: 'reputation_level', name: 'Reputation', steps: ['Local', 'Regional', 'National'], known: 1 },
      { id: 'extra_gardens', name: '<b>Gardens</b>', made_by: 'user-1', steps, known: 2 },
    ],
    museums: { a: { extra_gardens: 0 }, c: { extra_gardens: 4, reputation_level: 1 } },
  },
}
let missing = ''
beforeEach(() => {
  missing = ''
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.includes(missing || '\n') ? undefined : files[url.replace('/data/', '')]
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function Address() {
  const { search } = useLocation()
  return <output data-testid="address">{search}</output>
}
const start = (path = '/browse') => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /><Address /></MemoryRouter>)
const address = () => screen.getByTestId('address').textContent
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((row) => within(row).getByRole('link').textContent)

test('choosing a score shows it, sorts by it, and puts museums without one last in both directions', async () => {
  start('/browse?program=narm')
  await userEvent.selectOptions(await screen.findByLabelText('Reciprocal membership'), '')
  await userEvent.selectOptions(await screen.findByLabelText('Find by a score'), 'extra_gardens')
  expect(rows()).toEqual(['Gamma', 'Alpha', 'Beta'])
  expect(address()).toBe('?score=extra_gardens')
  const cells = within(screen.getByRole('table')).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[4].textContent)
  expect(cells).toEqual(['4 · Large', '0 · None', 'Not scored'])
  expect(screen.getByText(/2 museums have this score. Rules by user-1/)).toBeTruthy()
  // What a user wrote is text
  expect(document.querySelector('th b')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: '<b>Gardens</b>' }))
  expect(rows()).toEqual(['Alpha', 'Gamma', 'Beta'])
})

test('a lowest value leaves out what is lower or not scored, also when it is 0', async () => {
  start('/browse?score=extra_gardens&least=0')
  await screen.findByLabelText('At least')
  expect(rows()).toEqual(['Gamma', 'Alpha'])
  await userEvent.selectOptions(screen.getByLabelText('At least'), '3')
  expect([rows(), address()]).toEqual([['Gamma'], '?score=extra_gardens&least=3'])
  await userEvent.selectOptions(screen.getByLabelText('Find by a score'), 'reputation_level')
  expect([rows(), address()]).toEqual([['Gamma', 'Alpha', 'Beta'], '?score=reputation_level'])
  expect(within(screen.getByLabelText('At least')).getByRole('option', { name: 'Regional' })).toBeTruthy()
})

test('a link with a score that is not there any more still opens, and so does the page without the scores', async () => {
  start('/browse?score=extra_gone&least=3')
  await screen.findByLabelText('Find by a score')
  expect(rows()).toHaveLength(3)
  expect(screen.queryByLabelText('At least')).toBeNull()
  cleanup()
  missing = 'scores.json'
  start()
  expect(await screen.findByText(/The scores could not be loaded/)).toBeTruthy()
  expect(rows()).toHaveLength(3)
})
