import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { loadPlaces } from '../lib/api'
import type { Place } from '../lib/search'
import { useSavedSite } from '../offline/offline'
import { useTrips } from './context'
import TripStops from './TripStops'
import { addTrip, readLink, route, summary } from './trips'
import { useMuseumFacts } from './useMuseumFacts'

/** A trip from a link. Nothing is saved until the visitor asks for it, and it never replaces a trip they have. */
export default function SharedTripPage() {
  const { hash } = useLocation()
  const { saved, update } = useTrips()
  const navigate = useNavigate()
  const { facts, failed } = useMuseumFacts()
  const [places, setPlaces] = useState<Place[] | null>(null)
  const trip = useMemo(() => readLink(hash), [hash])

  useSavedSite(Boolean(trip))
  const hasTown = Boolean(trip?.town || trip?.nights.some(Boolean))
  useEffect(() => {
    // Without them only distances from the towns are missing.
    if (hasTown) loadPlaces().then(setPlaces).catch(() => undefined)
  }, [hasTown])

  if (!trip) {
    return (
      <div className="space-y-3 rounded-lg border border-line bg-panel p-6 text-ink">
        <h1 className="text-2xl font-bold">This link does not work</h1>
        <p>Part of the trip is missing or damaged. This can happen when a message cuts off a long link. Ask for the link again.</p>
        <p>Your own trips have not changed. <Link to="/trips" className="text-brand hover:underline">Your trips</Link></p>
      </div>
    )
  }
  const save = () => {
    if (update((now) => addTrip(now, trip), { text: `${trip.name} is in your trips.` })) navigate(`/trips/${trip.id}`, { replace: true })
  }
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-4">
        <div className="mr-auto min-w-0">
          <p className="text-sm text-muted">A trip someone shared</p>
          <h1 className="text-3xl font-bold break-words text-ink sm:text-4xl">{trip.name}</h1>
          <p className="mt-1 text-muted">{summary(trip)}{!route(trip) && trip.town && ` · Starts in ${trip.town}`}</p>
          {route(trip) && <p className="text-muted">{route(trip)}</p>}
        </div>
        <button type="button" onClick={save} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep print:hidden">Save to my trips</button>
      </header>
      {trip.note && <p className="whitespace-pre-wrap break-words rounded-lg border border-line bg-panel p-4 text-ink">{trip.note}</p>}
      {failed && <p className="text-danger">Museum details could not be loaded. Check your connection and reload the page.</p>}
      {trip.stops.length === 0 && <p className="text-ink">This trip has no museums yet.</p>}
      {(trip.stops.length > 0 || trip.days > 0) && <TripStops trip={trip} facts={facts} cards={saved.cards} places={places} />}
      <p className="text-sm text-muted print:hidden">Save it to change it. Until then it is only in the link.</p>
    </div>
  )
}
