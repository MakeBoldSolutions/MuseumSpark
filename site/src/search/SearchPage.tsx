import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { loadArtists, loadHoldings, loadMuseumList, loadPlaces } from '../lib/api'
import {
  findArtists, findPlaces, formatDistance, KM_PER_MILE, search, STRONG_PAINTINGS, STRONG_SHARE,
  type Artist, type ArtistHoldings, type Place, type Point, type Result, type Unit,
} from '../lib/search'
import { inProgram, PROGRAM_OPTIONS } from '../lib/programs'
import type { MuseumListItem } from '../lib/types'
import ProgramBadges from '../components/ProgramBadges'
import FavoriteButton from '../members/FavoriteButton'
import { useMembers } from '../members/context'
import Combobox from './Combobox'

const DISTANCES = [10, 25, 50, 100, 250, 500]
const PER_PAGE = 25
type Name = 'artist' | 'near' | 'strong' | 'within' | 'unit' | 'state' | 'type' | 'name' | 'program'

const wikidata = (id: string) => `https://www.wikidata.org/wiki/${id}`
const fieldClass = 'w-full rounded-md border border-line bg-panel px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'
const paintings = (count: number) => `${count} ${count === 1 ? 'painting' : 'paintings'}`

/**
 * Find museums by artist and distance. The choices are in the page's address, so that a search can be shared.
 * The visitor's own position is only in this component's memory: never in the address, in storage or in a request.
 */
