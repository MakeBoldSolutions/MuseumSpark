// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import type { Favorite } from './api'
import { safeNext } from './context'

const MEMBERS = 'https://makeboldspark.com/api/members/museumspark'
const lacma = { museum_id: 'usa-ca-lacma', museum_name: 'LACMA', state_province: 'California', city: 'Los Angeles', country: 'USA' }
const barnes = { museum_id: 'usa-pa-barnes', museum_name: 'Barnes Foundation', state_province: 'Pennsylvania', city: 'Philadelphia', country: 'USA' }

/** Stands in for ApiSpark and for the site's own data files. */
let server: { signedIn: boolean; down: boolean; refuse: Record<string, [number, string]>; favorites: Favorite[]; calls: string[]; bodies: unknown[] }

const favorite = (museum: typeof lacma, listed = true): Favorite => ({ museum_id: museum.museum_id, museum_name: museum.museum_name, listed, saved_at: '2026-12-01T00:00:00Z' })
const answer = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  localStorage.clear()
  server = { signedIn: false, down: false, refuse: {}, favorites: [], calls: [], bodies: [] }
  vi.stubGlobal('fetch', async (input: string, options: RequestInit = {}) => {
    const method = options.method ?? 'GET'
    if (!input.startsWith(MEMBERS)) {
      if (input.includes('museum-list.json')) return answer(200, { total_museums: 2, museums: [lacma, barnes] })
      const museum = [lacma, barnes].find((m) => input.endsWith(`${m.museum_id}.json`))
      return museum ? answer(200, museum) : answer(404)
    }
    const path = input.slice(MEMBERS.length)
    server.calls.push(`${method} ${path}`)
    if (options.body) server.bodies.push(JSON.parse(String(options.body)))
    expect(options.credentials).toBe('include')
    if (server.down) throw new TypeError('Failed to fetch')
    const refusal = server.refuse[`${method} ${path}`]
    if (refusal) return answer(refusal[0], { message: refusal[1] })
    if (path === '/auth/login') { server.signedIn = true; return answer(200, {}) }
    if (path === '/auth/register') return answer(202, { message: 'Thank you.' })
    if (path === '/auth/reset') { server.signedIn = false; return answer(204) }
    if (!server.signedIn) return answer(401)
    if (path === '/auth/user') return answer(200, { id: '1', email: 'ana@example.com', firstName: 'Ana', lastName: null, createdAt: '2026-12-01T00:00:00Z' })
    if (path === '/favorites') return answer(200, server.favorites)
    if (path === '/auth/logout' || path === '/account/delete') { server.signedIn = false; return answer(204) }
    if (path.startsWith('/favorites/')) {
      const id = path.slice('/favorites/'.length)
      server.favorites = server.favorites.filter((f) => f.museum_id !== id)
      if (method === 'PUT') server.favorites.unshift(favorite([lacma, barnes].find((m) => m.museum_id === id)!))
    }
    return answer(204)
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function Address() {
  const { pathname, search } = useLocation()
  return <output data-testid="address">{pathname + search}</output>
}
const address = () => screen.getByTestId('address').textContent
const heart = (name: string) => screen.findByRole('button', { name: `Favorite: ${name}` })
const pressed = async (name: string) => (await heart(name)).getAttribute('aria-pressed')

function open(path: string, accounts = true) {
  render(<MemoryRouter initialEntries={[path]}><App accounts={accounts} /><Address /></MemoryRouter>)
  return userEvent.setup()
}

function openSignedIn(path: string, ...favorites: Favorite[]) {
  server.signedIn = true
  server.favorites = favorites
  localStorage.setItem('museumspark.signed-in', '1')
  return open(path)
}

test('without the switch there are no accounts and no requests', async () => {
  localStorage.setItem('museumspark.signed-in', '1')
  open('/museums/usa-ca-lacma', false)
  await screen.findByRole('heading', { name: 'LACMA' })
  expect(screen.queryByRole('button', { name: /Favorite/ })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
  cleanup()
  open('/sign-in', false)
  expect(screen.getByText('404 - Not found')).toBeTruthy()
  expect(server.calls).toEqual([])
})

test('a visitor who never signed in browses without any request to ApiSpark', async () => {
  open('/browse')
  await heart('LACMA')
  cleanup()
  open('/museums/usa-ca-lacma')
  await heart('LACMA')
  expect(server.calls).toEqual([])
})

test('saving while signed out asks for sign-in and returns to the museum', async () => {
  const user = open('/browse')
  await user.click(await heart('LACMA'))
  expect(address()).toBe('/sign-in?next=%2Fmuseums%2Fusa-ca-lacma')
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Password'), 'a fictional passphrase')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await screen.findByRole('heading', { name: 'LACMA' })
  expect(address()).toBe('/museums/usa-ca-lacma')
  await user.click(await heart('LACMA'))
  await waitFor(async () => expect(await pressed('LACMA')).toBe('true'))
  expect(server.favorites.map((f) => f.museum_id)).toEqual(['usa-ca-lacma'])
})

test('a favorite shows in the list, on its page and among the favorites, and can be removed', async () => {
  const user = openSignedIn('/browse', favorite(lacma))
  await waitFor(async () => expect(await pressed('LACMA')).toBe('true'))
  expect(await pressed('Barnes Foundation')).toBe('false')
  await user.click(screen.getByRole('link', { name: 'Favorites' }))
  await user.click(screen.getByRole('link', { name: 'LACMA' }))
  await waitFor(async () => expect(await pressed('LACMA')).toBe('true'))
  await user.click(await heart('LACMA'))
  await user.click(screen.getByRole('link', { name: 'Favorites' }))
  await screen.findByText(/Nothing saved yet/)
  expect(server.favorites).toEqual([])
})

test('a museum that is no longer listed has no link but can be removed', async () => {
  const user = openSignedIn('/favorites', favorite(lacma, false))
  await screen.findByText('(no longer listed)')
  expect(screen.queryByRole('link', { name: 'LACMA' })).toBeNull()
  await user.click(await heart('LACMA'))
  await screen.findByText(/Nothing saved yet/)
})

test('a save that fails goes back to how it was and says why', async () => {
  const user = openSignedIn('/museums/usa-ca-lacma')
  await waitFor(async () => expect((await heart('LACMA')).hasAttribute('disabled')).toBe(false))
  server.refuse['PUT /favorites/usa-ca-lacma'] = [404, 'This museum cannot be saved yet.']
  await user.click(await heart('LACMA'))
  await screen.findByText('LACMA was not saved. This museum cannot be saved yet.')
  expect(await pressed('LACMA')).toBe('false')
})

test('a session that ended is explained, and the next visit makes no request', async () => {
  const user = openSignedIn('/museums/usa-ca-lacma')
  await waitFor(async () => expect((await heart('LACMA')).hasAttribute('disabled')).toBe(false))
  server.signedIn = false
  await user.click(await heart('LACMA'))
  await screen.findByText(/You were signed out/)
  expect(await pressed('LACMA')).toBe('false')
  cleanup()
  server.calls = []
  open('/browse')
  await heart('LACMA')
  expect(server.calls).toEqual([])
})

test('when ApiSpark is down, browsing works and member pages say so and can retry', async () => {
  server.down = true
  const user = openSignedIn('/browse', favorite(lacma))
  await user.click(await heart('LACMA'))
  await screen.findByText(/Saving is unavailable right now/)
  await user.click(screen.getByRole('link', { name: 'Favorites' }))
  await screen.findByRole('heading', { name: 'Accounts are unavailable' })
  server.down = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('link', { name: 'LACMA' })
})

test('a refused sign-in keeps the email that was typed', async () => {
  server.refuse['POST /auth/login'] = [403, 'Your account is waiting for approval. Please try again later.']
  const user = open('/sign-in')
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Password'), 'a fictional passphrase')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/waiting for approval/)
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ana@example.com')
})

test('an account request needs the privacy notice and says that approval follows', async () => {
  const user = open('/request-account')
  await user.type(screen.getByLabelText('First name'), 'Ana')
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Password'), 'a fictional passphrase')
  await user.click(screen.getByRole('button', { name: 'Ask for an account' }))
  expect(server.calls).toEqual([])
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Ask for an account' }))
  await screen.findByText(/An administrator approves each account/)
  expect(server.bodies).toEqual([{ email: 'ana@example.com', password: 'a fictional passphrase', firstName: 'Ana', lastName: '', acceptPrivacy: true }])
})

test('a reset code sets a new password and leads to sign-in', async () => {
  const user = open('/reset-password')
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Reset code'), 'ABCD-EFGH-JKLM-NPQR')
  await user.type(screen.getByLabelText('New password'), 'a brand new passphrase')
  await user.click(screen.getByRole('button', { name: 'Set new password' }))
  await screen.findByText('Your password was changed. Please sign in.')
  expect(address()).toBe('/sign-in')
})

test('a member can change the password and sign out', async () => {
  const user = openSignedIn('/account')
  await user.type(await screen.findByLabelText('Current password'), 'a fictional passphrase')
  await user.type(screen.getByLabelText('New password'), 'a brand new passphrase')
  await user.click(screen.getByRole('button', { name: 'Change password' }))
  await screen.findByText(/Your password was changed/)
  expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('')
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(address()).toBe('/'))
  expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Sign in' })).toBeTruthy()
  expect(localStorage.length).toBe(0)
})

test('deleting the account needs the password and leaves nothing behind', async () => {
  const user = openSignedIn('/account', favorite(lacma))
  await user.type(await screen.findByLabelText('Your password'), 'a fictional passphrase')
  await user.click(screen.getByRole('button', { name: 'Delete my account' }))
  await screen.findByText('Your account was deleted.')
  await waitFor(() => expect(address()).toBe('/'))
  expect(localStorage.length).toBe(0)
})

test('sign-in only returns to pages of this site', () => {
  expect(safeNext('/museums/usa-ca-lacma')).toBe('/museums/usa-ca-lacma')
  for (const next of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) expect(safeNext(next)).toBe('/favorites')
})
