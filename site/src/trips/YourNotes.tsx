import { useNotes } from './context'
import { MuseumNotes } from './NoteParts'
import { noteCount } from './notes'
import { museumCount } from './trips'

/** All notes of the account or in this browser, those on museums the site no longer has among them. */
export default function YourNotes() {
  const { saved, problem, startOver } = useNotes()
  const museums = [...new Map(saved.notes.map(({ museum_id, museum_name }) => [museum_id, { museum_id, museum_name }])).values()]
    .sort((a, b) => a.museum_name.localeCompare(b.museum_name))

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
          <p className="max-w-3xl text-muted">Write a note on a museum once, and every trip with that museum shows it.</p>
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
        </>
      )}
    </section>
  )
}
