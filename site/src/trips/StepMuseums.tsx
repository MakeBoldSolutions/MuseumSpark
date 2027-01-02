import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ProgramBadges from '../components/ProgramBadges'
import { formatDistance, plain, type Place } from '../lib/search'
import { useMembers } from '../members/context'
import { findByName, museumsNear, type Group, type Order, type Row } from './choices'
import { useNotes, useTrips } from './context'
import { noteCount, type Note } from './notes'
import { addStop, museumCount, NEAR_MILES, openDay, removeStop, staysOf, type Stop, type Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'
import { useRanking } from './useRanking'
import { useHideVisited } from './hideVisited'
import { HideVisited, VisitedText } from './VisitParts'

const PAGE = 15
/** Museums within this distance count as close to a museum. In a straight line. */
const NEARBY_MILES = 25
const ORDERS: Record<Order, { label: string; words: string }> = {
  own: { label: 'For you', words: 'your ranking' },
  art: { label: 'Best art first', words: 'the best art' },
  nearest: { label: 'Nearest first', words: 'the nearest' },
}

/** Step 2: museums near the cities of the trip, or near one of its museums, to add without leaving it. */
export default function StepMuseums({ trip, facts, places }: { trip: Trip; facts: MuseumFacts | null; places: Place[] | null }) {
  const { update } = useTrips()
  const { favorites } = useMembers()
  const { saved: { notes } } = useNotes()
  const { data: ranking, failed } = useRanking()
  const [params, setParams] = useSearchParams()
  const stays = staysOf(trip).filter(({ town }) => town)
  const [chosen, setChosen] = useState(0)
  const [text, setText] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [wanted, setWanted] = useState<Order | null>(null)

  const asked = params.get('near')
  const beside = trip.stops.find(({ museum_id }) => museum_id === asked)
  const besideId = beside ? asked : null
  const stay = stays[chosen] ?? stays.at(0)
  const center = beside?.museum_name ?? stay?.town
  const limit = beside ? NEARBY_MILES : NEAR_MILES
  const town = places?.find(({ label }) => label === stay?.town)
  const museumBeside = beside && facts?.get(beside.museum_id)?.museum
  const [lat, lon] = beside ? [museumBeside?.latitude, museumBeside?.longitude] : [town?.lat, town?.lon]
  const point = useMemo(() => (lat != null && lon != null ? { lat, lon } : null), [lat, lon])
  const own = ranking?.own
  const order: Order = failed ? 'nearest' : wanted ?? (beside ? 'nearest' : own ? 'own' : 'art')
  const typed = plain(text)

  const mine = useMemo(() => new Set([...favorites, ...notes].map(({ museum_id }) => museum_id)), [favorites, notes])
  const museums = useMemo(() => [...(facts?.values() ?? [])].map(({ museum }) => museum).filter(({ status }) => status !== 'closed'), [facts])

  const hiding = useHideVisited()
  const { rows: all, near } = useMemo((): { rows: Row[]; near: boolean } => {
    const others = museums.filter(({ museum_id }) => museum_id !== besideId)
    if (typed) return { rows: findByName(museums, typed, point), near: true }
    return point ? museumsNear(others, point, limit, { order, ranking, mine }) : { rows: [], near: true }
  }, [museums, besideId, typed, point, limit, order, ranking, mine])

  const rows = hiding.hide ? all.filter(({ museum }) => !hiding.visited.has(museum.museum_id)) : all

  const has = (name: Group) => rows.some(({ group }) => group === name)
  const named = near && !typed && order !== 'nearest'
  const titles: Record<Group, string> = { yours: 'Saved, or with your notes', best: order === 'own' ? 'For you' : 'Best art first', other: 'Other museums, nearest first' }
  const visible = rows.slice(0, shown)
  const lists: { title: string; rows: Row[] }[] = named
    ? (['yours', 'best', 'other'] as const).map((name) => ({ title: titles[name], rows: visible.filter(({ group }) => group === name) })).filter((list) => list.rows.length)
    : visible.length ? [{ title: '', rows: visible }] : []

  const status = () => {
    if (typed) return `${museumCount(rows.length)} found`
    if (!near) return `No museums within ${limit} miles of ${center}. These are the nearest.`
    const { words } = ORDERS[order]
    const sort = has('yours') ? `yours first, then ${words}` : named && !has('best') ? 'nearest first' : `${words.replace(/^the /, '')} first`
    return `${museumCount(rows.length)} within ${limit} miles of ${center}, ${order === 'own' && !has('yours') && has('best') ? 'in the order of your ranking' : sort}`
  }

  const toggle = ({ museum, miles }: Row, added: boolean) => {
    const { museum_id, museum_name } = museum
    if (added) {
      const at = trip.stops.findIndex((stop) => stop.museum_id === museum_id)
      const stop = trip.stops[at]
      update((now) => removeStop(now, trip.id, museum_id), { text: `${museum_name} is no longer in ${trip.name}.`, undo: (now) => addStop(now, trip.id, stop, { stop, at }) })
      return
    }
    update((now) => {
      const trip2 = now.trips.find(({ id }) => id === trip.id) ?? trip
      // A museum found by name can be anywhere, so only one that is near gets a day there.
      const day = miles == null || miles > NEAR_MILES ? 0
        : beside ? trip2.stops.find((stop) => stop.museum_id === beside.museum_id)?.day ?? 0
          : openDay(trip2, staysOf(trip2).find(({ first }) => first === stay?.first))
      return addStop(now, trip.id, { museum_id, museum_name }, { stop: { museum_id, museum_name, day, minutes: null }, at: trip2.stops.length })
    })
  }

  const again = () => { setText(''); setShown(PAGE); setWanted(null) }
  const leave = () => { if (beside) setParams({ step: 'museums' }, { replace: true }) }
  const waiting = !facts || (!point && !beside && stay && !places) || (!ranking && !failed)

  return (
    <div className="space-y-4">
      {(stays.length > 1 || beside) && (
        <div role="group" aria-label="Near" className="flex flex-wrap gap-2">
          {stays.map((each, index) => <Choice key={each.first} active={!beside && each === stay} onClick={() => { setChosen(index); again(); leave() }}>{each.town}</Choice>)}
          {beside && <Choice active onClick={() => { again(); leave() }}>{beside.museum_name}</Choice>}
        </div>
      )}
      <label className="block max-w-md text-sm font-medium text-ink">
        <span className="mb-2 block">Find a museum by name (optional)</span>
        <input type="search" value={text} onChange={(event) => { setText(event.target.value); setShown(PAGE) }}
          className="w-full rounded-md border border-line bg-panel px-3 py-2 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
      </label>

      {!center && !text && <p className="rounded-lg border border-line bg-panel p-6 text-ink">Choose a city first, and its museums show here. <Link to="?step=where" className="text-brand hover:underline">Where and when</Link></p>}
      {beside && facts && !point && !text && <p className="text-ink">We do not know where {beside.museum_name} is, so we cannot show what is near it.</p>}
      {(center || text) && waiting && <p className="text-muted">Loading museums…</p>}
      {!waiting && (point || text) && (
        <>
          {!typed && near && (
            <div className="space-y-2">
              {!failed && (
                <div role="group" aria-label="Order" className="flex flex-wrap gap-2">
                  {(Object.keys(ORDERS) as Order[]).filter((id) => id !== 'own' || own).map((id) => <Choice key={id} active={id === order} onClick={() => { setWanted(id); setShown(PAGE) }}>{ORDERS[id].label}</Choice>)}
                </div>
              )}
              <p className="text-sm text-muted">
                {failed ? 'We could not load what we know about the art, so the nearest museums come first. ' : order === 'art' ? 'By known paintings, art scores and distance. '
                  : order === 'own' && own ? <>From <Link to={`/rank?${own.address}`} className="text-brand hover:underline">your saved ranking</Link>. {(own.rules.within || own.rules.program) && 'Its limits on distance and membership are not used here. '}</> : ''}
                Distances are straight lines.
                {!failed && !own && <> <Link to="/rank" className="text-brand hover:underline">Save a ranking</Link> for your own order.</>}
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p role="status" className="text-sm text-muted">{status()}</p>
            <HideVisited hiding={hiding} hidden={all.length - rows.length} />
          </div>
          {named && rows.length > 0 && !rows.some(({ reasons }) => reasons.length) && <p className="text-sm text-ink">We know of no museum here that stands out{order === 'own' ? ' in your ranking' : ' for its art'}. That can also mean that we know too little.</p>}
          {lists.map(({ title, rows }) => (
            <section key={title} aria-label={title || 'Museums'} className="space-y-2">
              {title && <h3 className="text-lg font-semibold text-ink">{title}</h3>}
              <ul aria-label={title || 'Museums'} className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
                {rows.map((row) => (
                  <MuseumRow key={row.museum.museum_id} row={row} favorite={favorites.some(({ museum_id }) => museum_id === row.museum.museum_id)}
                    notes={notes.filter(({ museum_id }) => museum_id === row.museum.museum_id)}
                    stop={trip.stops.find(({ museum_id }) => museum_id === row.museum.museum_id)} onToggle={(added) => toggle(row, added)} />
                ))}
              </ul>
            </section>
          ))}
          {rows.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">Show more museums</button>}
        </>
      )}
      {trip.days > 1 && <p className="text-sm text-muted">{beside ? `A museum you add here goes to the same day as ${beside.museum_name}.` : 'Each museum goes to the day with the fewest museums in that city.'} You can change that in the next step.</p>}
    </div>
  )
}

function MuseumRow({ row: { museum, miles, reasons }, favorite, notes, stop, onToggle }: { row: Row; favorite: boolean; notes: Note[]; stop?: Stop; onToggle: (added: boolean) => void }) {
  return (
    <li className="flex items-start gap-3 p-4">
      <div className="mr-auto min-w-0 space-y-1 text-sm">
        <p className="text-base"><Link to={`/museums/${museum.museum_id}`} className="font-medium text-brand hover:underline">{museum.museum_name}</Link></p>
        <p className="text-muted">{museum.city}, {museum.state_province}{miles != null && ` · ${formatDistance(miles, 'mi')}`}{favorite && ' · ♥ Saved'}{notes.length > 0 && ` · ✎ ${noteCount(notes.length)}`} <VisitedText id={museum.museum_id} /></p>
        {reasons.length > 0 && <p className="text-ink">{reasons.map(({ text }) => text).join(' · ')}{museum.priority_score == null && <span className="text-muted"> · No priority score yet</span>}</p>}
        {notes.filter(({ kind }) => kind === 'memory').map(({ id, text }) => <p key={id} className="whitespace-pre-wrap wrap-anywhere border-l-2 border-brand/40 pl-3 text-ink"><span className="font-medium text-muted">Memory:</span> {text}</p>)}
        <ProgramBadges programs={museum.programs ?? []} />
      </div>
      <button type="button" aria-pressed={Boolean(stop)} aria-label={`In the trip: ${museum.museum_name}`} onClick={() => onToggle(Boolean(stop))}
        className={`h-9 shrink-0 whitespace-nowrap rounded-md border px-3 text-sm font-medium ${stop ? 'border-brand/30 bg-tint text-brand' : 'border-brand bg-brand text-white hover:bg-brand-deep'}`}>
        {stop ? `✓ ${stop.day ? `Day ${stop.day}` : 'Added'}` : 'Add'}
      </button>
    </li>
  )
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-left text-sm font-medium ${active ? 'border-brand bg-tint text-brand' : 'border-line bg-panel text-ink hover:bg-soft'}`}>{children}</button>
  )
}
