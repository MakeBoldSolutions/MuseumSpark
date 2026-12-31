import { expect, test } from 'vitest'
import {
  addCity, addStop, addTrip, cityEarlier, daysOf, directions, endOf, MAX, move, newTrip, NOTHING, openDay, readLink, readSaved, readTrip, Refused, removeCity, removeTrip,
  restorePlan, route, setNights, staysOf, summary, townsOf, visits, writeLink, type Saved, type Trip,
} from './trips'

const stop = (museum_id: string, day = 0, minutes: number | null = null) => ({ museum_id, museum_name: `Museum ${museum_id}`, day, minutes })
const trip = (changes: Partial<Trip> = {}): Trip => ({ id: 't', name: 'Été à Montréal', start: '2027-02-27', days: 2, town: 'Pittsburgh, PA', nights: ['', 'Erie, PA'], note: 'Call Ana', stops: [stop('a', 1, 90), stop('b', 1), stop('c', 2, 60), stop('d')], ...changes })
const plan = ({ stops }: Trip) => stops.map(({ museum_id, day }) => `${museum_id}${day}`).join(' ')

test('a link has the same stops, days, order and visit lengths', () => {
  const read = readLink(`#${writeLink(trip(), { towns: true, note: true })}`)
  expect(read).toEqual({ ...trip(), id: read?.id })
  expect(read?.id).not.toBe('t')
})

test('the note and the towns are in a link only when asked, each on its own', () => {
  expect(readLink(writeLink(trip()))).toMatchObject({ town: '', nights: ['', ''], note: '', name: 'Été à Montréal' })
  expect(readLink(writeLink(trip(), { towns: true }))).toMatchObject({ town: 'Pittsburgh, PA', nights: ['', 'Erie, PA'], note: '' })
  expect(readLink(writeLink(trip(), { note: true }))).toMatchObject({ town: '', nights: ['', ''], note: 'Call Ana' })
})

test('a damaged link is refused', () => {
  const link = writeLink(trip(), { towns: true, note: true })
  for (const damaged of ['', '#', 'x', link.slice(0, -20), link.slice(5), `${link}!`]) expect(readLink(damaged)).toBeNull()
})

test('a trip that makes no sense is refused as a whole', () => {
  expect(readTrip(trip())).toEqual(trip())
  const wrong = [
    { stops: [stop('a'), stop('a')] }, { stops: [stop('a', 3)] }, { stops: [stop('../a')] }, { stops: [stop('a', 1, -5)] }, { start: '2027-02-30' },
    { days: 1.5 }, { nights: 'Erie, PA' }, { nights: ['', '', ''] }, { nights: [1] }, { days: MAX.days + 1 }, { name: ' ' }, { name: 'x'.repeat(MAX.name + 1) }, { stops: Array.from({ length: MAX.stops + 1 }, (_, n) => stop(`m${n}`)) },
  ]
  for (const changes of wrong) expect(readTrip({ ...trip(), ...changes }), JSON.stringify(changes).slice(0, 60)).toBeNull()
})

test('what another version stored is not read as nothing', () => {
  expect(readSaved(null)).toEqual(NOTHING)
  expect(readSaved('{')).toBeNull()
  expect(readSaved(JSON.stringify({ ...NOTHING, version: 3 }))).toBeNull()
  expect(readSaved(JSON.stringify({ ...NOTHING, trips: [trip(), { id: 'x' }] }))).toBeNull()
})

// Both were made by the first version of this page.
test('trips and links from before there were nights still open', () => {
  const old = { ...trip(), nights: undefined }
  expect(readSaved(JSON.stringify({ version: 1, current: 't', cards: ['NARM'], trips: [old] })))
    .toEqual({ version: 2, cards: ['NARM'], trips: [{ ...old, nights: ['', ''] }] })
  const link = 'eyJ2IjoxLCJuYW1lIjoiT2hpbyIsInN0YXJ0IjoiIiwiZGF5cyI6MiwidG93biI6IkVyaWUsIFBBIiwibm90ZSI6IkhpIiwic3RvcHMiOltbImEiLCJPbGQgSG91c2UiLDIsNjBdXX0'
  expect(readLink(link)).toMatchObject({ name: 'Ohio', days: 2, town: 'Erie, PA', nights: ['', ''], note: 'Hi', stops: [{ museum_id: 'a', museum_name: 'Old House', day: 2, minutes: 60 }] })
})

