import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import ProgramBadges from '../components/ProgramBadges'
import { External } from '../components/PageParts'
import { describeLimits, PROGRAM_GUIDE } from '../lib/programs'
import { formatDistance, milesBetween, type Place } from '../lib/search'
import type { MuseumListItem, ProgramLimits } from '../lib/types'
import { dayTitle, daysOf, directions, duration, move, visits, type Stop, type Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'

export type StopActions = {
  move: (id: string, step: 1 | -1) => void
  setDay: (id: string, day: number) => void
  setMinutes: (id: string, minutes: number | null) => void
  remove: (id: string) => void
}

const LENGTHS = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480]
const control = 'rounded-md border border-line bg-panel px-2 py-1.5 text-sm text-ink aria-disabled:opacity-40'

/** Some addresses are only a street, which many towns have. */
function addressOf({ street_address: street, city, state_province: state }: MuseumListItem): string {
  return street?.toLowerCase().includes(city.toLowerCase()) ? street : [street, city, state].filter(Boolean).join(', ')
}
const destination = (museum: MuseumListItem) => `${museum.museum_name}, ${addressOf(museum)}`
const pointOf = (museum?: MuseumListItem) => (museum?.latitude != null && museum.longitude != null ? { lat: museum.latitude, lon: museum.longitude } : null)
/** The data has links that are not web addresses, such as "javascript:void(0);". */
const webAddress = (url?: string | null) => (url && /^https?:\/\//i.test(url) ? url : null)

/** The stops of a trip by day. Without `actions` it can only be read. */
export default function TripStops({ trip, facts, cards, town, actions }: {
  trip: Trip
  /** Null while loading. */
  facts: MuseumFacts | null
  cards: string[]
  /** Where the trip starts, once its position is known. */
  town?: Place | null
  actions?: StopActions
}) {
  // A stop that goes to another day is drawn again, so the control that moved it needs the focus back.
  const used = useRef<{ control: string; id: string } | null>(null)
  const status = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (!used.current) return
    const { control, id } = used.current
    used.current = null
    document.getElementById(`${control}-${id}`)?.focus()
    const part = daysOf(trip).find(({ stops }) => stops.some((stop) => stop.museum_id === id))
    const at = part?.stops.findIndex((stop) => stop.museum_id === id) ?? -1
    if (status.current && part) status.current.textContent = `${part.stops[at].museum_name} is number ${at + 1}${part.title && ` of ${part.title}`}`
  }, [trip])
  const following: StopActions | undefined = actions && {
    ...actions,
    move: (id, step) => {
      if (!move(trip, id, step)) return
      used.current = { control: step > 0 ? 'down' : 'up', id };
      actions.move(id, step)
    },
    setDay: (id, day) => { used.current = { control: 'day', id }; actions.setDay(id, day) },
  }
  return (
    <div className="space-y-8">
      <p ref={status} role="status" className="sr-only" />
      {daysOf(trip).map(({ day, title, stops }) => (
        <section key={day} aria-label={title || 'Stops'}>
          {title && <h2 className="text-xl font-semibold text-ink">{title}</h2>}
          <p className="mb-3 text-sm text-muted">{visits(stops)}</p>
          {stops.length === 0 ? <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">No museums on this day yet.</p> : (
            <ol className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
              {stops.map((stop, index) => {
                const before = facts?.get(stops[index - 1]?.museum_id)?.museum
                // Where a later day starts is not known: it is wherever the visitor slept.
                const first = index === 0 && day === (trip.days ? 1 : 0)
                return (
                  <StopRow key={stop.museum_id} number={index + 1} stop={stop} trip={trip} facts={facts} cards={cards} actions={following}
                    from={before ? { name: before.museum_name, address: destination(before), point: pointOf(before) }
                      : first && trip.town ? { name: trip.town, address: trip.town, point: town ?? null } : null} />
                )
              })}
            </ol>
          )}
        </section>
      ))}
    </div>
  )
}

