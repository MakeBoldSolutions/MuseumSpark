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
