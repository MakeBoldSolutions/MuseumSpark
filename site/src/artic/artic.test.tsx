// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { ART_INSTITUTE, paragraphs, searchArtworks } from './api'

const MEMBERS = 'https://makeboldspark.com/api/members/museumspark'
const work = (id: number, title: string, extra = {}) => ({ id, title, artist_title: 'Edward Hopper', date_display: '1942', image_id: 'abc', is_on_view: true, gallery_title: 'Gallery 262', thumbnail: { alt_text: 'A diner at night.' }, ...extra })
const nighthawks = work(111628, 'Nighthawks', { description: '<p>One <em>night</em>.</p><img src=x onerror="alert(1)"><p>Two &amp; done.</p>', artwork_type_title: 'Painting' })
const bedroom = work(28560, 'The Bedroom', { is_on_view: false, artist_title: 'Vincent van Gogh' })

let searches: Record<string, unknown>[]
let members: { calls: string[]; bodies: { guide: string; messages: { role: string; content: string }[] }[]; saved: object[]; old: boolean; chat: [number, object] }
let down: boolean
const answer = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status })

beforeEach(() => {
  localStorage.clear()
  searches = []
  down = false
  members = { calls: [], bodies: [], saved: [], old: false, chat: [200, { reply: 'Look at the light.' }] }
  vi.stubGlobal('fetch', async (input: string, options: RequestInit = {}) => {
    const url = new URL(input, 'https://museum.example')
    if (input.startsWith(MEMBERS)) {
      const path = `${options.method ?? 'GET'} ${input.slice(MEMBERS.length)}`
      members.calls.push(path)
      if (path === 'GET /auth/user') return answer(200, { id: '1', email: 'ana@example.com', firstName: 'Ana', lastName: null, createdAt: '' })
      if (path === 'GET /favorites') return answer(200, [])
      if (members.old) return answer(404)
      if (path === 'GET /art/favorites') return answer(200, members.saved)
      if (path.endsWith('/chat')) { members.bodies.push(JSON.parse(String(options.body))); return answer(...members.chat) }
      return answer(204)
    }
    if (url.host !== 'api.artic.edu') return url.pathname.endsWith(`${ART_INSTITUTE}.json`) ? answer(200, { museum_id: ART_INSTITUTE, museum_name: 'Art Institute of Chicago', city: 'Chicago', state_province: 'IL' }) : answer(404)
    if (down) return answer(500)
    if (url.pathname.endsWith('/search')) {
      const search = JSON.parse(url.searchParams.get('params')!)
      searches.push(search)
      return answer(200, search.q === 'zzz' ? { data: [], pagination: { total: 0 } } : { data: [nighthawks, bedroom], pagination: { total: 60 } })
    }
    if (url.searchParams.has('ids')) return answer(200, { data: [bedroom, nighthawks] })
    return url.pathname.endsWith('/111628') ? answer(200, { data: nighthawks }) : answer(404)
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const Address = () => { const { pathname, search } = useLocation(); return <output data-testid="address">{pathname + search}</output> }
const address = () => screen.getByTestId('address').textContent
function open(path: string, signedIn = false, accounts = true) {
  if (signedIn) localStorage.setItem('museumspark.signed-in', '1')
  render(<MemoryRouter initialEntries={[path]}><App accounts={accounts} /><Address /></MemoryRouter>)
  return userEvent.setup()
}

test('searching and filtering ask the museum and stay in the address', async () => {
  const user = open('/art-institute')
  await screen.findByText('60 works with a picture')
  expect(screen.getByRole('link', { name: 'Popular Pieces' })).toBeTruthy()
  await user.type(screen.getByRole('searchbox'), 'night{Enter}')
  await user.selectOptions(screen.getByLabelText('Kind of art'), 'Painting')
  await user.click(screen.getByRole('checkbox', { name: 'On view now' }))
  await waitFor(() => expect(searches.at(-1)).toMatchObject({ q: 'night', page: 1, query: { bool: { filter: [
    { exists: { field: 'image_id' } }, { term: { 'artwork_type_title.keyword': 'Painting' } }, { term: { is_on_view: true } },
  ] } } }))
  await user.click(await screen.findByRole('link', { name: 'Next →' }))
  expect(address()).toBe('/art-institute?q=night&type=Painting&onview=1&page=2')
  await user.selectOptions(screen.getByLabelText('Style'), 'Cubism')
  expect(address()).toBe('/art-institute?q=night&type=Painting&onview=1&style=Cubism')
  expect(screen.queryByRole('link', { name: 'Popular Pieces' })).toBeNull()
  expect(members.calls).toEqual([])
})

test('says when nothing is found, and when the museum cannot be reached', async () => {
  open('/art-institute?q=zzz')
  await screen.findByText(/Nothing found/)
  cleanup()
  down = true
  const user = open('/art-institute')
  await screen.findByText('The Art Institute cannot be reached right now.')
  down = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('link', { name: 'Nighthawks' })
})

test('an artwork shows its facts, and only the text of its description', async () => {
  open('/art-institute/111628')
  expect((await screen.findByRole('img', { name: 'A diner at night.' })).getAttribute('src')).toBe('https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg')
  expect(screen.getByText('On view, Gallery 262')).toBeTruthy()
  expect(screen.getByText('One night.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'More by Edward Hopper' }).getAttribute('href')).toBe('/art-institute?artist=Edward+Hopper')
  expect(paragraphs('<p>a</p><script>b</script><p> </p>')).toEqual(['a'])
  expect(paragraphs('Plain')).toEqual(['Plain'])
  for (const wrong of ['/art-institute/5', '/art-institute/abc']) {
    cleanup()
    open(wrong)
    await screen.findByRole('heading', { name: 'Artwork not found' })
  }
})

test('picks keep their order', async () => {
  open('/art-institute/picks/popular-pieces')
  await screen.findByRole('link', { name: 'Nighthawks' })
  expect(screen.getAllByRole('link', { name: /^(Nighthawks|The Bedroom)$/ }).map((link) => link.textContent)).toEqual(['Nighthawks', 'The Bedroom'])
  cleanup()
  open('/art-institute/picks/nothing')
  await screen.findByRole('heading', { name: 'Collection not found' })
})

test('the museum page leads to the collection', async () => {
  open(`/museums/${ART_INSTITUTE}`)
  expect((await screen.findByRole('link', { name: 'Explore the collection' })).getAttribute('href')).toBe('/art-institute')
})

test('no page is offered that the museum cannot give', async () => {
  expect((await searchArtworks({})).pages).toBe(3)
  vi.stubGlobal('fetch', async () => answer(200, { data: [], pagination: { total: 133_000 } }))
  expect((await searchArtworks({})).pages * 24).toBeLessThanOrEqual(10_000)
})

test('a visitor saves an artwork in the browser, but signs in to ask', async () => {
  const user = open('/art-institute/111628')
  expect((await screen.findByRole('region', { name: 'Ask about this work' })).textContent).toMatch(/Sign in to ask/)
  await user.click(screen.getByRole('button', { name: 'Favorite: Nighthawks' }))
  expect(screen.getByRole('button', { name: 'Favorite: Nighthawks' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('region', { name: 'Ask about this work' }).textContent).toMatch(/Sign in to ask/)
  await user.click(screen.getByRole('link', { name: 'Favorites' }))
  expect(screen.getByRole('link', { name: 'Nighthawks' })).toBeTruthy()
  expect(members.calls).toEqual([])
  await user.click(screen.getByRole('link', { name: 'Nighthawks' }))
  await user.click(within(await screen.findByRole('region', { name: 'Ask about this work' })).getByRole('link', { name: 'Sign in' }))
  expect(address()).toBe('/sign-in?next=%2Fart-institute%2F111628')
  cleanup()
  open('/art-institute/111628', false, false)
  await screen.findByRole('heading', { name: 'Nighthawks' })
  expect(screen.queryByRole('region', { name: 'Ask about this work' })).toBeNull()
})

test('a member saves an artwork and finds it among the favorites', async () => {
  const user = open('/art-institute/111628', true)
  const heart = await screen.findByRole('button', { name: 'Favorite: Nighthawks' })
  await waitFor(() => expect(heart.hasAttribute('disabled')).toBe(false))
  await user.click(heart)
  expect(members.calls).toContain('PUT /art/favorites/111628')
  await user.click(screen.getByRole('link', { name: /Favorites/ }))
  await user.click(await screen.findByRole('button', { name: 'Favorite: Nighthawks' }))
  expect(members.calls).toContain('DELETE /art/favorites/111628')
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Nighthawks' })).toBeNull())
})

test('a member asks, and a refused question can be sent again', async () => {
  const user = open('/art-institute/111628', true)
  await user.click(await screen.findByRole('button', { name: 'Why does it matter?' }))
  await screen.findByText('Look at the light.')
  members.chat = [429, { message: 'Please come back tomorrow.' }]
  await user.type(screen.getByLabelText('Your question'), 'And then?{Enter}')
  expect((await screen.findByRole('alert')).textContent).toBe('Please come back tomorrow.')
  expect((screen.getByLabelText('Your question') as HTMLInputElement).value).toBe('And then?')
  members.chat = [200, { reply: 'Then it closed.' }]
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await screen.findByText('Then it closed.')
  expect(members.bodies.at(-1)).toEqual({ guide: 'curator', messages: [
    { role: 'user', content: 'Why does it matter?' }, { role: 'assistant', content: 'Look at the light.' }, { role: 'user', content: 'And then?' },
  ] })
})

test('until the server has artworks, accounts work and saving and asking are not offered', async () => {
  members.old = true
  open('/art-institute/111628', true)
  await screen.findByText('The chat is not available right now.')
  expect(screen.queryByRole('button', { name: 'Favorite: Nighthawks' })).toBeNull()
})
