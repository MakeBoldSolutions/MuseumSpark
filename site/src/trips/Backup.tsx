import { useRef, type ChangeEvent } from 'react'
import { addFavorites, countOf, favoriteCount, type BrowserFavorites } from '../members/browserFavorites'
import { useMembers } from '../members/context'
import { useNotes, useTrips } from './context'
import { noteCount, readBackup, restore, writeBackup, type Notes } from './notes'
import { addTrip, type Trip } from './trips'

const MAX_FILE = 20_000_000
const button = 'rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft'

const tripCount = (count: number) => `${count} ${count === 1 ? 'trip' : 'trips'}`

function download(notes: Notes, favorites: BrowserFavorites, trips: Trip[]) {
  const url = URL.createObjectURL(new Blob([writeBackup(notes, favorites, trips)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `museumspark-backup-${new Date().toLocaleDateString('sv')}.json`
  link.click()
  // The browser may still be reading it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** One file with the trips, notes and favorites of this browser. Favorites of an account are not in it. */
export default function Backup() {
  const notes = useNotes()
  const { browser } = useMembers()
  const trips = useTrips()
  const { setNotice } = trips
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
    }))
    if (back.length) added.unshift(tripCount(back.length))
    const rest = kept ? ` ${tripCount(kept)} that you changed since ${kept === 1 ? 'was' : 'were'} left as ${kept === 1 ? 'it is' : 'they are'}.` : ''
    if (added.length) setNotice({ text: `Restored: ${added.join(', ')}.${rest}${done ? '' : ' The rest could not be saved.'}` })
    else if (done) setNotice({ text: `Everything in this file is already here.${rest}` })
  }

  const some = notes.saved.notes.length + countOf(browser.saved) + trips.saved.trips.length > 0
  // A file without the part that cannot be read would look complete.
  const whole = !notes.problem && !browser.problem && !trips.problem
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-sm text-muted">A backup is one file with the trips, museum notes and favorites in this browser. Restoring adds what is missing and replaces nothing.</p>
      <div className="flex flex-wrap gap-3">
        {some && whole && <button type="button" onClick={() => download(notes.saved, browser.saved, trips.saved.trips)} className={button}>Download a backup</button>}
        <button type="button" onClick={() => file.current?.click()} className={button}>Restore a backup</button>
        <input ref={file} type="file" accept=".json,application/json" aria-label="Backup file" onChange={(event) => void open(event)} className="hidden" />
      </div>
    </div>
  )
}
