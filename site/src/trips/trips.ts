/**
 * Trips: museums in order, by day. A trip is kept in this browser, or in the account of a member. A link can hold a copy of it, after the "#", which
 * browsers never send.
 */
import type { MuseumListItem } from '../lib/types'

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
  /** The town for the night after each day, or '' for the same as the night before. The last one is where the trip ends. */
  nights: string[]
  note: string
  /** By day, with the stops without a day last. */
  stops: Stop[]
}
export type Saved = {
  /** Version 1 had no nights. A tab that still runs it refuses version 2, so it cannot erase them. */
  version: 2
  /** Programs that the visitor's membership card is in. */
  cards: string[]
  trips: Trip[]
}

export const MAX = { trips: 100, stops: 100, days: 30, name: 100, note: 2000, minutes: 1440 }
export const NOTHING: Saved = { version: 2, cards: [], trips: [] }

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

const fit = (nights: string[], days: number): string[] => Array.from({ length: days }, (_, index) => nights[index] ?? '')

/** A trip from storage or a link, or null when any part of it makes no sense. Nothing is dropped silently. */
export function readTrip(value: unknown): Trip | null {
  if (!isObject(value)) return null
  const { id, name, start, days, town, nights = [], note, stops } = value
  if (!isText(id, 100) || !id || !isText(name, MAX.name) || !name.trim() || !(start === '' || isDate(start)) || !isCount(days, MAX.days)
    || !isText(town, 100) || !Array.isArray(nights) || nights.length > days || !nights.every((night) => isText(night, 100)) || !isText(note, MAX.note) || !Array.isArray(stops) || stops.length > MAX.stops) return null
  const read: Stop[] = []
  for (const stop of stops) {
    if (!isObject(stop)) return null
    const { museum_id, museum_name, day, minutes } = stop
    if (!isText(museum_id, 200) || !/^[a-z0-9-]+$/.test(museum_id) || !isText(museum_name, 300) || !museum_name || !isCount(day, days)
      || !(minutes === null || isCount(minutes, MAX.minutes)) || read.some((other) => other.museum_id === museum_id)) return null
    read.push({ museum_id, museum_name, day, minutes })
  }
  return { id, name, start, days, town, nights: fit(nights, days), note, stops: inOrder(read) }
}

/** Null when something is stored that this version cannot read. It must then not be overwritten. */
export function readSaved(text: string | null): Saved | null {
  if (text === null) return NOTHING
  try {
    const value: unknown = JSON.parse(text)
    if (!isObject(value) || (value.version !== 1 && value.version !== 2) || !Array.isArray(value.trips) || !Array.isArray(value.cards)) return null
    const trips = value.trips.map(readTrip)
    if (!trips.every((trip) => trip !== null)) return null
    return {
      version: 2, trips,
      cards: value.cards.filter((card): card is string => typeof card === 'string'),
    }
  } catch {
    return null
  }
}

// --- Links ---

