import { expect, test } from 'vitest'
import {
  findArtists, findPlaces, formatDistance, isStrong, milesBetween, readArtists, readPlaces, search,
  type ArtistHoldings, type PlacesFile,
} from './search'
import type { MuseumListItem } from './types'

const artists = readArtists([
  ['Q296', 'Claude Monet', 89, 'Claude-Oscar Monet'],
  ['Q40599', 'Édouard Manet', 40],
  ['Q5582', 'Vincent van Gogh', 45],
  ['Q334262', 'Guercino', 20, 'Giovanni Francesco Barbieri'],
  ['Q1', 'Frans Hals', 30],
  ['Q2', 'Dirck Hals', 60],
  ['Q3', 'Jan Halsten', 99],
])
const file: PlacesFile = {
  steps_per_degree: 50,
  states: {
    ME: { name: 'Maine', names: 'Portland', lat: [2183], lon: [-3513], size: '5' },
    OR: { name: 'Oregon', names: 'Portland|Saint Helens', lat: [2276, 2293], lon: [-6134, -6140], size: '83' },
    PA: { name: 'Pennsylvania', names: 'Pittsburgh', lat: [2022], lon: [-4000], size: '7' },
    NY: { name: 'New York', names: 'New York City|York', lat: [2036, 2140], lon: [-3700, -3890], size: '92' },
    DC: { name: 'District of Columbia', names: 'Washington', lat: [1945], lon: [-3852], size: '8' },
    QC: { name: 'Quebec', names: 'Québec', lat: [2341], lon: [-3561], size: '8' },
  },
}
const places = readPlaces(file)
const names = (text: string) => findArtists(artists, text).map((a) => a.name)
const labels = (text: string) => findPlaces(places, text).map((p) => p.label)

test('finds an artist without accents, by surname, by another name or by the start of a word', () => {
  expect(names('monet')).toEqual(['Claude Monet'])
  expect(names('edouard manet')).toEqual(['Édouard Manet'])
  expect(names('Gogh, Vincent')).toEqual(['Vincent van Gogh'])
  expect(names('barbieri')).toEqual(['Guercino'])
  expect(names('van g')).toEqual(['Vincent van Gogh'])
  expect(names('  ')).toEqual([])
  expect(names('Picasso')).toEqual([])
})

test('lists artists with the complete name first, then those in the most museums', () => {
  expect(names('hals')).toEqual(['Dirck Hals', 'Frans Hals', 'Jan Halsten'])
})

test('lists every town with the name, largest first, and understands a state', () => {
  expect(labels('Portland')).toEqual(['Portland, OR', 'Portland, ME'])
  expect(labels('portland me')).toEqual(['Portland, ME'])
  expect(labels('Portland, Maine')).toEqual(['Portland, ME'])
  expect(labels('Washington, D.C.')).toEqual(['Washington, DC'])
  for (const text of ['new york', 'New York, NY', 'New York, New York']) expect(labels(text)).toEqual(['New York City, NY'])
  expect(labels('St. Helens')).toEqual(['Saint Helens, OR'])
  expect(labels('quebec')).toEqual(['Québec, QC'])
  expect(labels('Atlantis')).toEqual([])
})

test('measures and words straight-line distances', () => {
  expect(milesBetween({ lat: 40.44, lon: -79.996 }, { lat: 41.509, lon: -81.612 })).toBeCloseTo(112, 0) // Pittsburgh to Cleveland
  expect(milesBetween({ lat: 1, lon: 179.9 }, { lat: 1, lon: -179.9 })).toBeLessThan(15)
  expect([0.4, 1, 112.4, 2100].map((miles) => formatDistance(miles, 'mi'))).toEqual(['less than 1 mile', '1 mile', '112 miles', '2,100 miles'])
  expect(formatDistance(100, 'km')).toBe('161 km')
})

test('a collection is strong with four paintings or a tenth of all of them', () => {
  expect([isStrong(4, 382), isStrong(3, 382), isStrong(3, 30), isStrong(3, 31)]).toEqual([true, false, true, false])
})

const museum = (id: string, latitude: number | null, more: Partial<MuseumListItem> = {}) =>
  ({ museum_id: id, museum_name: id.toUpperCase(), city: 'X', state_province: 'Pennsylvania', latitude, longitude: latitude && -80, ...more }) as MuseumListItem
const museums = [museum('far', 43), museum('near', 40.5), museum('middle', 41.5), museum('nowhere', null), museum('shut', 40.45, { status: 'closed' }), museum('other', 40.44)]
const holdings: ArtistHoldings = {
  source: 'Wikidata', retrieved_on: '2026-12-28', id: 'Q296', name: 'Claude Monet', paintings: 100,
  holdings: [['far', 30], ['near', 1], ['middle', 5], ['nowhere', 9], ['shut', 20]].map(([museum_id, paintings]) =>
    ({ museum_id: String(museum_id), paintings: Number(paintings), notable: [] })),
}
const from = { lat: 40.44, lon: -80 }
const ids = (found: ReturnType<typeof search>) => found.results.map((r) => r.museum.museum_id)

test('lists owners nearest first, unknown distances last, and leaves out closed museums and non-owners', () => {
  expect(ids(search(museums, { holdings, from }))).toEqual(['near', 'middle', 'far', 'nowhere'])
  expect(ids(search(museums, { holdings }))).toEqual(['far', 'nowhere', 'middle', 'near'])
  expect(ids(search(museums, { from }))).toEqual(['other', 'near', 'middle', 'far', 'nowhere'])
})

test('with strong collections only, says which smaller collection is closer', () => {
  const found = search(museums, { holdings, from, strongOnly: true })
  expect(ids(found)).toEqual(['middle', 'far', 'nowhere'])
  expect(found.closer?.museum.museum_id).toBe('near')
  expect(search(museums, { holdings, from: { lat: 43, lon: -80 }, strongOnly: true }).closer).toBeNull()
})

test('within a distance, leaves out farther and unknown ones, and names the nearest beyond it', () => {
  expect(ids(search(museums, { holdings, from, within: 100 }))).toEqual(['near', 'middle'])
  const none = search(museums, { holdings, from, within: 50, strongOnly: true })
  expect(ids(none)).toEqual([])
  expect(none.closer?.museum.museum_id).toBe('near')
  expect(none.beyond?.museum.museum_id).toBe('middle')
})
