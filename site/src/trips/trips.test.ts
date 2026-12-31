import { expect, test } from 'vitest'
import {
  addStop, addTrip, daysOf, directions, MAX, move, newTrip, NOTHING, readLink, readSaved, readTrip, Refused, removeTrip, setDay, setDays, summary, visits, writeLink,
  type Trip,
} from './trips'

const stop = (museum_id: string, day = 0, minutes: number | null = null) => ({ museum_id, museum_name: `Museum ${museum_id}`, day, minutes })
const trip = (changes: Partial<Trip> = {}): Trip => ({ id: 't', name: 'Été à Montréal', start: '2027-02-27', days: 2, town: 'Pittsburgh, PA', note: 'Call Ana', stops: [stop('a', 1, 90), stop('b', 1), stop('c', 2, 60), stop('d')], ...changes })
const plan = ({ stops }: Trip) => stops.map(({ museum_id, day }) => `${museum_id}${day}`).join(' ')

test('a link has the same stops, days, order and visit lengths', () => {
  const read = readLink(`#${writeLink(trip(), true)}`)
  expect(read).toEqual({ ...trip(), id: read?.id })
  expect(read?.id).not.toBe('t')
})

test('the note and the town are in a link only when asked', () => {
  const read = readLink(writeLink(trip(), false))
  expect(read).toMatchObject({ town: '', note: '', name: 'Été à Montréal' })
})

test('a damaged link is refused', () => {
  const link = writeLink(trip(), true)
  for (const damaged of ['', '#', 'x', link.slice(0, -20), link.slice(5), `${link}!`]) expect(readLink(damaged)).toBeNull()
})

test('a trip that makes no sense is refused as a whole', () => {
  expect(readTrip(trip())).toEqual(trip())
  const wrong = [
    { stops: [stop('a'), stop('a')] }, { stops: [stop('a', 3)] }, { stops: [stop('../a')] }, { stops: [stop('a', 1, -5)] }, { start: '2027-02-30' },
    { days: 1.5 }, { days: MAX.days + 1 }, { name: ' ' }, { name: 'x'.repeat(MAX.name + 1) }, { stops: Array.from({ length: MAX.stops + 1 }, (_, n) => stop(`m${n}`)) },
  ]
  for (const changes of wrong) expect(readTrip({ ...trip(), ...changes }), JSON.stringify(changes).slice(0, 60)).toBeNull()
})

test('what another version stored is not read as nothing', () => {
  expect(readSaved(null)).toEqual(NOTHING)
  expect(readSaved('{')).toBeNull()
  expect(readSaved(JSON.stringify({ ...NOTHING, version: 2 }))).toBeNull()
  expect(readSaved(JSON.stringify({ ...NOTHING, trips: [trip(), { id: 'x' }] }))).toBeNull()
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

test('fewer days lose no museum', () => {
  expect(plan(setDays(trip(), 1))).toBe('a1 b1 c0 d0')
  expect(plan(setDays(trip(), 0))).toBe('a0 b0 c0 d0')
  expect(plan(setDay(trip(), 'a', 2))).toBe('b1 c2 a2 d0')
})

test('another first day moves the dates and no stop', () => {
  const titles = (t: Trip) => daysOf(t).map(({ title }) => title)
  expect(titles(trip())).toEqual(['Day 1, Sat, Feb 27', 'Day 2, Sun, Feb 28', 'No day yet'])
  const later = trip({ start: '2027-02-28' })
  expect(titles(later)).toEqual(['Day 1, Sun, Feb 28', 'Day 2, Mon, Mar 1', 'No day yet'])
  expect(plan(later)).toBe(plan(trip()))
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
  const saved = addTrip(NOTHING, trip())
  expect(addStop(saved, 't', stop('a')).trips[0]).toEqual(trip())
  expect(() => addStop(removeTrip(saved, 't'), 't', stop('new'))).toThrow('deleted')
})

test('directions name both places', () => {
  const url = new URL(directions('The Frick, 1 E 70th St', 'Pittsburgh, PA'))
  expect(Object.fromEntries(url.searchParams)).toEqual({ api: '1', origin: 'Pittsburgh, PA', destination: 'The Frick, 1 E 70th St' })
  expect(directions('X')).not.toContain('origin')
})
