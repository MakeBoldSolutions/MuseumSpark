import { Link } from 'react-router-dom'
import { useSavedSite } from '../offline/offline'
import Backup from './Backup'
import { useMembers } from '../members/context'
import { usePlan, useTrips, useVisits } from './context'
import { museumCount, route, summary } from './trips'
import { RunningTrips } from './Today'
import YourNotes from './YourNotes'

/** All trips of the account, or those in this browser. */
export default function TripsPage() {
  const { saved, problem, startOver } = useTrips()
  const { place } = usePlan()
  const { status } = useMembers()
  const { saved: { visits } } = useVisits()
  const savedSite = useSavedSite(saved.trips.length > 0)

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold text-ink sm:text-4xl">Trips</h1>
          <p className="mt-2 max-w-3xl text-muted">Pick a city, pick museums, arrange your days and take the plan with you.{place === 'browser' && ' You need no account.'}</p>
        </div>
        {!problem && <Link to="/trips/new" className="rounded-md bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-deep">Plan a trip</Link>}
      </header>

      <RunningTrips />

      {problem === 'blocked' && <p role="alert" className="rounded-md bg-warning-tint p-4 text-warning">Your browser does not let this site keep anything, so trips cannot be saved. Allow site data for this site, or use another browser.</p>}
      {problem === 'unreadable' && (
        <div role="alert" className="space-y-3 rounded-md bg-warning-tint p-4 text-warning">
          <p>The trips in this browser cannot be read. They may come from a newer version of this site, so reload the page first. We have not changed them.</p>
          <button type="button" onClick={startOver} className="rounded-md border border-warning px-3 py-1.5 text-sm font-medium">Delete them and start again</button>
        </div>
      )}

      {!problem && (saved.trips.length === 0 ? (
        <p className="rounded-lg border border-line bg-panel p-6 text-ink">
          {place !== 'browser' ? 'No trips in your account yet.' : status === 'checking' ? 'Loading your account…' : 'No trips yet.'} “Plan a trip” starts with a city. You can also choose “Add to trip” beside any museum.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
          {saved.trips.map((trip) => (
            <li key={trip.id} className="p-4">
              <Link to={`/trips/${trip.id}`} className="font-medium text-brand hover:underline">{trip.name}</Link>
              <p className="text-sm text-muted">{summary(trip)}</p>
              {route(trip) && <p className="text-sm text-muted">{route(trip)}</p>}
            </li>
          ))}
        </ul>
      ))}
      {savedSite && <p className="text-sm text-muted">Your trips also open without a signal.</p>}

      <YourNotes />
      <section aria-labelledby="visited-title" className="space-y-3">
        <h2 id="visited-title" className="text-2xl font-semibold text-ink">Visited museums</h2>
        <p className="max-w-3xl text-muted">{visits.length ? `You have been to ${museumCount(visits.length)}.` : 'Mark where you have been, and lists of museums can leave those out.'} <Link to="/visited" className="text-brand hover:underline">See your visits</Link></p>
      </section>
      {problem !== 'blocked' && (
        <section aria-labelledby="backup-title" className="space-y-3">
          <h2 id="backup-title" className="text-2xl font-semibold text-ink">Backup</h2>
          <p className="max-w-3xl text-muted">{place === 'browser' ? 'Trips, notes and visits are kept in this browser only. If you clear its data, they are gone, so download a backup now and then.'
            : 'Your trips, notes and visits are in your account. A backup on your own device is an extra copy.'}</p>
          <Backup />
        </section>
      )}
    </div>
  )
}
