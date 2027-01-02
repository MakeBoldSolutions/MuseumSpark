/**
 * Museums that the visitor has been to. A visit belongs to the museum, not to a trip. There is one for each museum, and only the visitor says that it
 * happened. Visits are kept in this browser, or in the account of a member.
 */
import { isDate, Refused } from './trips'

export type Visit = {
  museum_id: string
  /** The name when it was marked, for when the site no longer has the museum. */
  museum_name: string
  /** YYYY-MM-DD, or '' when the visitor gave none. */
  date: string
  saved_at: string
}
export type Visits = { version: 1; visits: Visit[] }
export type VisitedMuseum = Pick<Visit, 'museum_id' | 'museum_name'>

export const MAX_VISITS = 2000
export const FIRST_DATE = '1900-01-01'
export const NO_VISITS: Visits = { version: 1, visits: [] }

/** The date on this device, YYYY-MM-DD. */
export const localDate = () => new Date().toLocaleDateString('sv')

function readVisit(value: unknown): Visit | null {
  const { museum_id, museum_name, date, saved_at } = (value ?? {}) as Record<string, unknown>
  const right = typeof museum_id === 'string' && /^[a-z0-9-]{1,200}$/.test(museum_id) && typeof museum_name === 'string' && museum_name.length > 0 && museum_name.length <= 300
    && (date === '' || (isDate(date) && date >= FIRST_DATE)) && typeof saved_at === 'string' && !Number.isNaN(Date.parse(saved_at))
  return right ? { museum_id, museum_name, date, saved_at } : null
}

/** Null when any part cannot be read. It must then not be overwritten. */
export function readVisits(value: unknown): Visits | null {
  const { version, visits } = (value ?? {}) as Record<string, unknown>
  if (version !== 1 || !Array.isArray(visits)) return null
  const read = visits.map(readVisit)
  if (!read.every((visit) => visit !== null) || new Set(read.map(({ museum_id }) => museum_id)).size < read.length) return null
  return { version: 1, visits: read }
}

export function readStoredVisits(text: string | null): Visits | null {
  if (text === null) return NO_VISITS
  try {
    return readVisits(JSON.parse(text))
  } catch {
    return null
  }
}

export const visitOf = ({ visits }: Visits, id: string): Visit | undefined => visits.find(({ museum_id }) => museum_id === id)

/** Why a date cannot be that of a visit, or ''. */
export const wrongDate = (date: string, today = localDate()): string =>
  (!date || (isDate(date) && date >= FIRST_DATE && date <= today) ? '' : date > today ? 'A visit cannot be in the future.' : 'Choose a date from 1900 until today.')

/** Marks a museum as visited, or gives its visit another date. */
export function setVisit(saved: Visits, { museum_id, museum_name }: VisitedMuseum, date = ''): Visits {
  const wrong = wrongDate(date)
  if (wrong) throw new Refused(wrong)
  const now = visitOf(saved, museum_id)
  if (now?.date === date) return saved
  if (!now && saved.visits.length >= MAX_VISITS) throw new Refused(`This site keeps ${MAX_VISITS} visits at most.`)
  return { ...saved, visits: [{ museum_id, museum_name, date, saved_at: new Date().toISOString() }, ...saved.visits.filter((visit) => visit !== now)] }
}

export const removeVisit = (saved: Visits, id: string): Visits => ({ ...saved, visits: saved.visits.filter(({ museum_id }) => museum_id !== id) })

/** Adds what is missing. A museum that is visited already keeps its date. */
export function addVisits(saved: Visits, visits: Visit[]): Visits {
  const missing = visits.filter(({ museum_id }) => !visitOf(saved, museum_id))
  if (!missing.length) return saved
  if (saved.visits.length + missing.length > MAX_VISITS) throw new Refused(`This site keeps ${MAX_VISITS} visits at most, so none was added.`)
  return { ...saved, visits: [...missing, ...saved.visits] }
}

/** The last visit first, and those without a date at the end. */
export const inOrder = (visits: Visit[]): Visit[] => [...visits].sort((a, b) => b.date.localeCompare(a.date) || a.museum_name.localeCompare(b.museum_name))

/** The date of a day of a trip, from 1, or '' when it has none. */
export const dateOfDay = (start: string, day: number): string =>
  (start && day ? new Date(Date.parse(start) + (day - 1) * 86_400_000).toISOString().slice(0, 10) : '')

export const showDate = (date: string): string => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
export const visitCount = (count: number) => `${count} ${count === 1 ? 'visit' : 'visits'}`
