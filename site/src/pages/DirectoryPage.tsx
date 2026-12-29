import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { loadDirectory } from '../lib/api'
import { ANY_PROGRAM, describeLimits, PROGRAM_OPTIONS } from '../lib/programs'
import { plain } from '../lib/search'
import type { DirectoryEntry } from '../lib/types'

const PER_PAGE = 50
const number = (value: number) => value.toLocaleString('en-US')
const fieldClass = 'w-full rounded-md border border-line bg-panel px-4 py-2 text-base font-normal focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

/** Every place in every reciprocal program. */
export default function DirectoryPage() {
  const [places, setPlaces] = useState<DirectoryEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    loadDirectory().then(setPlaces).catch(() => setFailed(true))
  }, [])

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Every museum in every program</h1>
        <p className="mt-3 max-w-3xl text-lg text-muted">
          {places ? `${number(places.filter((entry) => Object.keys(entry.programs).length > 0).length)} places in five reciprocal programs, in one list.` : 'Five reciprocal programs in one list.'}{' '}
          <Link to="/memberships/how-the-list-is-made" className="text-brand hover:underline">How the list is made</Link>
        </p>
      </header>
      {failed && <p className="text-danger">The list could not be loaded. Check your connection and reload the page.</p>}
      {!failed && !places && <p role="status" className="text-muted">Loading…</p>}
      {places && <Places places={places} />}
    </div>
  )
}

function Places({ places }: { places: DirectoryEntry[] }) {
  const [params, setParams] = useSearchParams()
  const [program, state, text] = [params.get('program') ?? '', params.get('state') ?? '', params.get('name') ?? '']
  const [shown, setShown] = useState({ key: '', count: PER_PAGE })
  const change = (name: string, value: string) => setParams((before) => {
    const next = new URLSearchParams(before)
    if (value) next.set(name, value)
    else next.delete(name)
    return next
  }, { replace: true })

  const states = useMemo(() => [...new Set(places.map((entry) => entry.place))].sort((a, b) => a.localeCompare(b)), [places])
  const found = useMemo(() => {
    const typed = plain(text)
    return places.filter((entry) => {
      const mine = Object.keys(entry.programs)
      return (!program || (program === ANY_PROGRAM ? mine.length > 0 : mine.includes(program))) &&
        (!state || entry.place === state) && (!typed || plain(`${entry.name} ${entry.city}`).includes(typed))
    })
  }, [places, program, state, text])
  const key = params.toString()
  const count = shown.key === key ? shown.count : PER_PAGE

  return (
    <>
      <form role="search" onSubmit={(event) => event.preventDefault()} className="grid gap-4 rounded-lg border border-line bg-panel p-4 shadow-sm sm:grid-cols-3">
        <label className="text-sm font-medium">
          <span className="mb-2 block">Name or city</span>
          <input type="search" value={text} onChange={(event) => change('name', event.target.value)} className={fieldClass} />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-2 block">Program</span>
          <select value={program} onChange={(event) => change('program', event.target.value)} className={fieldClass}>
            {PROGRAM_OPTIONS.map(([value, label]) => <option key={value} value={value}>{value ? label : 'All, with the Walker’s list'}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-2 block">State or country</span>
          <select value={state} onChange={(event) => change('state', event.target.value)} className={fieldClass}>
            <option value="">All</option>
            {states.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </form>
      <p role="status" className="text-sm text-muted">{number(found.length)} {found.length === 1 ? 'place' : 'places'}</p>
      {found.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
          {found.slice(0, count).map((entry) => <Place key={entry.id ?? `${entry.name}|${entry.city}|${entry.place}`} entry={entry} />)}
        </ul>
      )}
      {found.length > count && (
        <button type="button" onClick={() => setShown({ key, count: count + PER_PAGE })} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">
          Show more ({number(found.length - count)} left)
        </button>
      )}
    </>
  )
}

function Place({ entry }: { entry: DirectoryEntry }) {
  const programs = Object.entries(entry.programs)
  return (
    <li className="px-4 py-3">
      {entry.id ? <Link to={`/museums/${entry.id}`} className="font-medium text-brand hover:underline">{entry.name}</Link> : <span className="font-medium">{entry.name}</span>}
      <span className="block text-sm text-muted">{[entry.city, entry.place].filter(Boolean).join(', ')}{!entry.id && ' · no page here yet'}</span>
      {programs.length === 0 && <span className="block text-sm">Only on the Walker’s list. Call before you go.</span>}
      {programs.map(([id, limits]) => (
        <span key={id} className="block text-sm">
          <strong className="font-medium">{id}</strong>
          {describeLimits(limits).length > 0 && <span className="text-muted">: {describeLimits(limits).join('. ')}</span>}
        </span>
      ))}
    </li>
  )
}
