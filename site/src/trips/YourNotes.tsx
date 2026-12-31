import { useRef, type ChangeEvent } from 'react'
import { useNotes, useTrips } from './context'
import { MuseumNotes } from './NoteParts'
import { noteCount, readNotes, restore, writeBackup, type Notes } from './notes'
import { museumCount } from './trips'

const MAX_FILE = 20_000_000
const button = 'rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft'

function download(notes: Notes) {
  const url = URL.createObjectURL(new Blob([writeBackup(notes)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `museumspark-notes-${new Date().toLocaleDateString('sv')}.json`
  link.click()
  // The browser may still be reading it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** All notes in this browser, those on museums the site no longer has among them, with a backup. */
export default function YourNotes() {
  const { saved, problem, update, startOver } = useNotes()
  const { setNotice } = useTrips()
  const file = useRef<HTMLInputElement>(null)
  const museums = [...new Map(saved.notes.map(({ museum_id, museum_name }) => [museum_id, { museum_id, museum_name }])).values()]
    .sort((a, b) => a.museum_name.localeCompare(b.museum_name))

  const open = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const chosen = target.files?.[0]
    // So that the same file can be chosen again.
    target.value = ''
    if (!chosen) return
    const backup = chosen.size > MAX_FILE ? null : readNotes(await chosen.text().catch(() => ''))
    if (!backup) {
      setNotice({ text: `${chosen.name} is not a backup of notes, or it is damaged. Nothing was changed.` })
      return
    }
    let before = 0
    update((now) => { before = now.notes.length; return restore(now, backup) }, ({ notes }) => {
      const added = notes.length - before
      return { text: added ? `${noteCount(added)} restored.` : 'Every note in this file is already here.' }
    })
  }

  // The part about trips says it when the browser keeps nothing.
  if (problem === 'blocked') return null
  return (
    <section aria-labelledby="notes-title" className="space-y-3">
      <h2 id="notes-title" className="text-2xl font-semibold text-ink">Your museum notes</h2>
      {problem ? (
        <div role="alert" className="space-y-3 rounded-md bg-warning-tint p-4 text-warning">
          <p>The notes in this browser cannot be read. They may come from a newer version of this site, so reload the page first. We have not changed them.</p>
          <button type="button" onClick={startOver} className="rounded-md border border-warning px-3 py-1.5 text-sm font-medium">Delete the notes and start again</button>
        </div>
      ) : (
        <>
          <p className="max-w-3xl text-muted">Write a note on a museum once, and every trip with that museum shows it. Notes are kept in this browser only. If you clear its data, they are gone, so download a backup now and then.</p>
          {museums.length > 0 && (
            <details className="rounded-lg border border-line bg-panel p-4 shadow-sm">
              <summary className="cursor-pointer font-medium text-ink">{noteCount(saved.notes.length)} on {museumCount(museums.length)}</summary>
              <ul className="mt-3 divide-y divide-line">
                {museums.map((museum) => (
                  <li key={museum.museum_id} className="space-y-2 py-4">
                    <h3 className="font-medium text-ink">{museum.museum_name}</h3>
                    <MuseumNotes museum={museum} />
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex flex-wrap gap-3">
            {museums.length > 0 && <button type="button" onClick={() => download(saved)} className={button}>Download a backup</button>}
            <button type="button" onClick={() => file.current?.click()} className={button}>Restore a backup</button>
            <input ref={file} type="file" accept=".json,application/json" aria-label="Backup of notes" onChange={(event) => void open(event)} className="hidden" />
          </div>
        </>
      )}
    </section>
  )
}
