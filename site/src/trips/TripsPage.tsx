import { Link, useNavigate } from 'react-router-dom'
import Cards from './Cards'
import { useTrips } from './context'
import { addTrip, currentTrip, freeName, newTrip, route, summary } from './trips'

/** All trips in this browser. */
export default function TripsPage() {
  const { saved, problem, update, startOver } = useTrips()
  const navigate = useNavigate()
  const current = currentTrip(saved)

  const create = () => {
    const trip = newTrip(freeName(saved.trips))
    if (update((now) => addTrip(now, trip))) navigate(`/trips/${trip.id}`)
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold text-ink sm:text-4xl">Trips</h1>
          <p className="mt-2 max-w-3xl text-muted">Collect museums, put them in order and take the plan with you. You need no account.</p>
        </div>
        <button type="button" onClick={create} disabled={Boolean(problem)} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep disabled:opacity-50">New trip</button>
      </header>

      {problem === 'blocked' && <p role="alert" className="rounded-md bg-warning-tint p-4 text-warning">Your browser does not let this site keep anything, so trips cannot be saved. Allow site data for this site, or use another browser.</p>}
      {problem === 'unreadable' && (
        <div role="alert" className="space-y-3 rounded-md bg-warning-tint p-4 text-warning">
          <p>The trips in this browser cannot be read. They may come from a newer version of this site, so reload the page first. We have not changed them.</p>
          <button type="button" onClick={startOver} className="rounded-md border border-warning px-3 py-1.5 text-sm font-medium">Delete them and start again</button>
        </div>
      )}

      {!problem && (saved.trips.length === 0 ? (
        <p className="rounded-lg border border-line bg-panel p-6 text-ink">
          No trips yet. Choose “Trip” beside a museum in <Link to="/search" className="text-brand hover:underline">Find art</Link>, <Link to="/rank" className="text-brand hover:underline">My ranking</Link> or <Link to="/browse" className="text-brand hover:underline">All museums</Link>, and your first trip starts by itself.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
          {saved.trips.map((trip) => (
            <li key={trip.id} className="p-4">
              <Link to={`/trips/${trip.id}`} className="font-medium text-brand hover:underline">{trip.name}</Link>
              <p className="text-sm text-muted">{summary(trip)}{trip === current && saved.trips.length > 1 && ' · Museums you add go here'}</p>
              {route(trip) && <p className="text-sm text-muted">{route(trip)}</p>}
            </li>
          ))}
        </ul>
      ))}

      {!problem && <Cards />}
      {!problem && <p className="text-sm text-muted">Trips are kept in this browser only. If you clear its data, they are gone. The link of a trip opens a copy anywhere, so it is also a backup.</p>}
    </div>
  )
}
