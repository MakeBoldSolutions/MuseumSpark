import { Link, useLocation } from 'react-router-dom'
import { useTrips } from './context'
import { addStop, addTrip, freeName, newTrip, removeStop } from './trips'

const NEW = 'new'

/** What just happened to a trip, with a way back. It goes in a live region. */
export default function TripNotice() {
  const { saved, notice, setNotice, update } = useTrips()
  const { pathname } = useLocation()
  if (!notice) return null
  const { text, undo, added } = notice

  const sendTo = (value: string) => {
    if (!added || !value) return
    const target = value === NEW ? newTrip(freeName(saved.trips)) : saved.trips.find((trip) => trip.id === value)
    if (!target) return
    update((now) => removeStop(addStop(value === NEW ? addTrip(now, target) : now, target.id, added), added.trip, added.museum_id), {
      text: `${added.museum_name} is in ${target.name}.`,
      undo: (now) => removeStop(now, target.id, added.museum_id), added: { ...added, trip: target.id },
    })
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 rounded-t-lg border border-line bg-panel px-4 py-3 text-sm text-ink shadow-lg">
      <span className="mr-auto min-w-0">{text}</span>
      {undo && <button type="button" onClick={() => { if (update(undo)) setNotice(null) }} className="font-medium text-brand hover:underline">Undo</button>}
      {added && (
        <select aria-label="Put it in another trip" value="" onChange={(event) => sendTo(event.target.value)} className="max-w-40 rounded-md border border-line bg-panel px-2 py-1 text-sm">
          <option value="">Another trip…</option>
          {saved.trips.filter(({ id, stops }) => id !== added.trip && !stops.some((stop) => stop.museum_id === added.museum_id))
            .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          <option value={NEW}>New trip</option>
        </select>
      )}
      {added && pathname !== `/trips/${added.trip}` && <Link to={`/trips/${added.trip}`} className="font-medium text-brand hover:underline">Open trip</Link>}
      <button type="button" onClick={() => setNotice(null)} className="font-medium text-brand hover:underline">Close</button>
    </div>
  )
}
