import { useId, useRef, useState } from 'react'
import { findPlaces, type Place } from '../lib/search'
import Combobox from '../search/Combobox'
import { useTrips } from './context'
import {
  addCity, changeTrip, cityEarlier, endOf, isDate, MAX, museumCount, noTown, removeCity, restorePlan, setEnd, setNights, staysOf, type Saved, type Trip,
} from './trips'

const fieldClass = 'w-full rounded-md border border-line bg-panel px-3 py-2 text-base focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'
const small = 'rounded-md border border-line bg-panel px-2 py-1.5 text-sm text-ink'

export type Towns = { places: Place[] | null; open: () => void }

/** A field for one town. */
export function Town({ label, chosen, towns, onChoose, inputRef }: {
  label: string; chosen: string; towns: Towns; onChoose: (town: string) => void; inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  return (
    <Combobox label={label} placeholder="City or town" chosen={chosen} loading={!towns.places} onOpen={towns.open} inputRef={inputRef}
      find={(text) => findPlaces(towns.places ?? [], text)} show={({ label }) => ({ key: label, label })}
      onChoose={(place) => onChoose(place?.label ?? '')} nothing={noTown} />
  )
}

/** Step 1: the cities, the nights in each, and the first day. */
export default function StepWhere({ trip, towns }: { trip: Trip; towns: Towns }) {
  const { saved, update } = useTrips()
  const add = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLInputElement>(null)
  const [more] = useState(Boolean(trip.town || endOf(trip) || trip.note))
  const stays = staysOf(trip)
  const cities = stays.filter(({ town }) => town)
  const change = (edit: (trip: Trip) => Trip) => update((now) => changeTrip(now, trip.id, edit))
  const loose = (saved: Saved) => saved.trips.find(({ id }) => id === trip.id)?.stops.filter(({ day }) => !day).length ?? 0
  /** Changes the cities. It says so when museums lose their day, which can be many at once. */
  const plan = (edit: (saved: Saved) => Saved, text = '') => {
    const before = loose(saved)
    update(edit, (after) => {
      const lost = loose(after) - before
      const said = [text, lost > 0 && `${museumCount(lost)} ${lost === 1 ? 'has' : 'have'} no day now.`].filter(Boolean).join(' ')
      return said ? { text: said, undo: (now) => changeTrip(now, trip.id, (it) => restorePlan(it, trip)) } : null
    })
  }

  return (
    <div className="space-y-6">
      {cities.length > 0 && (
        <ol aria-label="Cities" className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
          {stays.map((stay, at) => {
            const name = stay.town || 'No city yet'
            return (
              <li key={`${at}-${stay.town}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
                <span className="mr-auto min-w-0 text-lg font-medium text-ink">{name}</span>
                <Nights label={`Nights in ${name}`} value={stay.nights} dayTrip={stays.length === 1} most={MAX.days - trip.days + stay.nights}
                  onChange={(nights) => plan((now) => setNights(now, trip.id, at, nights))} />
                {at > 0 && <button type="button" aria-label={`Move earlier: ${name}`} onClick={() => { plan((now) => cityEarlier(now, trip.id, at), `${name} is earlier now.`); add.current?.focus() }} className={small}>↑</button>}
                <button type="button" aria-label={`Remove: ${name}`} onClick={() => { plan((now) => removeCity(now, trip.id, at), `${name} is no longer in the trip.`); add.current?.focus() }}
                  className="px-2 py-1.5 text-sm font-medium text-brand hover:underline">Remove</button>
              </li>
            )
          })}
        </ol>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Town label={cities.length ? 'Add another city (optional)' : 'Which city do you want to visit?'} chosen="" towns={towns} inputRef={add}
          onChoose={(town) => { if (town) plan((now) => addCity(now, trip.id, town)) }} />
        <label className="block text-sm font-medium text-ink">
          <span className="mb-2 block">First day (optional)</span>
          <input type="date" value={trip.start} onChange={(event) => { const start = event.target.value; if (!start || isDate(start)) change((now) => ({ ...now, start })) }} className={fieldClass} />
        </label>
      </div>
      <details open={more} className="rounded-lg border border-line bg-panel p-4 shadow-sm">
        <summary className="cursor-pointer font-medium text-ink">Name, start, finish and note</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><TextField label="Name" value={trip.name} most={MAX.name} save={(name) => !name.trim() || change((now) => ({ ...now, name }))} /></div>
          <Town label="Where you start from (optional)" chosen={trip.town} towns={towns} onChoose={(town) => change((now) => ({ ...now, town }))} />
          {trip.days > 1 && (
            <div className="space-y-2">
              <Town label="Where the trip ends (optional)" chosen={endOf(trip)} towns={towns} inputRef={end} onChoose={(town) => change((now) => setEnd(now, town))} />
              {trip.town && endOf(trip) !== trip.town && (
                // The button goes away once it is used, so the focus moves to what it filled in.
                <button type="button" onClick={() => { end.current?.focus(); change((now) => setEnd(now, trip.town)) }} className={small}>Back to {trip.town}</button>
              )}
            </div>
          )}
          <div className="sm:col-span-2"><TextField label="Note (optional)" value={trip.note} most={MAX.note} long save={(note) => change((now) => ({ ...now, note }))} /></div>
        </div>
      </details>
    </div>
  )
}

function Nights({ label, value, dayTrip, most, onChange }: { label: string; value: number; dayTrip: boolean; most: number; onChange: (nights: number) => void }) {
  const least = dayTrip ? 0 : 1
  return (
    <select aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))} className={small}>
      {Array.from({ length: Math.max(most, value) - least + 1 }, (_, index) => index + least).map((nights) => (
        <option key={nights} value={nights}>{nights ? `${nights} ${nights === 1 ? 'night' : 'nights'}` : 'Day trip'}</option>
      ))}
    </select>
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
