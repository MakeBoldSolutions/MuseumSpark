import { useNavigate } from 'react-router-dom'
import { loadPlaces } from '../lib/api'
import { findPlaces } from '../lib/search'
import { useTrips } from './context'
import { addCity, addStop, addTrip, freeName, newTrip, openDay, removeStop, setDay, staysOf, type Trip } from './trips'

type Museum = { museum_id: string; museum_name: string; city?: string | null; state_province?: string | null }
const NEW = 'new'
const has = (trip: Trip, id: string) => trip.stops.some((stop) => stop.museum_id === id)

/** Adds a museum to a trip, or takes it out again. Without a trip it starts one in the museum's city. Needs no account. */
export default function AddToTrip({ museum, compact = false }: { museum: Museum; compact?: boolean }) {
  const { saved: { trips }, update } = useTrips()
  const navigate = useNavigate()
  const { museum_id, museum_name } = museum
  const count = trips.filter((trip) => has(trip, museum_id)).length

  const start = async () => {
    // Without the list of towns the trip starts without a city, which is asked first.
    const places = await loadPlaces().catch(() => [])
    const town = museum.city ? findPlaces(places, `${museum.city} ${museum.state_province ?? ''}`, 1)[0] : undefined
    const trip = newTrip(freeName(trips))
    const done = update((now) => {
      let next = addStop(addTrip(now, trip), trip.id, museum)
      if (town) next = addCity(next, trip.id, town.label)
      return { ...next, trips: next.trips.map((other) => (other.id === trip.id ? setDay(other, museum_id, openDay(other, staysOf(other)[0])) : other)) }
    }, { text: `${museum_name} is in your new trip.` })
    if (done) navigate(`/trips/${trip.id}?step=where`)
  }
  const toggle = (trip: Trip) => {
    if (has(trip, museum_id)) {
      const at = trip.stops.findIndex((stop) => stop.museum_id === museum_id)
      const before = { stop: trip.stops[at], at }
      update((now) => removeStop(now, trip.id, museum_id), {
        text: `${museum_name} is no longer in ${trip.name}.`, undo: (now) => addStop(now, trip.id, before.stop, before),
      })
    } else {
      update((now) => addStop(now, trip.id, museum), {
        text: `${museum_name} is in ${trip.name}.`, undo: (now) => removeStop(now, trip.id, museum_id), open: trip.id,
      })
    }
  }

  const look = `shrink-0 whitespace-nowrap rounded-md border border-brand/30 text-sm font-medium text-brand hover:bg-tint ${count ? 'bg-tint' : 'bg-panel'} ${compact ? 'h-9 px-2' : 'px-4 py-2'}`
  if (trips.length > 1) {
    return (
      <select value="" aria-label={`Add to a trip: ${museum_name}`} className={`${look} max-w-44`}
        onChange={({ target: { value } }) => {
          const trip = trips.find(({ id }) => id === value)
          if (trip) toggle(trip)
          else void start()
        }}>
        <option value="" disabled>{count ? `✓ In ${count === 1 ? 'a trip' : `${count} trips`}` : '+ Add to trip'}</option>
        {trips.map((trip) => <option key={trip.id} value={trip.id}>{has(trip, museum_id) ? `Remove from ${trip.name}` : `Add to ${trip.name}`}</option>)}
        <option value={NEW}>Start a new trip</option>
      </select>
    )
  }
  const trip = trips.at(0)
  const text = count ? `In ${trip?.name}` : trip ? `Add to ${trip.name}` : 'Add to trip'
  return (
    <button type="button" aria-pressed={trip ? count > 0 : undefined} aria-label={`${trip ? `In ${trip.name}` : 'Start a trip with'}: ${museum_name}`} title={text}
      onClick={() => (trip ? toggle(trip) : void start())} className={`inline-flex items-center gap-1 ${look}`}>
      <span aria-hidden="true">{count ? '✓' : '+'}</span>
      {compact ? (count ? 'In trip' : 'Add to trip') : text}
    </button>
  )
}
