import { expect, test } from 'vitest'
import { NO_NOTES, readBackup, writeBackup } from '../trips/notes'
import { addFavorites, MAX_FAVORITES, NO_FAVORITES, readFavorites, readStoredFavorites, removeArtwork, removeMuseum, type BrowserFavorites } from './browserFavorites'

const museum = (museum_id: string, saved_at = '2026-12-01T00:00:00Z') => ({ museum_id, museum_name: `The ${museum_id}`, saved_at })
const art = { artwork_id: 111628, title: 'Nighthawks', artist: null, saved_at: '2026-12-01T00:00:00Z' }
const some: BrowserFavorites = { version: 1, museums: [museum('b', '2026-12-02T00:00:00Z'), museum('a')], artworks: [art], stay: true }

test('favorites that make no sense are refused as a whole', () => {
  expect(readStoredFavorites(null)).toEqual(NO_FAVORITES)
  expect(readStoredFavorites(JSON.stringify(some))).toEqual(some)
  for (const bad of ['', '{', '[]', '{"version":2,"museums":[],"artworks":[]}', '{"version":1,"museums":[]}']) expect(readStoredFavorites(bad)).toBeNull()
  for (const change of [{ museum_id: '../x' }, { museum_name: ' ' }, { saved_at: 'yesterday' }]) expect(readFavorites({ ...some, museums: [{ ...museum('a'), ...change }] })).toBeNull()
  for (const change of [{ artwork_id: '1' }, { artwork_id: 0 }, { title: '' }, { artist: 1 }]) expect(readFavorites({ ...some, artworks: [{ ...art, ...change }] })).toBeNull()
  expect(readFavorites({ ...some, museums: [museum('a'), museum('a')] })).toBeNull()
})

test('adding keeps the newest first and repeats nothing, and asks again at the next sign-in', () => {
  const next = addFavorites(some, { museums: [museum('c', '2026-12-01T12:00:00Z'), museum('a', '2026-12-09T00:00:00Z')], artworks: [art] })
  expect(next.museums.map(({ museum_id }) => museum_id)).toEqual(['b', 'c', 'a'])
  expect(next.artworks).toHaveLength(1)
  expect(next.stay).toBe(false)
  expect(addFavorites(next, some)).toBe(next)
  expect(removeArtwork(removeMuseum(some, 'b'), 111628)).toMatchObject({ museums: [museum('a')], artworks: [] })
  const full = { ...NO_FAVORITES, museums: Array.from({ length: MAX_FAVORITES }, (_, index) => museum(`m${index}`)) }
  expect(() => addFavorites(full, { museums: [museum('more')], artworks: [] })).toThrow('nothing was added')
})

test('a backup holds favorites, an older one without them still works, and a damaged part refuses all of it', () => {
  const text = writeBackup(NO_NOTES, some)
  expect(readBackup(text)?.favorites).toEqual({ ...some, stay: false })
  expect(readBackup(JSON.stringify(NO_NOTES))).toEqual({ notes: NO_NOTES, favorites: NO_FAVORITES, trips: [], visits: { version: 1, visits: [] } })
  expect(readBackup(text.replace('"museums"', '"other"'))).toBeNull()
  expect(readBackup(text.slice(0, -5))).toBeNull()
})
