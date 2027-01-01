import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import ProgramBadges from '../components/ProgramBadges'
import { External } from '../components/PageParts'
import { describeLimits, PROGRAM_GUIDE } from '../lib/programs'
import { formatDistance, milesBetween, type Place, type Point } from '../lib/search'
import type { MuseumListItem, ProgramLimits } from '../lib/types'
import type { Kind, Note } from './notes'
import DayOrder from './DayOrder'
import { AddNote, NoteGroup, type Ticks } from './NoteParts'
import { addressOf, dayTitle, daysOf, destination, directions, duration, move, moves, NEAR_MILES, townsOf, visits, type Stop, type Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'

export type StopActions = {
  move: (id: string, step: 1 | -1) => void
  setDay: (id: string, day: number) => void
  setMinutes: (id: string, minutes: number | null) => void
  remove: (id: string) => void
  /** A new order for the stops of one day. */
  setOrder: (day: number, ids: string[]) => void
}

type Day = { day: number; /** Museum IDs. */ done: string[]; toggle: (id: string) => void }

/** The visitor's own notes in a trip. */
export type StopNotes = {
  list: Note[]
  ticks: Ticks
  /** Only this category. */
  only: Kind | ''
  /** The to-dos have a list of their own. */
  apart?: boolean
  onSaved?: (kind: Kind) => void
  /** For printing without them. */
  className?: string
}

const LENGTHS = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480]
const control = 'rounded-md border border-line bg-panel px-2 py-1.5 text-sm text-ink aria-disabled:opacity-40'

const pointOf = (museum?: MuseumListItem) => (museum?.latitude != null && museum.longitude != null ? { lat: museum.latitude, lon: museum.longitude } : null)
function pointsOf(stops: Stop[], facts: MuseumFacts): Map<string, Point> {
  return new Map(stops.flatMap(({ museum_id }) => {
    const point = pointOf(facts.get(museum_id)?.museum)
    return point ? [[museum_id, point] as const] : []
  }))
}
/** The data has links that are not web addresses, such as "javascript:void(0);". */
const webAddress = (url?: string | null) => (url && /^https?:\/\//i.test(url) ? url : null)

/** The stops of a trip by day. Without `actions` it can only be read. A shared trip has no `notes`. */
export default function TripStops({ trip, facts, cards, places, actions, notes, today }: {
  trip: Trip
  /** Null while loading. */
  facts: MuseumFacts | null
  cards: string[]
  /** The towns and their positions. Null while loading, or when the trip has no towns. */
  places: Place[] | null
  actions?: StopActions
  notes?: StopNotes
  /** Only this day, with a button for each stop that is done. */
  today?: Day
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
  const towns = useMemo(() => {
    const used = new Set([trip.town, ...trip.nights])
    return new Map((places ?? []).filter(({ label }) => used.has(label)).map((place) => [place.label, place]))
  }, [places, trip.town, trip.nights])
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
      {daysOf(trip).filter(({ day }) => !today || day === today.day).map((part) => {
        const { day, title, stops, from, to } = part
        const heading = [title, townsOf(part)].filter(Boolean).join(' · ')
        const ends = [...new Set([from, to])].filter(Boolean)
        return (
          <section key={day} aria-label={heading || 'Stops'}>
            {heading && <h2 className="text-xl font-semibold text-ink">{heading}</h2>}
            {moves(part) && <Move from={from} to={to} towns={towns} />}
            <p className="mb-3 text-sm text-muted">{visits(stops)}</p>
              {stops.length === 0 ? <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">{moves(part) ? 'No museums on this travel day.' : 'No museums on this day yet.'}</p> : (
              <ol className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
                {stops.map((stop, index) => {
                  const before = facts?.get(stops[index - 1]?.museum_id)?.museum
                  return (
                    <StopRow key={stop.museum_id} number={index + 1} stop={stop} trip={trip} facts={facts} cards={cards} actions={following} notes={notes} today={today}
                      near={to ? ends.map((name) => ({ name, point: towns.get(name) })) : []}
                      from={before ? { name: before.museum_name, address: destination(before), point: pointOf(before) }
                        : index === 0 && from ? { name: from, address: from, point: towns.get(from) ?? null } : null} />
                  )
                })}
              </ol>
            )}
            {actions && day > 0 && facts && (places || !ends.length) && (
              <DayOrder title={title} stops={stops} points={pointsOf(stops, facts)} onUse={(ids) => actions.setOrder(day, ids)}
                from={from ? { name: from, point: towns.get(from) ?? null } : null} to={to ? { name: to, point: towns.get(to) ?? null } : null} />
            )}
          </section>
        )
      })}
    </div>
  )
}

