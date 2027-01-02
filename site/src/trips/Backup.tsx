import { useRef, type ChangeEvent } from 'react'
import { download } from '../lib/download'
import { addFavorites, countOf, favoriteCount, type BrowserFavorites } from '../members/browserFavorites'
import { useMembers } from '../members/context'
import { useNotes, usePlan, useTrips, useVisits } from './context'
import { noteCount, readBackup, restore, writeBackup, type Notes } from './notes'
import { addTrip, tripCount, type Trip } from './trips'
import { addVisits, visitCount, type Visits } from './visits'

const MAX_FILE = 20_000_000
const button = 'rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft'

const save = (notes: Notes, favorites: BrowserFavorites, trips: Trip[], visits: Visits) =>
  download(`museumspark-backup-${new Date().toLocaleDateString('sv')}.json`, 'application/json', writeBackup(notes, favorites, trips, visits))

/** One file with the trips, notes and visits on the page, of this browser or of the account, and the favorites in this browser. Favorites of an account are not in it. */
export default function Backup() {
  const notes = useNotes()
  const { browser } = useMembers()
  const trips = useTrips()
  const visits = useVisits()
  const { setNotice } = trips
  const { place } = usePlan()
  const file = useRef<HTMLInputElement>(null)

  const open = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const chosen = target.files?.[0]
    // So that the same file can be chosen again.
    target.value = ''
    if (!chosen) return
    const backup = chosen.size > MAX_FILE ? null : readBackup(await chosen.text().catch(() => ''))
    if (!backup) {
      setNotice({ text: `${chosen.name} is not a backup from this site, or it is damaged. Nothing was changed.` })
      return
    }
    const added: string[] = []
    let before = 0
    // Trips first: what was done in them comes with the notes. Each part says it when it cannot be saved.
    let back: string[] = []
    let kept = 0
    const done = (!backup.trips.length || trips.update((now) => {
      back = backup.trips.filter(({ id }) => !now.trips.some((trip) => trip.id === id)).map(({ id }) => id)
      kept = backup.trips.filter((trip) => now.trips.some((other) => other.id === trip.id && JSON.stringify(other) !== JSON.stringify(trip))).length
      return backup.trips.reduce((next, trip) => addTrip(next, trip, next.trips.length), now)
    })) && (!backup.notes.notes.length || notes.update((now) => { before = now.notes.length; return restore(now, backup.notes, back) }, ({ notes }) => {
      if (notes.length > before) added.push(noteCount(notes.length - before))
      return null
    })) && (!countOf(backup.favorites) || browser.update((now) => { before = countOf(now); return addFavorites(now, backup.favorites) }, (now) => {
      if (countOf(now) > before) added.push(favoriteCount(countOf(now) - before))
      return null
    })) && (!backup.visits.visits.length || visits.update((now) => { before = now.visits.length; return addVisits(now, backup.visits.visits) }, (now) => {
      if (now.visits.length > before) added.push(visitCount(now.visits.length - before))
      return null
    }))
    if (back.length) added.unshift(tripCount(back.length))
    const rest = kept ? ` ${tripCount(kept)} that you changed since ${kept === 1 ? 'was' : 'were'} left as ${kept === 1 ? 'it is' : 'they are'}.` : ''
    if (added.length) setNotice({ text: `Restored: ${added.join(', ')}.${rest}${done ? '' : ' The rest could not be saved.'}` })
    else if (done) setNotice({ text: `Everything in this file is already here.${rest}` })
  }

  const some = notes.saved.notes.length + countOf(browser.saved) + trips.saved.trips.length + visits.saved.visits.length > 0
  // A file without the part that cannot be read would look complete.
  const whole = !notes.problem && !browser.problem && !trips.problem && !visits.problem
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-sm text-muted">A backup is one file with the trips{place === 'browser' ? ', museum notes, visits and favorites in this browser' : ', museum notes and visits of your account. The favorites of your account are not in it'}. Restoring adds what is missing and replaces nothing.</p>
      <div className="flex flex-wrap gap-3">
        {some && whole && <button type="button" onClick={() => save(notes.saved, browser.saved, trips.saved.trips, visits.saved)} className={button}>Download a backup</button>}
        <button type="button" onClick={() => file.current?.click()} className={button}>Restore a backup</button>
        <input ref={file} type="file" accept=".json,application/json" aria-label="Backup file" onChange={(event) => void open(event)} className="hidden" />
      </div>
    </div>
  )
}