const towns = (t: Trip) => daysOf(t).map(townsOf)

test('a night without a town is spent where the night before was', () => {
  const west = trip({ days: 5, nights: ['', 'Erie, PA', '', 'Akron, OH', 'Pittsburgh, PA'] })
  expect(towns(west)).toEqual(['Pittsburgh, PA', 'Pittsburgh, PA to Erie, PA', 'Erie, PA', 'Erie, PA to Akron, OH', 'Akron, OH to Pittsburgh, PA', ''])
  expect(route(west)).toBe('Pittsburgh, PA to Erie, PA to Akron, OH to Pittsburgh, PA')
  expect(staysOf(west)).toEqual([{ town: 'Pittsburgh, PA', nights: 1, first: 1 }, { town: 'Erie, PA', nights: 2, first: 2 }, { town: 'Akron, OH', nights: 1, first: 4 }])
  expect(endOf(west)).toBe('Pittsburgh, PA')
  expect(towns(trip({ town: '', nights: ['', 'Erie, PA'] }))).toEqual(['', 'Erie, PA', ''])
})

const saved = (changes: Partial<Trip> = {}) => addTrip(NOTHING, trip({ town: '', nights: [], days: 0, stops: [], name: 'My trip', ...changes }))
const cities = ({ trips: [t] }: Saved) => staysOf(t).map(({ town, nights }) => `${town} ${nights}`)

test('cities and nights make the days, and name a trip without its own name', () => {
  let now = addCity(saved(), 't', 'Erie, PA')
  expect(now.trips[0]).toMatchObject({ name: 'Erie trip', days: 2, nights: ['Erie, PA', ''] })
  now = setNights(now, 't', 0, 0)
  expect(now.trips[0]).toMatchObject({ days: 1, nights: ['Erie, PA'] })
  now = addCity(now, 't', 'Akron, OH')
  expect(now.trips[0]).toMatchObject({ name: 'Erie and Akron trip', days: 3, nights: ['Erie, PA', 'Akron, OH', ''] })
  now = addCity(setNights(now, 't', 0, 2), 't', 'New York City, NY')
  expect(cities(now)).toEqual(['Erie, PA 2', 'Akron, OH 1', 'New York City, NY 1'])
  expect(now.trips[0].name).toBe('Erie to New York City trip')
  expect(cities(cityEarlier(now, 't', 1))).toEqual(['Akron, OH 1', 'Erie, PA 2', 'New York City, NY 1'])
  expect(addCity(saved({ name: 'Birthday' }), 't', 'Erie, PA').trips[0].name).toBe('Birthday')
  const two = addTrip(addCity(saved(), 't', 'Erie, PA'), { ...newTrip('My trip 2'), id: 'u' })
  expect(addCity(two, 'u', 'Erie, PA').trips.map(({ name }) => name)).toEqual(['Erie trip 2', 'Erie trip'])
  expect(() => setNights(now, 't', 0, MAX.days)).toThrow(Refused)
})

test('museums stay with their city, and lose only their day when it goes', () => {
  const now = saved({ days: 5, nights: ['Erie, PA', '', 'Akron, OH', '', 'Pittsburgh, PA'], stops: [stop('a', 1), stop('b', 2), stop('c', 3), stop('d', 5)] })
  const after = (next: Saved) => plan(next.trips[0])
  expect(after(setNights(now, 't', 0, 3))).toBe('a1 b2 c4 d6')
  expect(after(setNights(now, 't', 1, 1))).toBe('a1 b2 c3 d4')
  expect(after(cityEarlier(now, 't', 1))).toBe('c1 d2 a3 b4')
  expect(after(setNights(now, 't', 0, 1))).toBe('a1 c2 d4 b0')
  expect(after(addCity(now, 't', 'Easton, PA'))).toBe('a1 b2 c3 d4')
  expect(after(removeCity(now, 't', 0))).toBe('c1 d3 a0 b0')
  expect(removeCity(now, 't', 0).trips[0].nights).toEqual(['Akron, OH', '', 'Pittsburgh, PA'])
  const last = removeCity(removeCity(now, 't', 0), 't', 0)
  expect(last.trips[0]).toMatchObject({ days: 3, nights: ['', '', 'Pittsburgh, PA'] })
  expect(restorePlan({ ...removeCity(now, 't', 0).trips[0], note: 'New' }, now.trips[0])).toEqual({ ...now.trips[0], note: 'New' })
})

