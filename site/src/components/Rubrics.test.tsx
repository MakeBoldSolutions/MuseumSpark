// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App'
import type { Rubric } from '../lib/types'

type File = Omit<Rubric, 'steps'> & { order: number; steps: (Omit<Rubric['steps'][number], 'example'> & { example?: string })[] }
const files = import.meta.glob<File>('../../../data/rubrics/*.json', { eager: true, import: 'default' })
/** The real rules, with one museum as the example everywhere. */
const rubrics: Rubric[] = Object.values(files).sort((a, b) => a.order - b.order)
  .map((rubric) => ({ ...rubric, steps: rubric.steps.map((step) => ({ ...step, example: step.example ? { id: step.example, name: 'Glass House', city: 'Toledo' } : undefined })) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const start = (path: string, ok = true) => {
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(url.endsWith('rubrics/all.json') ? rubrics : {}), { status: ok ? 200 : 500 }))
  render(<MemoryRouter initialEntries={[path]}><App accounts={false} /></MemoryRouter>)
}

test('the page shows the rules of every rubric, with examples', async () => {
  start('/roadmap/scoring')
  for (const { id, about, steps } of rubrics) {
    await screen.findAllByText(steps[0].text, { exact: false })
    const rubric = document.getElementById(id)!
    expect(rubric.textContent).toContain(about[0])
    for (const { text } of steps) expect(rubric.textContent).toContain(text)
    expect((rubric as HTMLDetailsElement).open).toBe(false)
    // Fields are for the scripts, not for visitors
    expect(rubric.textContent).not.toMatch(/_strength|_score/)
  }
  expect(within(document.getElementById('hat_strength')!).getAllByRole('link', { name: 'Glass House', hidden: true })).toHaveLength(6)
})

test('a link opens one rubric and puts the keyboard there', async () => {
  start('/roadmap/scoring#eca_score')
  const text = await screen.findByText(/^Exhibitions$/)
  // The page opens it just after showing it.
  await waitFor(() => expect((document.getElementById('eca_score') as HTMLDetailsElement).open).toBe(true))
  expect((document.getElementById('hat_strength') as HTMLDetailsElement).open).toBe(false)
  expect(document.activeElement).toBe(text.closest('summary') ?? text)
})

test('says when the rules cannot be loaded, and keeps the rest of the page', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  start('/roadmap/scoring', false)
  expect(await screen.findByText(/The rubrics could not be loaded/)).toBeTruthy()
  expect(screen.getByRole('heading', { name: /Priority Score Formula/ })).toBeTruthy()
})

test('rubrics by users have their own heading, and what they wrote is text', async () => {
  const own: Rubric = { id: 'extra_gardens', name: '$& gardens', version: '2027-01-02.2', made_by: 'user-1', in_priority_score: false, about: ['<img src=x> and extra_gardens'], steps: [{ value: 5, name: 'Best', text: 'Many' }] }
  rubrics.push(own)
  start('/roadmap/scoring#extra_gardens')
  const heading = await screen.findByRole('heading', { name: 'Rubrics by users' })
  rubrics.pop()
  const shown = document.getElementById('extra_gardens') as HTMLDetailsElement
  await waitFor(() => expect(shown.open).toBe(true))
  expect(heading.compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(shown.textContent).toContain('<img src=x> and “$& gardens”')
  expect(shown.textContent).toContain('Rules by user-1, from 2027-01-02.')
  expect(shown.querySelector('img')).toBeNull()
})
