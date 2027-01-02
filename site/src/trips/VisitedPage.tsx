import { Link } from 'react-router-dom'
import { usePlan, useVisits } from './context'
import { museumCount } from './trips'
import { useMuseumFacts } from './useMuseumFacts'
import { inOrder } from './visits'
import { VisitButton, VisitDate } from './VisitParts'

/** All visits of the account, or those in this browser. */
export default function VisitedPage() {
  const { saved: { visits }, problem, startOver, available } = useVisits()
  const { place } = usePlan()
  const { facts } = useMuseumFacts()

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Visited museums</h1>
        <p className="mt-2 max-w-3xl text-muted">Where you have been, the last visit first. Lists of museums can leave these out. There is one date for each museum: after another visit, change it.</p>
      </header>
      {!available && <p role="alert" className="rounded-md bg-warning-tint p-4 text-warning">Your account does not keep visits yet. Visits that you marked without signing in are still in this browser.</p>}
      {problem === 'blocked' && <p role="alert" className="rounded-md bg-warning-tint p-4 text-warning">Your browser does not let this site keep anything, so visits cannot be saved. Allow site data for this site, or use another browser.</p>}
      {problem === 'unreadable' && (
        <div role="alert" className="space-y-3 rounded-md bg-warning-tint p-4 text-warning">
          <p>The visits in this browser cannot be read. They may come from a newer version of this site, so reload the page first. We have not changed them.</p>
          <button type="button" onClick={startOver} className="rounded-md border border-warning px-3 py-1.5 text-sm font-medium">Delete them and start again</button>
        </div>
      )}
      {available && !problem && (visits.length === 0 ? (
        <p className="rounded-lg border border-line bg-panel p-6 text-ink">No visits yet. Open a museum and choose “Mark as visited”. “Done” on the day of a <Link to="/trips" className="text-brand hover:underline">trip</Link> does it too.</p>
      ) : (
        <>
          <p role="status" className="text-sm text-muted">{museumCount(visits.length)}</p>
          <ul aria-label="Visited museums" className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
            {inOrder(visits).map((visit) => {
              const museum = facts?.get(visit.museum_id)?.museum
              return (
                <li key={visit.museum_id} className="flex items-start gap-3 p-4">
                  <div className="mr-auto min-w-0 space-y-2">
                    <p>
                      {museum ? <Link to={`/museums/${visit.museum_id}`} className="font-medium text-brand hover:underline">{museum.museum_name}</Link> : <span className="font-medium text-ink">{visit.museum_name}</span>}
                      {museum && <span className="block text-sm text-muted">{museum.city}, {museum.state_province}</span>}
                      {facts && !museum && <span className="text-sm text-muted"> (no longer listed)</span>}
                    </p>
                    <VisitDate visit={visit} />
                  </div>
                  <VisitButton museum={visit} compact />
                </li>
              )
            })}
          </ul>
        </>
      ))}
      <p className="text-sm text-muted">{place === 'browser' ? 'Visits are kept in this browser only. If you clear its data, they are gone. ' : 'Visits are kept in your account. '}They are in the <Link to="/trips" className="text-brand hover:underline">backup file</Link>, and never in the link of a trip.</p>
    </div>
  )
}