export default function SearchPage() {
  const { open } = useMembers()
  const [params, setParams] = useSearchParams()
  const [museums, setMuseums] = useState<MuseumListItem[] | null>(null)
  const [artists, setArtists] = useState<Artist[] | null>(null)
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [holdings, setHoldings] = useState<ArtistHoldings | null>(null)
  const [failed, setFailed] = useState(false)
  const [here, setHere] = useState<Point | null>(null)
  const [locating, setLocating] = useState<'' | 'asking' | 'refused' | 'failed'>('')
  const [placeOpened, setPlaceOpened] = useState(false)
  const [shown, setShown] = useState({ key: '', count: PER_PAGE })
  const placeRef = useRef<HTMLInputElement>(null)
  // Counts location requests, so that a late answer does not replace a town chosen in the meantime.
  const asked = useRef(0)

  const get = (name: Name) => params.get(name) ?? ''
  const change = (changes: Partial<Record<Name, string>>) =>
    setParams((before) => {
      const next = new URLSearchParams(before)
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value)
        else next.delete(name)
      }
      return next
    }, { replace: true })

  const artistId = get('artist')
  const near = get('near')
  const unit: Unit = get('unit') === 'km' ? 'km' : 'mi'
  const within = DISTANCES.includes(Number(get('within'))) ? Number(get('within')) : null
  const strongOnly = get('strong') === '1'
  const [state, type, name, program] = [get('state'), get('type'), get('name'), get('program')]

  useEffect(() => {
    Promise.all([loadMuseumList(), loadArtists()]).then(([list, found]) => {
      setMuseums(list.museums)
      setArtists(found)
    }).catch(() => setFailed(true))
  }, [])

  // The towns are the largest file, so they are loaded when the field is used or the address names a town.
  const needPlaces = placeOpened || Boolean(near)
  useEffect(() => {
    if (needPlaces) loadPlaces().then(setPlaces).catch(() => setFailed(true))
  }, [needPlaces])

  const artist = artists?.find((a) => a.id === artistId) ?? null
  const artistKnown = artist?.id
  useEffect(() => {
    if (!artistKnown) return
    let current = true
    loadHoldings(artistKnown).then((found) => current && setHoldings(found)).catch(() => current && setFailed(true))
    return () => { current = false }
  }, [artistKnown])
  const owned = artist && holdings?.id === artist.id ? holdings : null

  const town = near ? places?.find((p) => p.label.toLowerCase() === near.toLowerCase()) ?? null : null
  const from: Point | null = here ?? town

  const facets = useMemo(() => {
    const values = (pick: (m: MuseumListItem) => string | null | undefined) =>
      [...new Set((museums ?? []).map(pick).filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b))
    return { states: values((m) => m.state_province), types: values((m) => m.primary_domain) }
  }, [museums])

  const found = useMemo(() => {
    if (!museums || (!owned && !from)) return null
    const text = name.trim().toLowerCase()
    return search(museums, {
      holdings: owned,
      from,
      strongOnly,
      within: within && (unit === 'km' ? within / KM_PER_MILE : within),
      keep: (m) =>
        (!state || m.state_province === state) &&
        (!type || m.primary_domain === type) &&
        inProgram(m, program) &&
        (!text || [m.museum_name, m.city, ...(m.alternate_names ?? [])].some((s) => s?.toLowerCase().includes(text))),
    })
  }, [museums, owned, from, strongOnly, within, unit, state, type, name, program])

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setLocating('failed')
      return
    }
    const request = ++asked.current
    setLocating('asking')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== asked.current) return
        setHere({ lat: coords.latitude, lon: coords.longitude })
        setLocating('')
        change({ near: '' })
      },
      (error) => {
        if (request !== asked.current) return
        setLocating(error.code === 1 ? 'refused' : 'failed')
        placeRef.current?.focus()
      },
      { maximumAge: 600_000, timeout: 15_000 },
    )
  }
  const choosePlace = (place: Place | null) => {
    asked.current++
    setHere(null)
    setLocating((before) => (before === 'refused' ? before : ''))
    change({ near: place?.label ?? '' })
  }

  // An artist or town that was in the address but is not in the lists. Nothing is shown as if it matched.
  const unknown =
    artistId && artists && !artist ? 'The artist in this address is not in our list. Choose another one.'
    : near && places && !town ? `We do not know the place "${near}". Choose another one.`
    : ''
  const loading = !failed && !unknown && (!museums || Boolean(artist && !owned) || Boolean(near && !here && !places))

  const key = `${params}|${here?.lat},${here?.lon}`
  const count = shown.key === key ? shown.count : PER_PAGE
  const placeName = here ? 'your location' : town?.label
  const distance = (result: Result) => (result.miles == null ? 'distance unknown' : formatDistance(result.miles, unit))
  const what = (result: Result) => (owned ? ` and has ${paintings(result.paintings)} by ${owned.name}` : '')
  const museumLink = (m: MuseumListItem) => <Link to={`/museums/${m.museum_id}`} className="font-medium text-brand hover:underline">{m.museum_name}</Link>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Find art near you</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Choose a painter, a place or both. For example, the closest museums to Pittsburgh with a Monet.
        </p>
      </div>

      <form role="search" onSubmit={(event) => event.preventDefault()} className="space-y-5 rounded-lg border border-line bg-panel p-4 shadow-sm sm:p-6">
        <div className="grid gap-5 md:grid-cols-2">
          <Combobox
            label="Artist"
            placeholder="Monet"
            chosen={artist?.name ?? ''}
            loading={!artists}
            find={(text) => findArtists(artists ?? [], text)}
            show={(a) => ({ key: a.id, label: a.name, detail: `${a.museums} ${a.museums === 1 ? 'museum' : 'museums'}` })}
            onChoose={(a) => change({ artist: a?.id })}
            nothing={(text) => `We do not know of a museum here that owns a painting by "${text}". Our list has ${artists?.length ?? 0} painters.`}
          />
          <div>
            <Combobox
              label="Near"
              placeholder="City or town"
              inputRef={placeRef}
              chosen={here ? 'Your location' : town?.label ?? ''}
              loading={!places}
              onOpen={() => setPlaceOpened(true)}
              find={(text) => findPlaces(places ?? [], text)}
              show={(p) => ({ key: p.label, label: p.label })}
              onChoose={choosePlace}
              nothing={(text) => `We found no town called "${text}" in the US or Canada. Try a larger one nearby.`}
            />
            {locating !== 'refused' && (
              <button type="button" onClick={locate} disabled={locating === 'asking'} className="mt-2 text-sm font-medium text-brand hover:underline disabled:opacity-60">
                {locating === 'asking' ? 'Finding your location…' : 'Use my location'}
              </button>
            )}
            <p role="status" className="mt-1 text-xs text-muted">
              {locating === 'refused' ? 'Your browser did not share your location. Type a town instead.'
                : locating === 'failed' ? 'Your location could not be found. Type a town instead.'
                : 'Your location stays in your browser. We do not receive or store it.'}
            </p>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-4">
          <Select label="Within" value={within ? String(within) : ''} onChange={(value) => change({ within: value })} disabled={!from}
            options={[['', 'Any distance'], ...DISTANCES.map((d): [string, string] => [String(d), `${d} ${unit === 'km' ? 'km' : 'miles'}`])]} />
          <Select label="Distances in" value={unit} onChange={(value) => change({ unit: value === 'km' ? 'km' : '' })} options={[['mi', 'Miles'], ['km', 'Kilometers']]} />
          <Select label="State" value={state} onChange={(value) => change({ state: value })} options={[['', 'All'], ...facets.states.map((s): [string, string] => [s, s])]} />
          <Select label="Type" value={type} onChange={(value) => change({ type: value })} options={[['', 'All'], ...facets.types.map((s): [string, string] => [s, s])]} />
        </div>

        <div>
          <Select label="Reciprocal membership" value={program} onChange={(value) => change({ program: value })} options={PROGRAM_OPTIONS} />
          <p className="mt-1 text-xs text-muted">
            Shows only museums on the program’s list. The Walker Art Center offers all five with its Travelers membership. <Link to="/memberships" className="text-brand hover:underline">How this works</Link>
          </p>
        </div>

        <div className="grid items-start gap-5 md:grid-cols-2">
          <label className="block text-sm font-medium text-ink">
            <span className="mb-2 block">Museum name or city</span>
            <input type="text" value={name} onChange={(event) => change({ name: event.target.value })} className={`${fieldClass} text-base font-normal`} />
          </label>
          <div className="md:pt-7">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input type="checkbox" checked={strongOnly} disabled={!artistId} onChange={(event) => change({ strong: event.target.checked ? '1' : '' })} aria-describedby="strong-rule" className="h-4 w-4 shrink-0 accent-brand" />
              Strong collections of this artist only
            </label>
            <p id="strong-rule" className="mt-1 text-xs text-muted">
              Strong means at least {STRONG_PAINTINGS} paintings by the artist, or at least {STRONG_SHARE * 100}% of all their paintings in our list.
            </p>
          </div>
        </div>
      </form>

      <div role="status" className="space-y-2 text-ink">
        {failed ? <p className="text-danger">The search data could not be loaded. Check your connection and reload the page.</p>
          : unknown ? <p>{unknown}</p>
          : loading ? <p className="text-muted">Loading…</p>
          : !found ? <p className="text-muted">Choose an artist or a place to start. You can also <Link to="/browse" className="text-brand hover:underline">browse all museums</Link>.</p>
          : (
            <>
              <h2 className="text-xl font-semibold">
                {found.results.length.toLocaleString('en-US')} {found.results.length === 1 ? 'museum' : 'museums'}
                {owned && (strongOnly ? ` with a strong ${owned.name} collection` : ` with paintings by ${owned.name}`)}
                {placeName && `, nearest to ${placeName} first`}
              </h2>
              {found.closer && <p>{museumLink(found.closer.museum)} is closer ({distance(found.closer)}){what(found.closer)}.</p>}
              {found.beyond && <p>The nearest is {museumLink(found.beyond.museum)}. It is farther away ({distance(found.beyond)}){what(found.beyond)}.</p>}
            </>
          )}
      </div>

      {!failed && !unknown && !loading && found && found.results.length > 0 && (
        <>
          <ol className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
            {found.results.slice(0, count).map((result) => (
              <li key={result.museum.museum_id} className="flex items-start gap-3 p-4">
                {open && <FavoriteButton museum={result.museum} compact />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    {museumLink(result.museum)}
                    {from && <span className="text-sm font-medium text-ink">{distance(result)}</span>}
                  </div>
                  <p className="text-sm text-muted">{result.museum.city}, {result.museum.state_province}</p>
                  <ProgramBadges programs={result.museum.programs} />
                  {owned && <Owned result={result} holdings={owned} />}
                </div>
              </li>
            ))}
          </ol>
          {found.results.length > count && (
            <button type="button" onClick={() => setShown({ key, count: count + PER_PAGE })} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">
              Show more ({(found.results.length - count).toLocaleString('en-US')} left)
            </button>
          )}
        </>
      )}

      <p className="border-t border-line pt-4 text-xs text-muted">
        Distances are straight lines, so the drive is longer.{' '}
        {owned && <>Paintings are those the museum owns, according to <External href={wikidata(owned.id)}>{owned.source}</External> on {owned.retrieved_on}. The list may be incomplete, and a work may not be on display. </>}
        Towns: <External href="https://www.geonames.org/">GeoNames</External>, <External href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</External>, positions rounded.
      </p>
    </div>
  )
}

/** Why a museum matched, with links to the works. */
function Owned({ result, holdings }: { result: Result; holdings: ArtistHoldings }) {
  return (
    <p className="mt-1 text-sm text-ink">
      {paintings(result.paintings)} by {holdings.name}
      {result.notable.length > 0 && (
        <span className="text-muted">
          {result.notable.length < result.paintings ? ', including ' : ': '}
          {result.notable.map((work, index) => <span key={work.id}>{index > 0 && ' · '}<External href={wikidata(work.id)}>{work.title}</External></span>)}
        </span>
      )}
      {result.shared && <span className="block text-xs text-muted">Belongs to a collection shown at more than one museum.</span>}
    </p>
  )
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="text-brand hover:underline">{children}</a>
}

function Select({ label, value, options, onChange, disabled }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <label className="block text-sm font-medium text-ink">
      <span className="mb-2 block">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className={`${fieldClass} text-base font-normal disabled:opacity-60`}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  )
}