function StopRow({ number, stop, trip, facts, cards, from, actions }: {
  number: number
  stop: Stop
  trip: Trip
  facts: MuseumFacts | null
  cards: string[]
  from: { name: string; address: string; point: { lat: number; lon: number } | null } | null
  actions?: StopActions
}) {
  const { museum_id: id, minutes } = stop
  const found = facts?.get(id)
  const museum = found?.museum
  const name = museum?.museum_name ?? stop.museum_name
  const hours = webAddress(museum?.open_hours_url)
  const website = webAddress(museum?.website)
  const point = pointOf(museum)
  const lengths = minutes == null || LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b)

  return (
    <li className="flex gap-3 p-4 print:break-inside-avoid">
      <span className="w-6 shrink-0 text-right text-lg font-semibold text-muted">{number}</span>
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="text-base">
          {museum ? <Link to={`/museums/${id}`} className="font-medium text-brand hover:underline">{name}</Link> : <span className="font-medium text-ink">{name}</span>}
          {facts && !museum && <span className="text-sm text-muted"> (no longer listed)</span>}
        </p>
        {museum && (
          <>
            {museum.status === 'closed' && <p className="font-medium text-warning">Our data says this museum has closed. Check before you go.</p>}
            <p className="text-muted">{addressOf(museum)}</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1 print:hidden">
              <External href={directions(destination(museum), from?.address)}>Directions from {from?.name ?? 'where you are'}</External>
              {hours ? <External href={hours}>Opening hours</External> : website && <External href={website}>Museum website</External>}
            </p>
            {from?.point && point && <p className="text-xs text-muted">{formatDistance(milesBetween(from.point, point), 'mi')} from {from.name}, in a straight line</p>}
            {(hours || website) && <p className="hidden break-all text-xs print:block">{hours ?? website}</p>}
            <CardHere programs={found.programs} cards={cards} />
          </>
        )}
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 pt-2 print:hidden">
            <select aria-label={`Visit length: ${name}`} value={minutes ?? ''} onChange={(event) => actions.setMinutes(id, Number(event.target.value) || null)} className={control}>
              <option value="">Visit length</option>
              {lengths.map((length) => <option key={length} value={length}>{duration(length)}</option>)}
            </select>
            {trip.days > 0 && (
              <select id={`day-${id}`} aria-label={`Day: ${name}`} value={stop.day} onChange={(event) => actions.setDay(id, Number(event.target.value))} className={control}>
                {Array.from({ length: trip.days + 1 }, (_, day) => <option key={day} value={day}>{dayTitle(trip, day)}</option>)}
              </select>
            )}
            <button type="button" id={`up-${id}`} aria-label={`Move up: ${name}`} aria-disabled={!move(trip, id, -1)} onClick={() => actions.move(id, -1)} className={control}>↑</button>
            <button type="button" id={`down-${id}`} aria-label={`Move down: ${name}`} aria-disabled={!move(trip, id, 1)} onClick={() => actions.move(id, 1)} className={control}>↓</button>
            <button type="button" aria-label={`Remove: ${name}`} onClick={() => actions.remove(id)} className="px-2 py-1.5 text-sm font-medium text-brand hover:underline">Remove</button>
          </div>
        ) : minutes != null && <p className="text-ink">Visit: {duration(minutes)}</p>}
        {actions && minutes != null && <p className="hidden print:block">Visit: {duration(minutes)}</p>}
      </div>
    </li>
  )
}

/** What the visitor's card is good for at one museum. Without cards it names the museum's programs. */
function CardHere({ programs, cards }: { programs: Record<string, ProgramLimits>; cards: string[] }) {
  if (!cards.length) return <ProgramBadges programs={Object.keys(programs)} />
  const good = cards.filter((card) => programs[card])
  if (!good.length) return <p className="text-ink">Not on the list for {cards.join(' or ')}, so expect to pay admission.</p>
  return good.map((card) => (
    <div key={card} className="text-ink">
      <p><strong className="font-medium text-success">{card}</strong>: {PROGRAM_GUIDE[card]?.gets}</p>
      {describeLimits(programs[card]).length > 0 && <ul className="list-disc pl-5">{describeLimits(programs[card]).map((text) => <li key={text}>{text}</li>)}</ul>}
    </div>
  ))
}
