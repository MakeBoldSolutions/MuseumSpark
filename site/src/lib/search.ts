/**
 * Search by artist and distance. Everything here runs in the browser: the visitor's position is never sent or stored.
 */
import type { MuseumListItem } from './types'

export type Point = { lat: number; lon: number }
export type Place = Point & { label: string; size: number; keys: string[] }
export type Artist = { id: string; name: string; museums: number; keys: string[][] }

/** data/art/artists.json: ID, name, number of museums, and other names that the name itself would not find. */
export type ArtistRow = [id: string, name: string, museums: number, ...otherNames: string[]]
export type Work = { id: string; title: string }
/** data/art/artists/<id>.json */
export type ArtistHoldings = {
  source: string
  retrieved_on: string
  id: string
  name: string
  /** Paintings in the whole list. A collection shown at several museums counts once. */
  paintings: number
  holdings: { museum_id: string; paintings: number; notable: Work[]; shared?: boolean }[]
}
/** data/places/places.json, made by scripts/builders/build-places.py. */
export type PlacesFile = {
  steps_per_degree: number
  states: Record<string, { name: string; names: string; lat: number[]; lon: number[]; size: string }>
}

/** Lower case, without accents or punctuation, so that "Québec", "St. Louis" and "Saint Louis" are found either way. */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\bsaint\b/g, 'st')
}

const words = (text: string) => plain(text).split(' ').filter(Boolean)

/** Whether every typed word starts a different word of the name. Only the last one may be unfinished if `whole`. */
function matches(typed: string[], name: string[], whole = false): boolean {
  const left = [...name]
  return typed.every((word, index) => {
    const at = left.findIndex((part) => (whole && index < typed.length - 1 ? part === word : part.startsWith(word)))
    if (at < 0) return false
    left.splice(at, 1)
    return true
  })
}

export function readArtists(rows: ArtistRow[]): Artist[] {
  return rows.map(([id, name, museums, ...others]) => ({ id, name, museums, keys: [name, ...others].map(words) }))
}

/** Artists with a matching name: complete words first, then those in the most museums. */
export function findArtists(artists: Artist[], text: string, limit = 8): Artist[] {
  const typed = words(text)
  if (!typed.length) return []
  const complete = (artist: Artist) => artist.keys.some((key) => typed.every((word) => key.includes(word)))
  return artists
    .filter((artist) => artist.keys.some((key) => matches(typed, key)))
    .map((artist) => ({ artist, first: complete(artist) }))
    .sort((a, b) => Number(b.first) - Number(a.first) || b.artist.museums - a.artist.museums || a.artist.name.localeCompare(b.artist.name))
    .slice(0, limit)
    .map(({ artist }) => artist)
}

export function readPlaces(file: PlacesFile): Place[] {
  return Object.entries(file.states).flatMap(([code, state]) =>
    state.names.split('|').map((name, i) => ({
      label: `${name}, ${code}`,
      lat: state.lat[i] / file.steps_per_degree,
      lon: state.lon[i] / file.steps_per_degree,
      size: Number(state.size[i]),
      keys: [plain(name), plain(code), plain(state.name)],
    })),
  )
}

/** Towns with a matching name, with or without the state: exact names first, then the largest. */
export function findPlaces(places: Place[], text: string, limit = 8): Place[] {
  const typed = plain(text)
  if (!typed) return []
  const rank = ({ keys: [name, code, state] }: Place): number => {
    if (typed === name || typed === `${name} ${code}` || typed === `${name} ${state}`) return 0
    if (name.startsWith(typed) || `${name} ${code}`.startsWith(typed) || `${name} ${state}`.startsWith(typed)) return 1
    // "New York, NY" is New York City.
    if ([code, state].some((end) => typed.endsWith(` ${end}`) && name.startsWith(typed.slice(0, -end.length - 1)))) return 1
    return matches(typed.split(' '), name.split(' '), true) ? 2 : 3
  }
  return places
    .map((place) => ({ place, rank: rank(place) }))
    .filter((found) => found.rank < 3)
    .sort((a, b) => a.rank - b.rank || b.place.size - a.place.size || a.place.label.localeCompare(b.place.label))
    .slice(0, limit)
    .map(({ place }) => place)
}

export const KM_PER_MILE = 1.609344

/** Straight-line distance in miles. */
export function milesBetween(a: Point, b: Point): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lon - a.lon) / 2) ** 2
  return (12742 / KM_PER_MILE) * Math.asin(Math.min(1, Math.sqrt(h)))
}

export type Unit = 'mi' | 'km'

export function formatDistance(miles: number, unit: Unit): string {
  const value = unit === 'km' ? miles * KM_PER_MILE : miles
  const name = unit === 'km' ? 'km' : 'miles'
  // Towns are stored to about a mile, so a smaller distance would look more exact than it is.
  return value < 1 ? `less than 1 ${unit === 'km' ? 'km' : 'mile'}` : `${Math.round(value).toLocaleString('en-US')} ${Math.round(value) === 1 && unit === 'mi' ? 'mile' : name}`
}

export const STRONG_PAINTINGS = 4
export const STRONG_SHARE = 0.1

/** A good place to see an artist. The page explains this rule next to the filter. */
export const isStrong = (paintings: number, inWholeList: number) =>
  paintings >= STRONG_PAINTINGS || paintings >= STRONG_SHARE * inWholeList

export type Result = { museum: MuseumListItem; miles: number | null; paintings: number; notable: Work[]; shared: boolean }

export type Search = {
  holdings?: ArtistHoldings | null
  from?: Point | null
  strongOnly?: boolean
  /** Largest distance in miles. Museums without a position are left out when it is set. */
  within?: number | null
  /** The other filters: name, state, type. */
  keep?: (museum: MuseumListItem) => boolean
}

export type Found = {
  results: Result[]
  /** With strongOnly: the nearest museum that has fewer works and is closer than the first result. */
  closer: Result | null
  /** When nothing is within the largest distance: the nearest museum beyond it. */
  beyond: Result | null
}

export function search(museums: MuseumListItem[], { holdings, from, strongOnly, within, keep = () => true }: Search): Found {
  const owned = new Map(holdings?.holdings.map((holding) => [holding.museum_id, holding]))
  const all: Result[] = []
  for (const museum of museums) {
    const holding = owned.get(museum.museum_id)
    if ((holdings && !holding) || museum.status === 'closed' || !keep(museum)) continue
    const { latitude: lat, longitude: lon } = museum
    all.push({
      museum,
      miles: from && lat != null && lon != null ? milesBetween(from, { lat, lon }) : null,
      paintings: holding?.paintings ?? 0,
      notable: holding?.notable ?? [],
      shared: Boolean(holding?.shared),
    })
  }
  all.sort((a, b) =>
    (from ? (a.miles ?? Infinity) - (b.miles ?? Infinity) || 0 : b.paintings - a.paintings) ||
    a.museum.museum_name.localeCompare(b.museum.museum_name))

  const strong = (result: Result) => !holdings || !strongOnly || isStrong(result.paintings, holdings.paintings)
  const near = (result: Result) => !from || !within || (result.miles != null && result.miles <= within)
  const results = all.filter((result) => strong(result) && near(result))
  const weak = from ? all.find((result) => !strong(result) && result.miles != null && near(result)) : undefined
  return {
    results,
    closer: weak && (!results.length || weak.miles! < (results[0].miles ?? Infinity)) ? weak : null,
    beyond: results.length ? null : all.find((result) => strong(result) && result.miles != null && !near(result)) ?? null,
  }
}
