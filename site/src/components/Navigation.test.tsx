// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'

const counts = { museums: 1499, website: 1499, position: 1493, membership: 1324, description: 1262, hours: 737, art_museums: 625, art_scored: 229 }
beforeEach(() => vi.stubGlobal('fetch', async (url: string) => (
  url.includes('coverage.json') ? new Response(JSON.stringify({ total: counts, places: { Ohio: counts }, without_page: 522 })) : new Response('', { status: 404 })
)))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const start = (path: string) => render(<MemoryRouter initialEntries={[path]}><App accounts={false} /></MemoryRouter>)
const names = (nav: HTMLElement) => within(nav).getAllByRole('link').map((link) => link.textContent)

test('four sections, and the pages of the current one', async () => {
  start('/')
  expect(names(screen.getByRole('navigation'))).toEqual(['Explore', 'Trips', 'Memberships', 'About'])
  await userEvent.click(screen.getByRole('link', { name: 'About' }))
  const tabs = screen.getByRole('navigation', { name: 'About pages' })
  expect(within(tabs).getByRole('link', { current: 'page' }).textContent).toBe('Overview')
  await userEvent.click(within(tabs).getByRole('link', { name: 'Progress and plans' }))
  expect(within(screen.getByRole('navigation', { name: 'About pages' })).getAllByRole('link', { current: 'page' }).length).toBe(1)
  expect(screen.getByRole('link', { name: 'About' }).getAttribute('aria-current')).toBe('true')
})

test('a museum page belongs to Explore', () => {
  start('/museums/usa-oh-x')
  expect(names(screen.getByRole('navigation', { name: 'Explore pages' }))).toEqual(['Find art', 'My ranking', 'All museums', 'Art Institute'])
})

test('the old progress address shows the plan with current numbers', async () => {
  start('/progress')
  expect(await screen.findByText('396 of 625 still need a score.')).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'How complete the data is' })).getByText('1,262 of 1,499', { exact: false })).toBeTruthy()
  expect(screen.getByText(/522 places in a membership program/)).toBeTruthy()
})
