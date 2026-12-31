import { useTrips } from './context'
import { addStop, addTrip, currentTrip, freeName, newTrip, removeStop } from './trips'

/** Adds a museum to the trip the visitor last worked on, or takes it out again. Needs no account. */
export default function AddToTrip({ museum: { museum_id, museum_name }, compact = false }: { museum: { museum_id: string; museum_name: string }; compact?: boolean }) {
  const { saved, update } = useTrips()
  const trip = currentTrip(saved)
  const at = trip?.stops.findIndex((stop) => stop.museum_id === museum_id) ?? -1

  const click = () => {
    if (trip && at >= 0) {
      const before = { stop: trip.stops[at], at }
      update((now) => removeStop(now, trip.id, museum_id), {
        text: `${museum_name} is no longer in ${trip.name}.`, undo: (now) => addStop(now, trip.id, before.stop, before),
      })
      return
    }
    const target = trip ?? newTrip(freeName([]))
    update((now) => addStop(trip ? now : addTrip(now, target), target.id, { museum_id, museum_name }), {
      text: `${museum_name} is in ${target.name}.`,
      undo: (now) => removeStop(now, target.id, museum_id), added: { museum_id, museum_name, trip: target.id },
    })
  }

  return (
    <button
      type="button"
      aria-pressed={at >= 0}
      aria-label={`${trip ? `In ${trip.name}` : 'In my trip'}: ${museum_name}`}
      title={at >= 0 ? `In ${trip?.name}` : `Add to ${trip?.name ?? 'a trip'}`}
      onClick={click}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-brand/30 text-sm font-medium text-brand hover:bg-tint ${at >= 0 ? 'bg-tint' : 'bg-panel'} ${compact ? 'h-9 px-2' : 'px-4 py-2'}`}
    >
      <span aria-hidden="true">{at >= 0 ? '✓' : '+'}</span>
      {compact ? 'Trip' : at >= 0 ? `In ${trip?.name}` : 'Add to trip'}
    </button>
  )
}
