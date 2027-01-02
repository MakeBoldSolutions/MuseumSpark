/**
 * Notes on museums. A note belongs to its museum, so every trip with the museum shows it. Notes are kept in this browser, or in the account of a member.
 * They have their own place there, apart from the trips, so no trip or link can hold them.
 */
import { NO_FAVORITES, readFavorites, type BrowserFavorites } from '../members/browserFavorites'
import { readTrip, Refused, type Trip } from './trips'
import { NO_VISITS, readVisits, type Visits } from './visits'

export const KINDS = [
  { id: 'see', label: 'See', hint: 'What you want to look at' },
  { id: 'todo', label: 'To do', hint: 'Such as booking tickets. You can tick it in each trip' },
  { id: 'practical', label: 'Practical', hint: 'Parking, the entrance, lockers' },
  { id: 'nearby', label: 'Nearby', hint: 'Lunch or a walk after the museum' },
  { id: 'memory', label: 'Memory', hint: 'For next time. Shows when you choose museums' },
] as const
export type Kind = (typeof KINDS)[number]['id']

export type Note = {
  id: string
  museum_id: string
  /** The name when it was written, for when the site no longer has the museum. */
  museum_name: string
  kind: Kind
  text: string
}
export type Notes = {
  version: 1
  /** The oldest first. */
  notes: Note[]
  /** The to-dos that are done, for each trip. */
  done: Record<string, string[]>
}

export const MAX_NOTES = 2000
export const MAX_TEXT = 2000
export const NO_NOTES: Notes = { version: 1, notes: [], done: {} }

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, most: number): value is string => typeof value === 'string' && value.length <= most && Boolean(value.trim())

function readNote(value: unknown): Note | null {
  if (!isObject(value)) return null
  const { id, museum_id, museum_name, kind, text } = value
  const known = KINDS.find((each) => each.id === kind)
  if (!isText(id, 100) || !isText(museum_id, 200) || !/^[a-z0-9-]+$/.test(museum_id) || !isText(museum_name, 300) || !known || !isText(text, MAX_TEXT)) return null
  return { id, museum_id, museum_name, kind: known.id, text }
}

/** Notes from storage or a backup. Null when any part cannot be read. They must then not be overwritten. */
export function readNotes(text: string | null): Notes | null {
  if (text === null) return NO_NOTES
  try {
    const value: unknown = JSON.parse(text)
    if (!isObject(value) || value.version !== 1 || !Array.isArray(value.notes) || !isObject(value.done)) return null
    const notes = value.notes.map(readNote)
    if (!notes.every((note) => note !== null) || new Set(notes.map(({ id }) => id)).size < notes.length) return null
    const done = Object.entries(value.done)
    if (!done.every((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].every((id) => typeof id === 'string'))) return null
    return { version: 1, notes, done: Object.fromEntries(done) }
  } catch {
    return null
  }
}

/** Adds a note, or puts one back at its old place. */
export function addNote(saved: Notes, note: Note, at = saved.notes.length): Notes {
  if (saved.notes.some(({ id }) => id === note.id)) return saved
  if (saved.notes.length >= MAX_NOTES) throw new Refused(`You have ${MAX_NOTES} notes, which is the most this site keeps. Delete one first.`)
  return { ...saved, notes: [...saved.notes.slice(0, at), note, ...saved.notes.slice(at)] }
}

/** Refused when another tab deleted the note. */
export function changeNote(saved: Notes, id: string, change: Pick<Note, 'kind' | 'text'>): Notes {
  if (!saved.notes.some((note) => note.id === id)) throw new Refused('This note was deleted, so the change was not saved.')
  return { ...saved, notes: saved.notes.map((note) => (note.id === id ? { ...note, ...change } : note)) }
}

/** What is done in a trip stays there, for when the note comes back. */
export const removeNote = (saved: Notes, id: string): Notes => ({ ...saved, notes: saved.notes.filter((note) => note.id !== id) })

export const doneIn = (saved: Notes, tripId: string): string[] => saved.done[tripId] ?? []

export function setDone(saved: Notes, tripId: string, id: string, done: boolean): Notes {
  const others = doneIn(saved, tripId).filter((other) => other !== id)
  return { ...saved, done: { ...saved.done, [tripId]: done ? [...others, id] : others } }
}

// --- Backup ---

export type Backup = { notes: Notes; favorites: BrowserFavorites; trips: Trip[]; visits: Visits }

/** Everything of the visitor in this browser as a file, with what is done in the trips. */
export const writeBackup = (notes: Notes, { museums, artworks }: Pick<BrowserFavorites, 'museums' | 'artworks'> = NO_FAVORITES, trips: Trip[] = [], visits: Visits = NO_VISITS): string =>
  JSON.stringify({ ...notes, favorites: { version: 1, museums, artworks }, trips, visits }, null, 2)

/** Null when any part cannot be read. The first backup files had only notes. */
export function readBackup(text: string): Backup | null {
  const notes = readNotes(text)
  if (!notes) return null
  const parts = JSON.parse(text) as { favorites?: unknown; trips?: unknown; visits?: unknown }
  const favorites = parts.favorites === undefined ? NO_FAVORITES : readFavorites(parts.favorites)
  const trips = parts.trips === undefined ? [] : Array.isArray(parts.trips) ? parts.trips.map(readTrip) : [null]
  const visits = parts.visits === undefined ? NO_VISITS : readVisits(parts.visits)
  if (!favorites || !visits || !trips.every((trip) => trip !== null) || new Set(trips.map(({ id }) => id)).size < trips.length) return null
  return { notes, favorites, trips, visits }
}

const same = (a: Note, b: Note) => a.museum_id === b.museum_id && a.kind === b.kind && a.text === b.text

/** Adds the notes of a backup that are not here. A note that was changed since the backup stays, and the old one is added beside it.
 * `trips` are the trips that came back with it: what was done in them comes back too. */
export function restore(saved: Notes, backup: Notes, trips: string[] = []): Notes {
  const missing = backup.notes.filter((note) => !saved.notes.some((other) => same(note, other)))
  const undone = trips.filter((id) => backup.done[id]?.length && !saved.done[id]?.length)
  if (!missing.length && !undone.length) return saved
  if (saved.notes.length + missing.length > MAX_NOTES) throw new Refused(`This site keeps ${MAX_NOTES} notes at most, so the backup was not restored.`)
  const taken = new Set(saved.notes.map(({ id }) => id))
  const notes = [...saved.notes, ...missing.map((note) => (taken.has(note.id) ? { ...note, id: crypto.randomUUID() } : note))]
  // A note can have another ID here than in the backup.
  const here = (id: string) => {
    const old = backup.notes.find((note) => note.id === id)
    return old && notes.find((note) => same(note, old))?.id
  }
  return { ...saved, notes, done: { ...saved.done, ...Object.fromEntries(undone.map((trip) => [trip, backup.done[trip].map(here).filter((id) => id !== undefined)])) } }
}

export const noteCount = (count: number) => `${count} ${count === 1 ? 'note' : 'notes'}`
