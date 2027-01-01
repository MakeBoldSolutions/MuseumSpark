import { addressOf, daysOf, duration, museumCount, townsOf, type Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'

const clean = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|[\r\n]/g, '\\n')

/** At most 75 bytes on a line. The next one starts with a space. */
function fold(line: string): string {
  const bytes = new TextEncoder()
  const lines = ['']
  let size = 0
  for (const letter of line) {
    const more = bytes.encode(letter).length
    if (size + more > 75) {
      lines.push(' ')
      size = 1
    }
    lines[lines.length - 1] += letter
    size += more
  }
  return lines.join('\r\n')
}

const dateOf = (start: string, after: number) => new Date(Date.parse(start) + after * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '')

/**
 * The days of a trip for a calendar (RFC 5545), or '' when there is nothing to put in it. Every entry lasts all day, because the trip has no
 * times. The visitor's notes are not in it: calendars are often shared. A later file updates the entries of an earlier one.
 */
export function calendarOf(trip: Trip, facts: MuseumFacts | null, now = new Date()): string {
  if (!trip.start) return ''
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '')
  const entries = daysOf(trip).filter((part) => part.day && (part.stops.length || townsOf(part))).map((part) => {
    const towns = townsOf(part)
    const stops = part.stops.map(({ museum_id, museum_name, minutes }, index) => {
      const museum = facts?.get(museum_id)?.museum
      return [`${index + 1}. ${museum?.museum_name ?? museum_name}`, museum && addressOf(museum), museum?.phone, minutes && `Visit: ${duration(minutes)}`].filter(Boolean).join('\n')
    })
    return [
      'BEGIN:VEVENT', `UID:${clean(trip.id)}-${part.day}@museum.makeboldspark.com`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(now.getTime() / 60_000)}`,
      `DTSTART;VALUE=DATE:${dateOf(trip.start, part.day - 1)}`, `DTEND;VALUE=DATE:${dateOf(trip.start, part.day)}`,
      `SUMMARY:${clean([towns || trip.name, stops.length && museumCount(stops.length)].filter(Boolean).join(': '))}`,
      ...(towns ? [`LOCATION:${clean(part.to || part.from)}`] : []),
      `DESCRIPTION:${clean([trip.name, ...stops].join('\n\n'))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT',
    ]
  })
  if (!entries.length) return ''
  return [...['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Make Bold Solutions//MuseumSpark//EN', 'CALSCALE:GREGORIAN'], ...entries.flat(), 'END:VCALENDAR'].map((line) => `${fold(line)}\r\n`).join('')
}
