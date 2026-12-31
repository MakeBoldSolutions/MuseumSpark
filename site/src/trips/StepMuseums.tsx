import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ProgramBadges from '../components/ProgramBadges'
import { formatDistance, milesBetween, plain, type Place } from '../lib/search'
import type { MuseumListItem } from '../lib/types'
import { useMembers } from '../members/context'
import { useNotes, useTrips } from './context'
import { noteCount } from './notes'
import { addStop, NEAR_MILES, openDay, removeStop, staysOf, type Trip } from './trips'
import type { MuseumFacts } from './useMuseumFacts'

const PAGE = 15
type Row = { museum: MuseumListItem; miles: number | null }

/** Step 2: museums near the cities of the trip, to add without leaving it. */
export default function StepMuseums({ trip, facts, places }: { trip: Trip; facts: MuseumFacts | null; places: Place[] | null }) {
  const { update } = useTrips()
  const { favorites } = useMembers()
  const { saved: { notes } } = useNotes()
  const stays = staysOf(trip).filter(({ town }) => town)
  const [chosen, setChosen] = useState(0)
  const [text, setText] = useState('')
  const [shown, setShown] = useState(PAGE)
  const stay = stays[chosen] ?? stays.at(0)
  const town = stay?.town
  const point = places?.find(({ label }) => label === town)
  const favorite = useMemo(() => new Set(favorites.map(({ museum_id }) => museum_id)), [favorites])

  const noted = useMemo(() => new Set(notes.map(({ museum_id }) => museum_id)), [notes])

  const { rows, near } = useMemo((): { rows: Row[]; near: boolean } => {
    if (!facts) return { rows: [], near: true }
    const typed = plain(text)
    if (!typed && !point) return { rows: [], near: true }
    const all = [...facts.values()].filter(({ museum }) => museum.status !== 'closed').map(({ museum }) => ({
      museum, miles: point && museum.latitude != null && museum.longitude != null ? milesBetween(point, { lat: museum.latitude, lon: museum.longitude }) : null,
    }))
    const order = (a: Row, b: Row) => (a.miles ?? Infinity) - (b.miles ?? Infinity) || a.museum.museum_name.localeCompare(b.museum.museum_name)
    if (typed) return { rows: all.filter(({ museum }) => plain(`${museum.museum_name} ${museum.city}`).includes(typed)).sort(order), near: true }
    const close = all.filter(({ miles }) => miles != null && miles <= NEAR_MILES)
    const saved = ({ museum }: Row) => Number(favorite.has(museum.museum_id) || noted.has(museum.museum_id))
    return close.length ? { rows: close.sort((a, b) => saved(b) - saved(a) || order(a, b)), near: true }
      : { rows: all.filter(({ miles }) => miles != null).sort(order).slice(0, 5), near: false }
  }, [facts, point, text, favorite, noted])

  const first = !plain(text) && rows.some(({ museum }) => favorite.has(museum.museum_id) || noted.has(museum.museum_id))

  const toggle = ({ museum_id, museum_name }: MuseumListItem, added: boolean) => {
    if (added) {
      const at = trip.stops.findIndex((stop) => stop.museum_id === museum_id)
      const stop = trip.stops[at]
      update((now) => removeStop(now, trip.id, museum_id), { text: `${museum_name} is no longer in ${trip.name}.`, undo: (now) => addStop(now, trip.id, stop, { stop, at }) })
      return
    }
    update((now) => {
      const trip2 = now.trips.find(({ id }) => id === trip.id) ?? trip
      // A museum found by name can be anywhere, so only one near the city gets a day there.
      const row = rows.find(({ museum }) => museum.museum_id === museum_id)
      const day = row?.miles != null && row.miles <= NEAR_MILES ? openDay(trip2, staysOf(trip2).find(({ first }) => first === stay?.first)) : 0
      return addStop(now, trip.id, { museum_id, museum_name }, { stop: { museum_id, museum_name, day, minutes: null }, at: trip2.stops.length })
    })
  }

  return (
    <div className="space-y-4">
      {stays.length > 1 && (
        <div role="group" aria-label="City" className="flex flex-wrap gap-2">
          {stays.map((each, index) => (
            <button key={each.first} type="button" aria-pressed={each === stay} onClick={() => { setChosen(index); setText(''); setShown(PAGE) }}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${each === stay ? 'border-brand bg-tint text-brand' : 'border-line bg-panel text-ink hover:bg-soft'}`}>{each.town}</button>
          ))}
        </div>
      )}
      <label className="block max-w-md text-sm font-medium text-ink">
        <span className="mb-2 block">Find a museum by name (optional)</span>
        <input type="search" value={text} onChange={(event) => { setText(event.target.value); setShown(PAGE) }}
          className="w-full rounded-md border border-line bg-panel px-3 py-2 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
      </label>

      {!town && !text && <p className="rounded-lg border border-line bg-panel p-6 text-ink">Choose a city first, and its museums show here. <Link to="?step=where" className="text-brand hover:underline">Where and when</Link></p>}
      {(!facts || (town && !places)) && (town || text) && <p className="text-muted">Loading museums…</p>}
      {facts && (point || text) && (
        <>
          <p role="status" className="text-sm text-muted">
            {plain(text) ? `${rows.length} ${rows.length === 1 ? 'museum' : 'museums'} found` : near ? `${rows.length} ${rows.length === 1 ? 'museum' : 'museums'} within ${NEAR_MILES} miles of ${town}, ${first ? 'yours first, then the nearest' : 'nearest first'}` : `No museums within ${NEAR_MILES} miles of ${town}. These are the nearest.`}
          </p>
          {rows.length > 0 && (
            <ul aria-label="Museums" className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
              {rows.slice(0, shown).map(({ museum, miles }) => {
                const stop = trip.stops.find(({ museum_id }) => museum_id === museum.museum_id)
                const mine = notes.filter(({ museum_id }) => museum_id === museum.museum_id)
                return (
                  <li key={museum.museum_id} className="flex items-start gap-3 p-4">
                    <div className="mr-auto min-w-0 space-y-1 text-sm">
                      <p className="text-base"><Link to={`/museums/${museum.museum_id}`} className="font-medium text-brand hover:underline">{museum.museum_name}</Link></p>
                      <p className="text-muted">{museum.city}, {museum.state_province}{miles != null && ` · ${formatDistance(miles, 'mi')}`}{favorite.has(museum.museum_id) && ' · ♥ Saved'}{mine.length > 0 && ` · ✎ ${noteCount(mine.length)}`}</p>
                      {mine.filter(({ kind }) => kind === 'memory').map(({ id, text }) => <p key={id} className="whitespace-pre-wrap wrap-anywhere border-l-2 border-brand/40 pl-3 text-ink"><span className="font-medium text-muted">Memory:</span> {text}</p>)}
                      <ProgramBadges programs={museum.programs ?? []} />
                    </div>
                    <button type="button" aria-pressed={Boolean(stop)} aria-label={`In the trip: ${museum.museum_name}`} onClick={() => toggle(museum, Boolean(stop))}
                      className={`h-9 shrink-0 whitespace-nowrap rounded-md border px-3 text-sm font-medium ${stop ? 'border-brand/30 bg-tint text-brand' : 'border-brand bg-brand text-white hover:bg-brand-deep'}`}>
                      {stop ? `✓ ${stop.day ? `Day ${stop.day}` : 'Added'}` : 'Add'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {rows.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">Show more museums</button>}
        </>
      )}
      {trip.days > 1 && <p className="text-sm text-muted">Each museum goes to the day with the fewest museums in that city. You can change that in the next step.</p>}
    </div>
  )
}
