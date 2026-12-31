/**
 * Trips: museums in order, by day. A trip is kept in this browser only. A link can hold a copy of it, after the "#", which
 * browsers never send.
 */
export type Stop = {
  museum_id: string
  /** The name when it was added, for when the site no longer has the museum. */
  museum_name: string
  /** From 1, or 0 for a stop without a day. */
  day: number
  /** How long the visitor wants to stay. */
  minutes: number | null
}
export type Trip = {
  id: string
  name: string
  /** YYYY-MM-DD, or ''. */
  start: string
  /** 0 for a trip that is only a list. */
  days: number
  /** The label of a town in data/places/places.json, or ''. */
  town: string
  note: string
  /** By day, with the stops without a day last. */
  stops: Stop[]
}
export type Saved = {
  version: 1
  /** The trip that "Add to trip" uses. */
  current: string | null
  /** Programs that the visitor's membership card is in. */
  cards: string[]
  trips: Trip[]
}

export const MAX = { trips: 100, stops: 100, days: 30, name: 100, note: 2000, minutes: 1440 }
export const NOTHING: Saved = { version: 1, current: null, cards: [], trips: [] }

/** A change that cannot be made. The message is for the visitor. */
export class Refused extends Error {}

// --- Reading ---

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, most: number): value is string => typeof value === 'string' && value.length <= most
const isCount = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** A trip from storage or a link, or null when any part of it makes no sense. Nothing is dropped silently. */
export function readTrip(value: unknown): Trip | null {
  if (!isObject(value)) return null
  const { id, name, start, days, town, note, stops } = value
  if (!isText(id, 100) || !id || !isText(name, MAX.name) || !name.trim() || !(start === '' || isDate(start)) || !isCount(days, MAX.days)
    || !isText(town, 100) || !isText(note, MAX.note) || !Array.isArray(stops) || stops.length > MAX.stops) return null
  const read: Stop[] = []
  for (const stop of stops) {
    if (!isObject(stop)) return null
    const { museum_id, museum_name, day, minutes } = stop
    if (!isText(museum_id, 200) || !/^[a-z0-9-]+$/.test(museum_id) || !isText(museum_name, 300) || !museum_name || !isCount(day, days)
      || !(minutes === null || isCount(minutes, MAX.minutes)) || read.some((other) => other.museum_id === museum_id)) return null
    read.push({ museum_id, museum_name, day, minutes })
  }
  return { id, name, start, days, town, note, stops: inOrder(read) }
}

/** Null when something is stored that this version cannot read. It must then not be overwritten. */
export function readSaved(text: string | null): Saved | null {
  if (text === null) return NOTHING
  try {
    const value: unknown = JSON.parse(text)
    if (!isObject(value) || value.version !== 1 || !Array.isArray(value.trips) || !Array.isArray(value.cards)) return null
    const trips = value.trips.map(readTrip)
    if (!trips.every((trip) => trip !== null)) return null
    return {
      version: 1, trips, current: typeof value.current === 'string' ? value.current : null,
      cards: value.cards.filter((card): card is string => typeof card === 'string'),
    }
  } catch {
    return null
  }
}

// --- Links ---

