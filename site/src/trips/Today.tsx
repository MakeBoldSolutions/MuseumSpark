import { Link } from 'react-router-dom'
import { External } from '../components/PageParts'
import type { Place } from '../lib/search'
import TripStops, { type StopNotes } from './TripStops'
import { dayOn, useDone, useToday } from './running'
import { usePlan, useTrips, useVisits } from './context'
import { PastStops } from './VisitParts'
import { addressOf, dayTitle, daysOf, destination, directions, museumCount, townsOf, type Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'

/** One day of a trip that is running, to use on the road. */
export default function Today({ trip, day, today, facts, cards, places, notes }: {
  trip: Trip
  day: number
  today: string
  facts: MuseumFacts | null
  cards: string[]
  places: Place[] | null
  notes: StopNotes
}) {
  const { done, toggle } = useDone(trip, today)
  const { available } = useVisits()
  const { place } = usePlan()
  const days = daysOf(trip)
  const { stops } = days[day - 1]
  const next = stops.find(({ museum_id }) => !done.includes(museum_id))
  const museum = next && facts?.get(next.museum_id)?.museum
  const loose = trip.stops.filter((stop) => !stop.day).length
  return (
    <>
      <div role="status">
        {stops.length > 0 && (
          <p className="text-lg text-ink">{next ? <>Next: <strong className="font-semibold">{museum?.museum_name ?? next.museum_name}</strong></> : 'Everything for today is done.'}</p>
        )}
      </div>
      {museum && <p className="text-sm"><External href={directions(destination(museum))}>Directions from where you are</External></p>}
      {stops.length > 0 && available && <p className="text-sm text-muted print:hidden">{place === 'copy' ? '“Done” works without your account, but does not mark a visit now. This trip asks about it once your account can be reached.' : '“Done” also marks the museum as visited today.'}</p>}
      <TripStops trip={trip} facts={facts} cards={cards} places={places} notes={notes} today={{ day, done, toggle }} />
      <PastStops trip={trip} today={today} done={done} />
      <Tomorrow trip={trip} day={day + 1} facts={facts} />
      {loose > 0 && <p className="text-sm text-muted">{museumCount(loose)} {loose === 1 ? 'has' : 'have'} no day yet. <Link to="?step=days" className="text-brand hover:underline">See the whole trip</Link></p>}
    </>
  )
}

function Tomorrow({ trip, day, facts }: { trip: Trip; day: number; facts: MuseumFacts | null }) {
  const part = day <= trip.days ? daysOf(trip)[day - 1] : null
  const first = part?.stops[0]
  const museum = first && facts?.get(first.museum_id)?.museum
  return (
    <section aria-label="Tomorrow" className="rounded-lg border border-line bg-panel p-4 text-sm text-ink">
      <h2 className="text-base font-semibold">Tomorrow</h2>
      {!part ? <p>Today is the last day of this trip.</p> : (
        <>
          <p className="text-muted">{[dayTitle(trip, day), townsOf(part)].filter(Boolean).join(' · ')}</p>
          <p>{first ? <>First stop: <strong className="font-medium">{museum?.museum_name ?? first.museum_name}</strong>{museum && <>, {addressOf(museum)}</>}</> : 'No museums on this day yet.'}</p>
        </>
      )}
    </section>
  )
}

/** Links to the day of every trip that is running. */
export function RunningTrips() {
  const { saved } = useTrips()
  const today = useToday()
  const running = saved.trips.filter((trip) => dayOn(trip, today))
  if (!running.length) return null
  return (
    <ul className="space-y-2">
      {running.map((trip) => {
        const part = daysOf(trip)[dayOn(trip, today) - 1]
        return (
          <li key={trip.id}>
            <Link to={`/trips/${trip.id}?step=today`} className="block rounded-lg border border-brand/30 bg-tint p-4 hover:border-brand">
              <span className="font-semibold text-brand">Today in {trip.name}</span>
              <span className="block text-sm text-ink">{[part.title, townsOf(part), part.stops.length > 0 && museumCount(part.stops.length)].filter(Boolean).join(' · ')}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