/** The way from one town to another. */
function Move({ from, to, towns }: { from: string; to: string; towns: Map<string, Place> }) {
  const [start, end] = [towns.get(from), towns.get(to)]
  return (
    <p className="flex flex-wrap gap-x-4 text-sm text-muted">
      {start && end && <span>{formatDistance(milesBetween(start, end), 'mi')} between the towns, in a straight line</span>}
      <span className="print:hidden"><External href={directions(to, from)}>Directions from {from} to {to}</External></span>
    </p>
  )
}

/** The distance to the closest town of the day, when all of them are far away. Null when it is not, or not known. */
function farFrom(near: { name: string; point?: Point }[], museum: Point | null): { name: string; miles: number } | null {
  if (!museum || !near.length) return null
  const all = near.map(({ name, point }) => ({ name, miles: point ? milesBetween(point, museum) : 0 })).sort((a, b) => a.miles - b.miles)
  return all[0].miles > NEAR_MILES ? all[0] : null
}

function StopRow({ number, stop, trip, facts, cards, from, near, actions, notes, today }: {
  number: number
  stop: Stop
  trip: Trip
  facts: MuseumFacts | null
  cards: string[]
  from: { name: string; address: string; point: Point | null } | null
  /** The towns of the day. */
  near: { name: string; point?: Point }[]
  actions?: StopActions
  notes?: StopNotes
  today?: Day
}) {
  const done = today?.done.includes(stop.museum_id)
  const { museum_id: id, minutes } = stop
  const found = facts?.get(id)
  const museum = found?.museum
  const name = museum?.museum_name ?? stop.museum_name
  const hours = webAddress(museum?.open_hours_url)
  const website = webAddress(museum?.website)
  // An extension cannot be dialed for the visitor
  const phone = museum?.phone?.replace(/ext.*/i, '').replace(/[^\d+]/g, '')
  const point = pointOf(museum)
  const far = farFrom(near, point)
  const mine = notes?.list.filter((note) => note.museum_id === id && (!notes.only || note.kind === notes.only)) ?? []
  const group = (kind: Kind) => notes && <NoteGroup kind={kind} notes={mine} fixed={!actions} onSaved={notes.onSaved} ticks={kind === 'todo' ? notes.ticks : undefined} className={notes.className} />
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
              {phone && <a href={`tel:${phone}`} aria-label={`Call ${name}`} className="text-brand hover:underline">{museum.phone}</a>}
              {hours ? <External href={hours}>Opening hours</External> : website && <External href={website}>Museum website</External>}
              {actions && point && <Link to={`?step=museums&near=${id}`} aria-label={`Museums nearby: ${name}`} className="text-brand hover:underline">Museums nearby</Link>}
            </p>
            {from?.point && point && <p className="text-xs text-muted">{formatDistance(milesBetween(from.point, point), 'mi')} from {from.name}, in a straight line</p>}
            {far && <p className="text-warning">Far from this day’s towns: {formatDistance(far.miles, 'mi')} from {far.name}, in a straight line.</p>}
            {(hours || website) && <p className="hidden break-all text-xs print:block">{hours ?? website}</p>}
          </>
        )}
        {group('practical')}
        {found && <CardHere programs={found.programs} cards={cards} />}
        {group('see')}
        {!notes?.apart && group('todo')}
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
        {actions && notes && <AddNote museum={{ museum_id: id, museum_name: name }} onSaved={notes.onSaved} />}
        {today && <button type="button" aria-pressed={done} aria-label={`Done: ${name}`} onClick={() => today.toggle(id)} className={`${control} mt-2 font-medium ${done ? 'border-success text-success' : ''}`}>{done ? '✓ Done' : 'Done'}</button>}
        {group('nearby')}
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
