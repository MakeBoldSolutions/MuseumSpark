import { Link, useNavigate } from 'react-router-dom'
import { useTrips } from './context'
import { Town } from './StepWhere'
import { addCity, addTrip, freeName, newTrip } from './trips'
import { useTowns } from './useTowns'

/** The start of a trip. Nothing is saved until there is a city. */
export default function NewTripPage() {
  const { saved, update } = useTrips()
  const navigate = useNavigate()
  const { towns, failed } = useTowns(true)
  const start = (town: string) => {
    if (!town) return
    const trip = newTrip(freeName(saved.trips))
    if (update((now) => addCity(addTrip(now, trip), trip.id, town))) navigate(`/trips/${trip.id}?step=where`, { replace: true })
  }
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Plan a trip</h1>
        <p className="mt-2 text-muted">Pick a city, pick museums, arrange your days and take the plan with you. You need no account.</p>
      </header>
      <div className="rounded-lg border border-line bg-panel p-5 shadow-sm">
        <Town label="Which city do you want to visit?" chosen="" towns={towns} onChoose={start} />
        <p className="mt-2 text-sm text-muted">You can add more cities next.</p>
        {failed && <p className="mt-2 text-sm text-danger">The list of towns could not be loaded. Check your connection and reload the page.</p>}
      </div>
      <p className="text-sm text-muted">Looking for certain art first? <Link to="/search" className="text-brand hover:underline">Find art</Link> and choose “Add to trip” beside a museum.</p>
    </div>
  )
}
