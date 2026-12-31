import { useEffect, useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { loadPlaces } from '../lib/api'
import { findPlaces, type Place } from '../lib/search'
import Combobox from '../search/Combobox'
import Cards from './Cards'
import { useTrips } from './context'
import TripStops from './TripStops'
import { addStop, addTrip, changeTrip, isDate, MAX, move, noTown, removeStop, removeTrip, restoreDays, route, setDay, setDays, setMinutes, setNight, summary, writeLink, type Trip } from './trips'
import { useMuseumFacts } from './useMuseumFacts'

const fieldClass = 'w-full rounded-md border border-line bg-panel px-3 py-2 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

export default function TripPage() {
  const { tripId } = useParams()
  const { saved } = useTrips()
  const trip = saved.trips.find(({ id }) => id === tripId)
  if (!trip) {
    return (
      <div className="space-y-3 rounded-lg border border-line bg-panel p-6 text-ink">
        <h1 className="text-2xl font-bold">This trip is not in this browser</h1>
        <p>A trip stays in the browser where it was made. To open it somewhere else, use “Copy link” on the trip’s page there.</p>
        <p><Link to="/trips" className="text-brand hover:underline">Your trips</Link></p>
      </div>
    )
  }
  return <Plan key={trip.id} trip={trip} />
}

function Plan({ trip }: { trip: Trip }) {
  const { saved, update } = useTrips()
  const { facts, failed } = useMuseumFacts()
  const navigate = useNavigate()
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [placesFailed, setPlacesFailed] = useState(false)
  const [townUsed, setTownUsed] = useState(false)

  const change = (edit: (trip: Trip) => Trip | null) => update((now) => changeTrip(now, trip.id, edit))

  // The trip that is open is the one that museums are added to.
  const isCurrent = saved.current === trip.id
  useEffect(() => {
    if (!isCurrent) update((now) => ({ ...now, current: trip.id }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a trip is opened: two tabs must not take turns
  }, [trip.id])

  const needsPlaces = townUsed || Boolean(trip.town) || trip.nights.some(Boolean)
  useEffect(() => {
    if (needsPlaces) loadPlaces().then(setPlaces).catch(() => setPlacesFailed(true))
  }, [needsPlaces])

  const changeDays = (days: number) => {
    const lost = [...new Set(trip.nights.slice(days).filter(Boolean))]
    update((now) => changeTrip(now, trip.id, (it) => setDays(it, days)), lost.length ? {
      text: `${trip.name} is shorter, without ${lost.length === 1 ? 'the town' : 'the towns'} of the removed days: ${lost.join('; ')}.`,
      undo: (now) => changeTrip(now, trip.id, (it) => restoreDays(it, trip)),
    } : undefined)
  }
  const remove = () => {
    const at = saved.trips.indexOf(trip)
    if (update((now) => removeTrip(now, trip.id), { text: `${trip.name} was deleted.`, undo: (now) => addTrip(now, trip, at) })) navigate('/trips')
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm print:hidden"><Link to="/trips" className="text-brand hover:underline">All trips</Link></p>
        <h1 className="mt-1 text-3xl font-bold break-words text-ink sm:text-4xl">{trip.name}</h1>
        <p className="mt-1 text-muted">{summary(trip)}{!route(trip) && trip.town && ` · Starts in ${trip.town}`}</p>
        {route(trip) && <p className="text-muted">{route(trip)}</p>}
        {trip.note && <p className="mt-3 hidden whitespace-pre-wrap print:block">{trip.note}</p>}
      </header>

      <form aria-label="About this trip" onSubmit={(event) => event.preventDefault()} className="grid gap-4 rounded-lg border border-line bg-panel p-4 shadow-sm sm:grid-cols-2 print:hidden">
        <TextField label="Name" value={trip.name} most={MAX.name} save={(name) => !name.trim() || change((now) => ({ ...now, name }))} />
        <Combobox label="Starting town (optional)" placeholder="City or town" chosen={trip.town} loading={!places} onOpen={() => setTownUsed(true)}
          find={(text) => findPlaces(places ?? [], text)} show={({ label }) => ({ key: label, label })}
          onChoose={(place) => change((now) => ({ ...now, town: place?.label ?? '' }))}
          nothing={noTown} />
        <label className="block text-sm font-medium text-ink">
          <span className="mb-2 block">Days (optional)</span>
          <select value={trip.days} onChange={(event) => changeDays(Number(event.target.value))} className={fieldClass}>
            <option value={0}>One list, not split into days</option>
            {Array.from({ length: MAX.days }, (_, index) => <option key={index} value={index + 1}>{index + 1} {index ? 'days' : 'day'}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          <span className="mb-2 block">First day (optional)</span>
          <input type="date" value={trip.start} onChange={(event) => { const start = event.target.value; if (!start || isDate(start)) change((now) => ({ ...now, start })) }} className={fieldClass} />
        </label>
        <div className="sm:col-span-2">
          <TextField label="Note (optional)" value={trip.note} most={MAX.note} long save={(note) => change((now) => ({ ...now, note }))} />
        </div>
        {placesFailed && <p className="text-sm text-danger sm:col-span-2">The list of towns could not be loaded. Check your connection and reload the page.</p>}
      </form>

      {failed && <p className="text-danger">Museum details could not be loaded. Your trip is safe. Check your connection and reload the page.</p>}
      {trip.stops.length === 0 && (
        <p className="rounded-lg border border-line bg-panel p-6 text-ink">
          No museums yet. Choose “Trip” beside a museum in <Link to="/search" className="text-brand hover:underline">Find art</Link>, <Link to="/rank" className="text-brand hover:underline">My ranking</Link> or <Link to="/browse" className="text-brand hover:underline">All museums</Link>.
        </p>
      )}
      {(trip.stops.length > 0 || trip.days > 0) && (
        <TripStops trip={trip} facts={facts} cards={saved.cards} places={places} actions={{
          move: (id, step) => change((now) => move(now, id, step)),
          setDay: (id, day) => change((now) => setDay(now, id, day)),
          setMinutes: (id, minutes) => change((now) => setMinutes(now, id, minutes)),
          setNight: (day, town) => change((now) => setNight(now, day, town)),
          openTowns: () => setTownUsed(true),
          remove: (id) => {
            const at = trip.stops.findIndex((stop) => stop.museum_id === id)
            const stop = trip.stops[at]
            update((now) => removeStop(now, trip.id, id), { text: `${stop.museum_name} is no longer in ${trip.name}.`, undo: (now) => addStop(now, trip.id, stop, { stop, at }) })
          },
        }} />
      )}

      <Cards />
      <Share trip={trip} />

      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-4 text-sm print:hidden">
        <p className="mr-auto text-muted">This trip is kept in this browser only. Directions open Google Maps, which then sees the two places.</p>
        <button type="button" onClick={remove} className="font-medium text-danger hover:underline">Delete trip</button>
      </div>
    </div>
  )
}

/** Keeps what is being typed, also when it is empty or could not be saved. `save` says whether it is safe to let go of. */
function TextField({ label, value, most, long, save }: { label: string; value: string; most: number; long?: boolean; save: (text: string) => boolean }) {
  const id = useId()
  const [typed, setTyped] = useState<{ text: string; kept: boolean } | null>(null)
  const props = {
    id, maxLength: most, value: typed?.text ?? value, className: fieldClass,
    onChange: ({ target }: { target: { value: string } }) => setTyped({ text: target.value, kept: save(target.value) }),
    onBlur: () => setTyped((now) => (now?.kept ? null : now)),
  }
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink">{label}</label>
      {long ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}
    </div>
  )
}

function Include({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-brand" />
      {label}
    </label>
  )
}

function Share({ trip }: { trip: Trip }) {
  const [towns, setTowns] = useState(false)
  const [note, setNote] = useState(false)
  const [copied, setCopied] = useState<{ link: string; done: boolean } | null>(null)
  const nights = trip.nights.some(Boolean)
  const link = `${window.location.origin}${import.meta.env.BASE_URL}trips/shared#${writeLink(trip, { towns, note })}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied({ link, done: true })
    } catch {
      setCopied({ link, done: false })
    }
  }
  // An answer about an older link says nothing about this one.
  const answer = copied?.link === link ? copied : null

  return (
    <section aria-labelledby="share-title" className="space-y-3 rounded-lg border border-line bg-panel p-4 shadow-sm print:hidden">
      <h2 id="share-title" className="text-lg font-semibold text-ink">Take it with you</h2>
      <p className="text-sm text-muted">The link opens a copy of the trip on your phone or for a friend. Later changes are not in it. The trip is in the link itself, so anyone who has the link can read it. We do not receive it.</p>
      {(nights || trip.town) && <Include label={nights ? 'Include the towns where I start, sleep and finish' : 'Include my starting town'} checked={towns} onChange={setTowns} />}
      {trip.note && <Include label="Include my note" checked={note} onChange={setNote} />}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void copy()} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Copy link</button>
        <button type="button" onClick={() => window.print()} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">Print</button>
      </div>
      <p role="status" className="text-sm text-ink">{answer && (answer.done ? 'Link copied.' : 'The link could not be copied. Select it here and copy it:')}</p>
      {answer && !answer.done && <input readOnly aria-label="Link to this trip" value={link} onFocus={(event) => event.target.select()} className={fieldClass} />}
    </section>
  )
}