/** The part of a link after "#". The towns and the note say more about the sender, so they are only in it when asked. */
export function writeLink(trip: Trip, include: { towns?: boolean; note?: boolean } = {}): string {
  const { name, start, days, town, nights, note, stops } = trip
  const copy = {
    v: 1, name, start, days, ...(include.towns && { town, nights }), ...(include.note && { note }),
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

// --- Cities ---

/** Some nights in one city. The town is '' when it is not known. */
export type Stay = { town: string; nights: number; /** Its first day. */ first: number }

/** Museums within this distance count as close to a city. In a straight line. */
export const NEAR_MILES = 60

/** The cities of a trip in order. A day trip has one, without a night. */
export function staysOf(trip: Trip): Stay[] {
  if (!trip.days) return []
  if (trip.days === 1) return [{ town: trip.nights[0], nights: 0, first: 1 }]
  const known = trip.nights.some(Boolean)
  const stays: Stay[] = []
  let town = known ? trip.town : ''
  trip.nights.slice(0, -1).forEach((night, index) => {
    town = night || town
    const last = stays.at(-1)
    if (last?.town === town) last.nights++
    else stays.push({ town, nights: 1, first: index + 1 })
  })
  return stays
}

/** Where the trip ends when that is not its last city, or ''. */
export const endOf = (trip: Trip): string => (trip.days > 1 ? trip.nights[trip.days - 1] : '')

export const setEnd = (trip: Trip, town: string): Trip =>
  (trip.days > 1 ? { ...trip, nights: [...trip.nights.slice(0, -1), town] } : trip)

type Plan = { town: string; nights: number; /** The stay it was, if it was there. */ was?: Stay }

/** Other cities or nights. Museums stay with their city. Those of a city or day that is gone stay in the trip, without a day. */
function setStays(trip: Trip, next: Plan[], before: Stay[]): Trip {
  const dayTrip = next.length === 1 && !next[0].nights
  const days = dayTrip ? 1 : next.reduce((sum, { nights }) => sum + nights, 1)
  if (days > MAX.days) throw new Refused(`A trip can have ${MAX.days} days at most.`)
  let first = 1
  const placed = next.map(({ nights, was }) => {
    const stay = { nights, was, first }
    first += nights
    return stay
  })
  const dayNow = (day: number) => {
    const was = before.filter((stay) => stay.first <= day).at(-1)
    const now = was && placed.find((stay) => stay.was === was)
    if (!day || !was || !now) return 0
    // A city has the day the traveler leaves only when it is the last one. The museums of the trip's last day keep to the city's last day.
    const last = now.first + now.nights - (now === placed.at(-1) ? 0 : 1)
    const then = now.first + day - was.first
    return then <= last ? then : day === trip.days ? last : 0
  }
  return {
    ...trip, days,
    nights: dayTrip ? [next[0].town] : [...next.flatMap(({ town, nights }) => Array.from({ length: nights }, (_, night) => (night ? '' : town))), endOf(trip)],
    stops: inOrder(trip.stops.map((stop) => ({ ...stop, day: dayNow(stop.day) }))),
  }
}

/** Changes the list of cities. A trip that still has the name we gave it is named after them. */
function changeStays(saved: Saved, id: string, change: (stays: Plan[]) => Plan[]): Saved {
  return changeTrip(saved, id, (trip) => {
    // `was` must be the very stays that setStays compares with, so both are made from one list.
    const stays = staysOf(trip)
    const next = setStays(trip, change(stays.map((stay) => ({ town: stay.town, nights: stay.nights, was: stay }))), stays)
    const own = ![nameOf(stays), 'My trip'].includes(withoutNumber(trip.name))
    return own ? next : { ...next, name: freeName(saved.trips.filter((other) => other !== trip), nameOf(staysOf(next))) }
  })
}

/** Such as "Pittsburgh trip" or "Pittsburgh to Erie trip". */
function nameOf(stays: Stay[]): string {
  const cities = stays.filter(({ town }) => town).map(({ town }) => town.replace(/, \w+$/, ''))
  if (!cities.length) return 'My trip'
  const text = cities.length === 1 ? cities[0] : `${cities[0]} ${cities.length === 2 ? 'and' : 'to'} ${cities.at(-1)}`
  return `${text.slice(0, MAX.name - 10)} trip`
}

/** Adds a city at the end, for one night. The first one takes the place of days that had no city. */
export const addCity = (saved: Saved, id: string, town: string): Saved => changeStays(saved, id, (stays) => {
  if (stays.length === 1 && !stays[0].town) return [{ ...stays[0], town }]
  return [...stays.map((stay) => ({ ...stay, nights: stay.nights || 1 })), { town, nights: 1 }]
})

export const setNights = (saved: Saved, id: string, at: number, nights: number): Saved =>
  changeStays(saved, id, (stays) => stays.map((stay, index) => (index === at ? { ...stay, nights } : stay)))

export const cityEarlier = (saved: Saved, id: string, at: number): Saved =>
  changeStays(saved, id, (stays) => [...stays.slice(0, at - 1), stays[at], stays[at - 1], ...stays.slice(at + 1)])

/** The last city that goes leaves its days, without a city. */
export const removeCity = (saved: Saved, id: string, at: number): Saved =>
  changeStays(saved, id, (stays) => (stays.length === 1 ? [{ ...stays[0], town: '' }] : stays.filter((_, index) => index !== at)))

/** Puts back the name, the days and the cities of `before`. What was added since stays, without a day. */
export const restorePlan = (trip: Trip, before: Trip): Trip => ({
  ...trip, name: before.name, days: before.days, nights: before.nights,
  stops: inOrder(trip.stops.map((stop) => ({ ...stop, day: before.stops.find(({ museum_id }) => museum_id === stop.museum_id)?.day ?? 0 }))),
})

/** The day in a city with the fewest museums, for a museum that is added there. 0 without days. */
export function openDay(trip: Trip, stay?: Stay): number {
  if (!stay) return 0
  const last = stay.first + stay.nights >= trip.days
  const days = Array.from({ length: last ? trip.days - stay.first + 1 : stay.nights }, (_, index) => stay.first + index)
  const count = (day: number) => trip.stops.filter((stop) => stop.day === day).length
  return days.reduce((best, day) => (count(day) < count(best) ? day : best))
}

export function setDay(trip: Trip, id: string, day: number): Trip {
  const moved = trip.stops.find((stop) => stop.museum_id === id)
  return moved ? { ...trip, stops: inOrder([...trip.stops.filter((stop) => stop !== moved), { ...moved, day }]) } : trip
}

/** Puts the stops of one day in the order of `ids`. Others of that day come after them. */
export function setOrder(trip: Trip, day: number, ids: string[]): Trip {
  const place = ({ museum_id }: Stop) => (ids.includes(museum_id) ? ids.indexOf(museum_id) : ids.length)
  const sorted = trip.stops.filter((stop) => stop.day === day).sort((a, b) => place(a) - place(b))
  return { ...trip, stops: inOrder([...trip.stops.filter((stop) => stop.day !== day), ...sorted]) }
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

export const newTrip = (name: string): Trip => ({ id: crypto.randomUUID(), name, start: '', days: 0, town: '', nights: [], note: '', stops: [] })

const withoutNumber = (name: string) => name.replace(/ \d+$/, '')

export function freeName(trips: Trip[], name = 'My trip'): string {
  const taken = new Set(trips.map((trip) => trip.name))
  for (let number = 1; ; number++) {
    const next = number === 1 ? name : `${name.slice(0, MAX.name - 5)} ${number}`
    if (!taken.has(next)) return next
  }
}

export function addTrip(saved: Saved, trip: Trip, at = 0): Saved {
  if (saved.trips.some((other) => other.id === trip.id)) return saved
  if (saved.trips.length >= MAX.trips) throw new Refused(`You have ${MAX.trips} trips, which is the most this site keeps. Delete one first.`)
  return { ...saved, trips: insert(saved.trips, at, trip) }
}

export const removeTrip = (saved: Saved, id: string): Saved =>
  ({ ...saved, trips: saved.trips.filter((trip) => trip.id !== id) })

/** Refused when another tab deleted the trip. */
export function changeTrip(saved: Saved, id: string, change: (trip: Trip) => Trip | null): Saved {
  const trip = saved.trips.find((other) => other.id === id)
  if (!trip) throw new Refused('This trip was deleted, so the change was not saved.')
  const next = change(trip)
  return next ? { ...saved, trips: saved.trips.map((other) => (other === trip ? next : other)) } : saved
}

/** Adds a museum, or puts back a stop at its old place. */
export function addStop(saved: Saved, id: string, { museum_id, museum_name }: Museum, before?: { stop: Stop; at: number }): Saved {
  return changeTrip(saved, id, (trip) => {
    if (trip.stops.some((stop) => stop.museum_id === museum_id)) return null
    if (trip.stops.length >= MAX.stops) throw new Refused(`${trip.name} has ${MAX.stops} museums, which is the most a trip can have.`)
    const stop = before ? { ...before.stop, day: before.stop.day > trip.days ? 0 : before.stop.day } : { museum_id, museum_name, day: 0, minutes: null }
    return { ...trip, stops: inOrder(insert(trip.stops, before?.at ?? trip.stops.length, stop)) }
  })
}

export const removeStop = (saved: Saved, id: string, museumId: string): Saved =>
  changeTrip(saved, id, (trip) => ({ ...trip, stops: trip.stops.filter((stop) => stop.museum_id !== museumId) }))

// --- Showing ---

export type Day = {
  day: number
  title: string
  stops: Stop[]
  /** The town where the day starts, or '' when it is not known. */
  from: string
  /** The town for the night, or '' when it is not known. */
  to: string
}

function dateOf(start: string, day: number): string {
  const date = new Date(`${start}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + day - 1)
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export const dayTitle = ({ start }: Trip, day: number): string => (day ? `Day ${day}${start ? `, ${dateOf(start, day)}` : ''}` : 'No day yet')

/** The parts of a trip: its days, then the stops without a day. A trip without days has one part without a title. */
export function daysOf(trip: Trip): Day[] {
  if (!trip.days) return [{ day: 0, title: '', stops: trip.stops, from: trip.town, to: '' }]
  // Without any night, only the start of the first day is known.
  const known = trip.nights.some(Boolean)
  let from = trip.town
  const parts = trip.nights.map((night, index) => {
    const day = index + 1
    const to = known ? night || from : ''
    const part = { day, title: dayTitle(trip, day), stops: trip.stops.filter((stop) => stop.day === day), from, to }
    from = to
    return part
  })
  const rest = trip.stops.filter((stop) => !stop.day)
  return rest.length ? [...parts, { day: 0, title: dayTitle(trip, 0), stops: rest, from: '', to: '' }] : parts
}

/** Whether the traveler goes from one town to another that day. */
export const moves = ({ from, to }: Day): boolean => Boolean(from && to && from !== to)

/** The towns of a day, for its heading. */
export const townsOf = (day: Day): string => (moves(day) ? `${day.from} to ${day.to}` : day.to)

/** The towns of a trip in order, or '' without any night. */
export function route(trip: Trip): string {
  if (!trip.nights.some(Boolean)) return ''
  return daysOf(trip).flatMap(({ from, to }) => [from, to]).filter((town, index, all) => town && town !== all[index - 1]).join(' to ')
}

export const tripCount = (count: number) => `${count} ${count === 1 ? 'trip' : 'trips'}`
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

/** Said when no town has the typed name. */
export const noTown = (text: string) => `We found no town called "${text}" in the US or Canada. Try a larger one nearby.`

/** Some addresses are only a street, which many towns have. */
export function addressOf({ street_address: street, city, state_province: state }: MuseumListItem): string {
  return street?.toLowerCase().includes(city.toLowerCase()) ? street : [street, city, state].filter(Boolean).join(', ')
}
export const destination = (museum: MuseumListItem) => `${museum.museum_name}, ${addressOf(museum)}`

/** Google Maps, without a key. It starts where the visitor is when `from` is not given. */
export function directions(to: string, from?: string): string {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', ...(from && { origin: from }), destination: to })}`
}
