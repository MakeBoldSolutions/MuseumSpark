import { Link, useLocation } from 'react-router-dom'
import { useTrips } from './context'

/** What just happened to a trip, with a way back. It goes in a live region. */
export default function TripNotice() {
  const { notice, setNotice, update } = useTrips()
  const { pathname } = useLocation()
  if (!notice) return null
  const { text, undo, open } = notice
  return (
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 rounded-t-lg border border-line bg-panel px-4 py-3 text-sm text-ink shadow-lg">
      <span className="mr-auto min-w-0">{text}</span>
      {undo && <button type="button" onClick={() => { if (update(undo)) setNotice(null) }} className="font-medium text-brand hover:underline">Undo</button>}
      {open && pathname !== `/trips/${open}` && <Link to={`/trips/${open}?step=days`} className="font-medium text-brand hover:underline">Open trip</Link>}
      <button type="button" onClick={() => setNotice(null)} className="font-medium text-brand hover:underline">Close</button>
    </div>
  )
}
