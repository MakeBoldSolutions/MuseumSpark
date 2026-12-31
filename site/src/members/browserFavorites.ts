/**
 * Favorites of someone who is not signed in. They are kept in this browser only, apart from those of an account. The two are
 * only mixed when the user agrees.
 */
import { Refused } from '../trips/trips'
import type { Favorite, FavoriteArtwork } from './api'

export type SavedMuseum = Omit<Favorite, 'listed'>
export type BrowserFavorites = {
  version: 1
  /** The newest first. */
  museums: SavedMuseum[]
  artworks: FavoriteArtwork[]
  /** Someone signed in and chose to leave these here, so they are not asked again. */
  stay: boolean
}

export const MAX_FAVORITES = 2000
export const NO_FAVORITES: BrowserFavorites = { version: 1, museums: [], artworks: [], stay: false }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, most: number): value is string => typeof value === 'string' && value.length <= most && Boolean(value.trim())
const isTime = (value: unknown): value is string => isText(value, 40) && !Number.isNaN(Date.parse(value))

function readMuseum(value: unknown): SavedMuseum | null {
  if (!isObject(value)) return null
  const { museum_id, museum_name, saved_at } = value
  return isText(museum_id, 200) && /^[a-z0-9-]+$/.test(museum_id) && isText(museum_name, 300) && isTime(saved_at) ? { museum_id, museum_name, saved_at } : null
}

function readArtwork(value: unknown): FavoriteArtwork | null {
  if (!isObject(value)) return null
  const { artwork_id, title, artist, saved_at } = value
  return Number.isSafeInteger(artwork_id) && (artwork_id as number) > 0 && isText(title, 1000) && (artist === null || isText(artist, 1000)) && isTime(saved_at)
    ? { artwork_id: artwork_id as number, title, artist, saved_at } : null
}

/** Null when any part cannot be read. It must then not be overwritten. */
export function readFavorites(value: unknown): BrowserFavorites | null {
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.museums) || !Array.isArray(value.artworks)) return null
  const museums = value.museums.map(readMuseum)
  const artworks = value.artworks.map(readArtwork)
  if (!museums.every((museum) => museum !== null) || !artworks.every((artwork) => artwork !== null)) return null
  if (new Set(museums.map(({ museum_id }) => museum_id)).size < museums.length || new Set(artworks.map(({ artwork_id }) => artwork_id)).size < artworks.length) return null
  return { version: 1, museums, artworks, stay: value.stay === true }
}

export function readStoredFavorites(text: string | null): BrowserFavorites | null {
  if (text === null) return NO_FAVORITES
  try {
    return readFavorites(JSON.parse(text))
  } catch {
    return null
  }
}

const newest = <T extends { saved_at: string }>(list: T[]) => [...list].sort((a, b) => Date.parse(b.saved_at) - Date.parse(a.saved_at))

/** Adds what is not here yet. What is here stays as it is. */
export function addFavorites(saved: BrowserFavorites, { museums, artworks }: Pick<BrowserFavorites, 'museums' | 'artworks'>): BrowserFavorites {
  const newMuseums = museums.filter(({ museum_id }) => !saved.museums.some((other) => other.museum_id === museum_id))
  const newArtworks = artworks.filter(({ artwork_id }) => !saved.artworks.some((other) => other.artwork_id === artwork_id))
  if (!newMuseums.length && !newArtworks.length) return saved
  const next = { ...saved, museums: newest([...newMuseums, ...saved.museums]), artworks: newest([...newArtworks, ...saved.artworks]), stay: false }
  if (countOf(next) > MAX_FAVORITES) throw new Refused(`This site keeps ${MAX_FAVORITES} favorites in a browser at most, so nothing was added.`)
  return next
}

export const removeMuseum = (saved: BrowserFavorites, id: string): BrowserFavorites => ({ ...saved, museums: saved.museums.filter(({ museum_id }) => museum_id !== id) })
export const removeArtwork = (saved: BrowserFavorites, id: number): BrowserFavorites => ({ ...saved, artworks: saved.artworks.filter(({ artwork_id }) => artwork_id !== id) })

export const countOf = ({ museums, artworks }: Pick<BrowserFavorites, 'museums' | 'artworks'>) => museums.length + artworks.length
export const favoriteCount = (count: number) => `${count} ${count === 1 ? 'favorite' : 'favorites'}`
