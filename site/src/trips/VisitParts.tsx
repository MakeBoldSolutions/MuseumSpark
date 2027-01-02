import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usePlan, useVisits } from './context'
import type { Hiding } from './hideVisited'
import { museumCount, type Trip } from './trips'
import { dateOfDay, FIRST_DATE, localDate, removeVisit, setVisit, showDate, visitOf, wrongDate, type Visit, type VisitedMuseum } from './visits'

/** Marks a museum as visited, or takes that back. */
export function VisitButton({ museum: { museum_id, museum_name }, compact = false }: { museum: VisitedMuseum; compact?: boolean }) {
  const { saved, update, available } = useVisits()
  if (!available) return null
  const visit = visitOf(saved, museum_id)
  const click = () => {
    if (!visit) update((now) => setVisit(now, { museum_id, museum_name }))
    else update((now) => removeVisit(now, museum_id), { text: `${museum_name} is no longer marked as visited.`, undo: (now) => setVisit(now, visit, visit.date) })
  }
  return (
    <button type="button" aria-pressed={Boolean(visit)} aria-label={`Visited: ${museum_name}`} title={visit ? 'Visited' : 'Mark as visited'} onClick={click}
      className={compact
        ? `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-lg hover:bg-tint ${visit ? 'bg-success-tint font-bold text-success' : 'text-muted'}`
        : `inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium ${visit ? 'border-success bg-success-tint text-success' : 'border-brand/30 bg-panel text-brand hover:bg-tint'}`}>
      <span aria-hidden="true">✓</span>
      {!compact && (visit ? 'Visited' : 'Mark as visited')}
    </button>
  )
}

/** The date of a visit, to change or to leave empty. */
export function VisitDate({ visit }: { visit: Visit }) {
  const { update } = useVisits()
  // What is in the field while someone types. A year goes through 0002, 0020 and 0202 before it is 2024.
  const [typed, setTyped] = useState<string | null>(null)
  const [wrong, setWrong] = useState('')
  const keep = (date: string) => update((now) => setVisit(now, visit, date))
  const id = `visited-${visit.museum_id}`
  return (
    <div className="text-sm">
      <label className="flex flex-wrap items-center gap-2 text-ink">
        <span>Date <span className="text-muted">(optional)</span><span className="sr-only"> of your visit to {visit.museum_name}</span></span>
        <input type="date" min={FIRST_DATE} max={localDate()} value={typed ?? visit.date} aria-invalid={Boolean(wrong)} aria-describedby={wrong ? id : undefined}
          onChange={({ target: { value } }) => {
            setTyped(value)
            setWrong('')
            // An empty value can also be half a date, so it waits until the visitor leaves the field.
            if (value && !wrongDate(value) && keep(value)) setTyped(null)
          }}
          onBlur={({ target: { value, validity } }) => {
            if (typed === null) return
            const problem = validity?.badInput ? 'This date is not complete.' : wrongDate(value)
            setWrong(problem && `${problem} The date was not changed.`)
            if (!problem) keep(value)
            setTyped(null)
          }}
          className="rounded-md border border-line bg-panel px-2 py-1.5 text-ink" />
      </label>
      <p id={id} role="alert" className="text-danger empty:hidden">{wrong}</p>
    </div>
  )
}

/** On the page of a museum. */
export function MuseumVisit({ museum }: { museum: VisitedMuseum }) {
  const { saved, available } = useVisits()
  const visit = available && visitOf(saved, museum.museum_id)
  return visit ? <VisitDate key={visit.museum_id} visit={visit} /> : null
}

/** Says in a list that a museum was visited. */
export function VisitedText({ id }: { id: string }) {
  const { saved } = useVisits()
  const visit = visitOf(saved, id)
  return visit ? <span className="text-sm font-medium text-success">Visited{visit.date && ` ${showDate(visit.date)}`}</span> : null
}

/** For a list. `hidden` is how many museums it leaves out now. */
export function HideVisited({ hiding: { visited, hide, setHide }, hidden }: { hiding: Hiding; hidden: number }) {
  if (!visited.size) return null
  return (
    <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
      <input type="checkbox" checked={hide} onChange={(event) => setHide(event.target.checked)} className="h-4 w-4 shrink-0 accent-brand" />
      Hide visited{hide && ` (${museumCount(hidden)} hidden)`}
    </label>
  )
}

/**
 * Asks about the museums of days that are over, and about those that are `done` today without a visit: the account could not be changed at that moment.
 * Nothing is marked before the visitor says so.
 */
export function PastStops({ trip, today, done = [] }: { trip: Trip; today: string; done?: string[] }) {
  const { saved, update, available, problem } = useVisits()
  const { place } = usePlan()
  // Those that are marked here stay in the list, so that a mistake can be taken back.
  const [marked, setMarked] = useState<string[]>([])
  if (!available || problem || place === 'copy' || !trip.start || !trip.days) return null
  const over = dateOfDay(trip.start, trip.days) < today
  const stops = trip.stops.map((stop) => ({ ...stop, date: dateOfDay(trip.start, stop.day) }))
    .filter(({ museum_id, date }) => (date ? date < today : over) || done.includes(museum_id)).filter(({ museum_id }) => marked.includes(museum_id) || !visitOf(saved, museum_id))
  if (!stops.length) return null
  return (
    <section aria-labelledby="past-title" className="space-y-2 rounded-lg border border-line bg-panel p-4 text-sm shadow-sm print:hidden">
      <h3 id="past-title" className="text-base font-semibold text-ink">Did you visit {stops.length === 1 ? 'this museum' : 'these museums'}?</h3>
      <p className="text-muted">Lists then say that you have been there, and can leave {stops.length === 1 ? 'it' : 'them'} out next time. <Visited /></p>
      <ul className="divide-y divide-line">
        {stops.map((stop) => {
          const visit = visitOf(saved, stop.museum_id)
          return (
            <li key={stop.museum_id} className="flex items-center gap-3 py-2">
              <span className="mr-auto min-w-0 text-ink">{stop.museum_name}{stop.date && <span className="text-muted"> · {showDate(stop.date)}</span>}</span>
              <button type="button" aria-pressed={Boolean(visit)} aria-label={`Visited: ${stop.museum_name}`}
                onClick={() => { if (update((now) => (visit ? removeVisit(now, stop.museum_id) : setVisit(now, stop, stop.date)))) setMarked((now) => [...now, stop.museum_id]) }}
                className={`shrink-0 rounded-md border px-3 py-1.5 font-medium ${visit ? 'border-success bg-success-tint text-success' : 'border-line bg-panel text-ink hover:bg-soft'}`}>{visit ? '✓ Visited' : 'Visited'}</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const Visited = () => <Link to="/visited" className="text-brand hover:underline">All your visits</Link>
