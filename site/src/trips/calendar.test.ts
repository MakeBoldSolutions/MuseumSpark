import { expect, test } from 'vitest'
import { calendarOf } from './calendar'
import { dayOn } from './running'
import type { Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'

const trip: Trip = {
  id: 'ohio', name: 'New Year, art; and \\ more', start: '2026-12-31', days: 3, town: 'Pittsburgh, PA', nights: ['', 'Erie, PA', ''], note: 'Secret note',
  stops: [{ museum_id: 'a', museum_name: 'Old House', day: 1, minutes: 90 }, { museum_id: 'gone', museum_name: 'Musée fermé '.repeat(10).trim(), day: 1, minutes: null }, { museum_id: 'c', museum_name: 'No Day', day: 0, minutes: null }],
}
const facts = new Map([['a', { museum: { museum_id: 'a', museum_name: 'Old House', street_address: '1 Main St', city: 'Town', state_province: 'Ohio', phone: '(412) 555-0100' }, programs: {} }]]) as unknown as MuseumFacts
const now = new Date('2026-12-30T10:20:30.456Z')
const unfold = (text: string) => text.replace(/\r\n /g, '').split('\r\n')

test('each day is an all-day entry, also over New Year', () => {
  const lines = unfold(calendarOf(trip, facts, now))
  expect(lines.filter((line) => line.startsWith('DT'))).toEqual([
    'DTSTAMP:20261230T102030Z', 'DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101',
    'DTSTAMP:20261230T102030Z', 'DTSTART;VALUE=DATE:20270101', 'DTEND;VALUE=DATE:20270102',
    'DTSTAMP:20261230T102030Z', 'DTSTART;VALUE=DATE:20270102', 'DTEND;VALUE=DATE:20270103',
  ])
  expect(lines.filter((line) => line.startsWith('SUMMARY'))).toEqual(['SUMMARY:Pittsburgh\\, PA: 2 museums', 'SUMMARY:Pittsburgh\\, PA to Erie\\, PA', 'SUMMARY:Erie\\, PA'])
  expect(lines.find((line) => line.startsWith('DESCRIPTION'))).toBe(
    `DESCRIPTION:New Year\\, art\\; and \\\\ more\\n\\n1. Old House\\n1 Main St\\, Town\\, Ohio\\n(412) 555-0100\\nVisit: 1 h 30 min\\n\\n2. ${trip.stops[1].museum_name}`)
})

test('the file keeps to the standard and has no private notes', () => {
  const text = calendarOf(trip, facts, now)
  expect(text).not.toContain('Secret')
  expect(text).not.toContain('No Day')
  expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  // The same entry keeps its name, so a later file can replace it
  const again = calendarOf({ ...trip, name: 'Other' }, null, new Date(now.getTime() + 60_000))
  const ids = (text: string) => text.match(/^UID:.*$/gm)
  expect(ids(again)).toEqual(ids(text))
  expect(new Set(ids(text)).size).toBe(3)
  const version = (text: string) => Number(text.match(/SEQUENCE:(\d+)/)![1])
  expect(version(again)).toBe(version(text) + 1)
})

test('without a date or anything to tell there is no file', () => {
  expect(calendarOf({ ...trip, start: '' }, facts)).toBe('')
  expect(calendarOf({ ...trip, town: '', nights: ['', '', ''], stops: [] }, facts)).toBe('')
})

test('a date is a day of the trip or it is not', () => {
  expect(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map((date) => dayOn(trip, date))).toEqual([0, 1, 2, 3, 0])
  // The clock changes in this one
  expect(dayOn({ ...trip, start: '2027-03-13' }, '2027-03-15')).toBe(3)
  expect(dayOn({ ...trip, start: '' }, '2026-12-31')).toBe(0)
  expect(dayOn({ ...trip, days: 0 }, '2026-12-31')).toBe(0)
})