/** The part of a link after "#". The town and the note say more about the sender, so they are only in it when asked. */
export function writeLink(trip: Trip, everything: boolean): string {
  const { name, start, days, town, note, stops } = trip
  const copy = {
    v: 1, name, start, days, ...(everything && { town, note }),
    stops: stops.map(({ museum_id, museum_name, day, minutes }) => [museum_id, museum_name, day, minutes]),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(copy))
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** The trip in a link, with a new ID, or null when the link is damaged. */
export function readLink(text: string): Trip | null {
  try {
    const bytes = Uint8Array.from(atob(text.replace(/^#/, '').replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!isObject(value) || value.v !== 1 || !Array.isArray(value.stops)) return null
    return readTrip({
      ...value, id: crypto.randomUUID(), town: value.town ?? '', note: value.note ?? '',
      stops: value.stops.map((stop: unknown) => (Array.isArray(stop) ? { museum_id: stop[0], museum_name: stop[1], day: stop[2], minutes: stop[3] } : null)),
    })
  } catch {
    return null
  }
}

// --- Changing a trip ---

/** By day, with the stops without a day last. Stops of one day keep their order. */
const inOrder = (stops: Stop[]) => [...stops].sort((a, b) => (a.day || Infinity) === (b.day || Infinity) ? 0 : (a.day || Infinity) - (b.day || Infinity))

export const setDays = (trip: Trip, days: number): Trip =>
  ({ ...trip, days, stops: inOrder(trip.stops.map((stop) => (stop.day > days ? { ...stop, day: 0 } : stop))) })

export function setDay(trip: Trip, id: string, day: number): Trip {
  const moved = trip.stops.find((stop) => stop.museum_id === id)
  return moved ? { ...trip, stops: inOrder([...trip.stops.filter((stop) => stop !== moved), { ...moved, day }]) } : trip
}

export const setMinutes = (trip: Trip, id: string, minutes: number | null): Trip =>
  ({ ...trip, stops: trip.stops.map((stop) => (stop.museum_id === id ? { ...stop, minutes } : stop)) })

/** One place up or down. Past the first or last stop of a day it goes to the day before or after. Null when there is nowhere to go. */
export function move(trip: Trip, id: string, step: 1 | -1): Trip | null {
  const at = trip.stops.findIndex((stop) => stop.museum_id === id)
  if (at < 0) return null
  const stop = trip.stops[at]
  const other = trip.stops[at + step]
  const stops = [...trip.stops]
  if (other?.day === stop.day) {
    stops[at] = other
    stops[at + step] = stop
    return { ...trip, stops }
  }
  const place = (stop.day || trip.days + 1) + step
  if (!trip.days || place < 1 || place > trip.days + 1) return null
  stops[at] = { ...stop, day: place > trip.days ? 0 : place }
  return { ...trip, stops: inOrder(stops) }
}

// --- Changing what is saved ---

type Museum = { museum_id: string; museum_name: string }

const insert = <T>(list: T[], at: number, item: T): T[] => [...list.slice(0, at), item, ...list.slice(at)]

export const newTrip = (name: string): Trip => ({ id: crypto.randomUUID(), name, start: '', days: 0, town: '', note: '', stops: [] })

export function freeName(trips: Trip[], name = 'My trip'): string {
  const taken = new Set(trips.map((trip) => trip.name))
  for (let number = 1; ; number++) {
    const next = number === 1 ? name : `${name.slice(0, MAX.name - 5)} ${number}`
    if (!taken.has(next)) return next
  }
}

export const currentTrip = ({ trips, current }: Saved): Trip | undefined => trips.find((trip) => trip.id === current) ?? trips[0]

export function addTrip(saved: Saved, trip: Trip, at = 0): Saved {
  if (saved.trips.some((other) => other.id === trip.id)) return saved
  if (saved.trips.length >= MAX.trips) throw new Refused(`You have ${MAX.trips} trips, which is the most this site keeps. Delete one first.`)
  return { ...saved, current: trip.id, trips: insert(saved.trips, at, trip) }
}

export const removeTrip = (saved: Saved, id: string): Saved =>
  ({ ...saved, current: saved.current === id ? null : saved.current, trips: saved.trips.filter((trip) => trip.id !== id) })

/** Refused when another tab deleted the trip. */
export function changeTrip(saved: Saved, id: string, change: (trip: Trip) => Trip | null): Saved {
  const trip = saved.trips.find((other) => other.id === id)
  if (!trip) throw new Refused('This trip was deleted, so the change was not saved.')
  const next = change(trip)
  return next ? { ...saved, trips: saved.trips.map((other) => (other === trip ? next : other)) } : saved
}

/** Adds a museum, or puts back a stop at its old place. */
export function addStop(saved: Saved, id: string, { museum_id, museum_name }: Museum, before?: { stop: Stop; at: number }): Saved {
  const next = changeTrip(saved, id, (trip) => {
    if (trip.stops.some((stop) => stop.museum_id === museum_id)) return null
    if (trip.stops.length >= MAX.stops) throw new Refused(`${trip.name} has ${MAX.stops} museums, which is the most a trip can have.`)
    const stop = before ? { ...before.stop, day: before.stop.day > trip.days ? 0 : before.stop.day } : { museum_id, museum_name, day: 0, minutes: null }
    return { ...trip, stops: inOrder(insert(trip.stops, before?.at ?? trip.stops.length, stop)) }
  })
  return { ...next, current: id }
}

export const removeStop = (saved: Saved, id: string, museumId: string): Saved =>
  changeTrip(saved, id, (trip) => ({ ...trip, stops: trip.stops.filter((stop) => stop.museum_id !== museumId) }))

// --- Showing ---

export type Day = { day: number; title: string; stops: Stop[] }

function dateOf(start: string, day: number): string {
  const date = new Date(`${start}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + day - 1)
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export const dayTitle = ({ start }: Trip, day: number): string => (day ? `Day ${day}${start ? `, ${dateOf(start, day)}` : ''}` : 'No day yet')

/** The parts of a trip: its days, then the stops without a day. A trip without days has one part without a title. */
export function daysOf(trip: Trip): Day[] {
  if (!trip.days) return [{ day: 0, title: '', stops: trip.stops }]
  const parts = Array.from({ length: trip.days + 1 }, (_, index) => (index + 1) % (trip.days + 1))
    .map((day) => ({ day, title: dayTitle(trip, day), stops: trip.stops.filter((stop) => stop.day === day) }))
  return parts.filter(({ day, stops }) => day || stops.length)
}

export const museumCount = (count: number) => `${count} ${count === 1 ? 'museum' : 'museums'}`

export function summary({ start, days, stops }: Trip): string {
  const when = !start ? '' : days > 1 ? `${dateOf(start, 1)} to ${dateOf(start, days)}` : dateOf(start, 1)
  return [museumCount(stops.length), days && `${days} ${days === 1 ? 'day' : 'days'}`, when].filter(Boolean).join(' · ')
}

export function duration(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ') || '0 min'
}

/** The visits of a day together, and how many have no length yet. */
export function visits(stops: Stop[]): string {
  const known = stops.filter((stop) => stop.minutes)
  if (!known.length) return ''
  const open = stops.length - known.length
  return `${duration(known.reduce((sum, stop) => sum + (stop.minutes ?? 0), 0))} in museums${open ? `, ${open} without a visit length` : ''}`
}

/** Google Maps, without a key. It starts where the visitor is when `from` is not given. */
export function directions(to: string, from?: string): string {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', ...(from && { origin: from }), destination: to })}`
}
