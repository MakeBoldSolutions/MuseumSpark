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