test('a museum goes to the emptiest day of its city', () => {
  const t = trip({ days: 4, nights: ['Erie, PA', '', 'Akron, OH', ''], stops: [stop('a', 1), stop('b', 3)] })
  const [erie, akron] = staysOf(t)
  expect([openDay(t, erie), openDay(t, akron), openDay(t)]).toEqual([2, 4, 0])
})

test('a trip without nights says nothing about towns', () => {
  const plain = trip({ nights: ['', ''] })
  expect(towns(plain)).toEqual(['', '', ''])
  expect(daysOf(plain).map(({ from }) => from)).toEqual(['Pittsburgh, PA', '', ''])
  expect(route(plain)).toBe('')
})

test('moving goes through the days, and stops at both ends', () => {
  let now = trip()
  const step = (id: string, by: 1 | -1) => { now = move(now, id, by) ?? now; return plan(now) }
  expect(step('b', -1)).toBe('b1 a1 c2 d0')
  expect(step('a', 1)).toBe('b1 a2 c2 d0')
  expect(step('d', -1)).toBe('b1 a2 c2 d2')
  expect(step('d', 1)).toBe('b1 a2 c2 d0')
  expect(move(now, 'b', -1)).toBeNull()
  expect(move(now, 'd', 1)).toBeNull()
  expect(step('b', 1)).toBe('b2 a2 c2 d0')
  expect(step('b', -1)).toBe('b1 a2 c2 d0')
  const list = trip({ days: 0, stops: [stop('a'), stop('b')] })
  expect(plan(move(list, 'a', 1)!)).toBe('b0 a0')
  expect(move(list, 'b', 1)).toBeNull()
})

test('another first day moves the dates and no stop', () => {
  const titles = (t: Trip) => daysOf(t).map(({ title }) => title)
  expect(titles(trip())).toEqual(['Day 1, Sat, Feb 27', 'Day 2, Sun, Feb 28', 'No day yet'])
  const later = trip({ start: '2027-02-28' })
  expect(titles(later)).toEqual(['Day 1, Sun, Feb 28', 'Day 2, Mon, Mar 1', 'No day yet'])
  expect(plan(later)).toBe(plan(trip()))
  expect(towns(later)).toEqual(towns(trip()))
  expect(titles(trip({ start: '' }))).toEqual(['Day 1', 'Day 2', 'No day yet'])
  expect(summary(trip())).toBe('4 museums · 2 days · Sat, Feb 27 to Sun, Feb 28')
})

test('visits are added up, and missing ones are named', () => {
  expect(visits(trip().stops)).toBe('2 h 30 min in museums, 2 without a visit length')
  expect(visits([stop('a')])).toBe('')
})

test('the limits are refused, and a museum is in a trip once', () => {
  const full = trip({ stops: Array.from({ length: MAX.stops }, (_, n) => stop(`m${n}`)) })
  expect(() => addStop(addTrip(NOTHING, full), 't', stop('new'))).toThrow(Refused)
  const many = { ...NOTHING, trips: Array.from({ length: MAX.trips }, (_, n) => ({ ...trip(), id: `${n}` })) }
  expect(() => addTrip(many, newTrip('One more'))).toThrow(Refused)
  const one = addTrip(NOTHING, trip())
  expect(addStop(one, 't', stop('a')).trips[0]).toEqual(trip())
  expect(() => addStop(removeTrip(one, 't'), 't', stop('new'))).toThrow('deleted')
})

test('directions name both places', () => {
  const url = new URL(directions('The Frick, 1 E 70th St', 'Pittsburgh, PA'))
  expect(Object.fromEntries(url.searchParams)).toEqual({ api: '1', origin: 'Pittsburgh, PA', destination: 'The Frick, 1 E 70th St' })
  expect(directions('X')).not.toContain('origin')
})
