import { Link } from 'react-router-dom'
import { PROGRAM_GUIDE } from '../lib/programs'
import { useTrips } from './context'

/** Which programs the visitor's card is in. It counts for every trip. */
export default function Cards() {
  const { saved: { cards }, update } = useTrips()
  return (
    <fieldset className="rounded-lg border border-line bg-panel p-4 shadow-sm print:hidden">
      <legend className="px-1 font-medium text-ink">My membership card is in</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {Object.keys(PROGRAM_GUIDE).map((id) => (
          <label key={id} className="flex items-center gap-2 py-1 text-sm text-ink">
            <input type="checkbox" checked={cards.includes(id)} className="h-4 w-4 accent-brand"
              onChange={(event) => {
                const on = event.target.checked
                update((now) => ({ ...now, cards: [...now.cards.filter((card) => card !== id), ...(on ? [id] : [])] }))
              }} />
            {id}
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        Each stop then says whether your card is good there. Look for the program’s name on your card. <Link to="/memberships" className="text-brand hover:underline">How memberships work</Link>
      </p>
    </fieldset>
  )
}
