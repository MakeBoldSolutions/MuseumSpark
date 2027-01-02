// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const start = (alike: unknown) => {
  const museum = { museum_id: 'usa-oh-x', museum_name: 'Glass House', city: 'Toledo', state_province: 'OH', alike }
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(museum)))
  render(<MemoryRouter initialEntries={['/museums/usa-oh-x']}><App accounts={false} /></MemoryRouter>)
}

test('links to similar museums and says where the list comes from', async () => {
  start([{ id: 'usa-ny-glass', name: 'Museum of Glass', city: 'Corning', place: 'NY' }])
  expect((await screen.findByRole('link', { name: 'Museum of Glass' })).getAttribute('href')).toBe('/museums/usa-ny-glass')
  expect(screen.getByText(/A computer compared our descriptions/)).toBeTruthy()
})

test('has no such part when there is nothing to compare', async () => {
  start([])
  await screen.findByRole('heading', { name: 'Glass House' })
  expect(screen.queryByText('More Like This')).toBeNull()
})

test('says who gave each score, never which user', async () => {
  const museum = {
    museum_id: 'usa-oh-x', museum_name: 'Glass House', city: 'Toledo', state_province: 'OH', primary_domain: 'Art', planner_impressionist_strength: 2, impressionist_strength: 5,
    hat_strength: 1, historical_context_score: 3, user_scores: { hat_strength: 4, reputation_level: 'Regional' },
    user_scores_given: [{ by: 'user-1', on: '2027-01-02', reason: 'Because', source: 'A visit', scores: { hat_strength: 4, reputation_level: 'Regional' } }],
  }
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(museum)))
  render(<MemoryRouter initialEntries={['/museums/usa-oh-x']}><App accounts={false} /></MemoryRouter>)
  const about = async (label: string) => (await screen.findByText(label)).parentElement!.parentElement!.textContent
  expect(await about('Impressionist')).toBe('ImpressionistModest (2 of 5)Scored by the owner of this site')
  expect(await about('Historical Art')).toBe('Historical ArtMajor Scholarly (4 of 5)Scored by a user')
  expect(await about('Reputation')).toBe('ReputationRegionalScored by a user')
  expect(await about('Historical Context')).toBe('Historical ContextIntentional Framing (3 of 5)Scored by AI')
  expect(screen.queryByText('Modern & Contemporary')).toBeNull()
  expect(screen.getByRole('link', { name: 'Historical Art' }).getAttribute('href')).toBe('/roadmap/scoring#hat_strength')
  expect(document.body.textContent).not.toContain('user-1')
})

test('shows scores on rubrics by users, and says what is not scored or older', async () => {
  const museum = {
    museum_id: 'usa-oh-x', museum_name: 'Glass House', city: 'Toledo', state_province: 'OH', primary_domain: 'Art', user_scores: { hat_strength: 4, eca_score: 2 }, older_rules: ['hat_strength'],
    scores_by_users: [
      { id: 'extra_gardens', name: 'Gardens', made_by: 'user-1', score: 0, step: 'None', older: true }, { id: 'extra_cafe', name: 'Café', made_by: 'owner' },
      { id: 'extra_shop', name: 'Shop', made_by: 'user-2', disagree: true },
    ],
  }
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(museum)))
  render(<MemoryRouter initialEntries={['/museums/usa-oh-x']}><App accounts={false} /></MemoryRouter>)
  const line = async (label: string) => (await screen.findByText(label)).closest('p, .mb-4, .space-y-4 > div')!.textContent
  expect(await line('Gardens')).toBe('GardensNone (0 of 5)Scored by a user · Rules by user-1 · Scored with older rules')
  expect(await line('Café')).toBe('Not scored: Café')
  expect(await line('Shop')).toBe('Users disagree, so there is no score yet: Shop')
  expect(screen.getByRole('link', { name: 'Gardens' }).getAttribute('href')).toBe('/roadmap/scoring#extra_gardens')
  expect(await line('Historical Art')).toBe('Historical ArtMajor Scholarly (4 of 5)Scored by a user · Scored with older rules')
  expect(await line('Exhibitions & Curatorial (ECA)')).toBe('Exhibitions & Curatorial (ECA)Competent (2 of 5)Scored by a user')
})

test('says at the top that a museum is closed, and why, but not our own working notes', async () => {
  const open = async (more: object) => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ museum_id: 'usa-oh-x', museum_name: 'Glass House', city: 'Toledo', state_province: 'OH', ...more })))
    render(<MemoryRouter initialEntries={['/museums/usa-oh-x']}><App accounts={false} /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Glass House' })
  }
  await open({ status: 'closed', notes: 'Closed for good in 2020.', website: null })
  expect(screen.getByText('This museum is closed.').parentElement!.textContent).toBe('This museum is closed. Closed for good in 2020.')
  expect(screen.getAllByText(/Closed for good/)).toHaveLength(1)
  expect(screen.queryByText('Official Website')).toBeNull()
  cleanup()
  await open({ status: 'closed', notes: 'CSV: phone from IRS' })
  expect(screen.getByText('This museum is closed.').parentElement!.textContent).toBe('This museum is closed.')
  cleanup()
  await open({ status: 'active', notes: 'Free on Sundays.' })
  expect(screen.queryByText('This museum is closed.')).toBeNull()
  expect(screen.getByText('Free on Sundays.')).toBeTruthy()
})
