import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ProgramBadges from '../components/ProgramBadges'
import { loadArtists, loadHoldings, loadMuseumList, loadRanking } from '../lib/api'
import { PROGRAM_OPTIONS } from '../lib/programs'
import {
  DISTANCES, hasWeights, NEAR, PAINTERS, rank, readRules, sameWeights, STYLES, writeRules,
  type Ranked, type RankingFile, type Rules, type Signal,
} from '../lib/ranking'
import { findArtists, formatDistance, type Artist, type ArtistHoldings } from '../lib/search'
import type { MuseumListItem } from '../lib/types'
import FavoriteButton from '../members/FavoriteButton'
import AddToTrip from '../trips/AddToTrip'
import { useHideVisited } from '../trips/hideVisited'
import { HideVisited, VisitButton, VisitedText } from '../trips/VisitParts'
import { useMembers } from '../members/context'
import Combobox from '../search/Combobox'
import { usePlace } from '../search/usePlace'
import PreferenceSlider from './PreferenceSlider'
import { readSavedRanking, writeSavedRanking } from './savedRanking'

const PER_PAGE = 25
const MAX_PAINTERS = 5
const GROUPS: [Signal['group'], string][] = [['art', 'The art you love'], ['taste', 'Your taste'], ['place', 'The kind of place'], ['mood', 'The mood'], ['users', 'Scores by users']]
/** Many rubrics by users would hide the rest. The others show on request. */
const FIRST_BY_USERS = 5
const number = (value: number) => value.toLocaleString('en-US')

/**
 * The museums in the visitor's own order. "Our pick" is the order until a slider moves. The rules are in the page's address,
 * so that a ranking can be shared, and in the browser when the visitor saves them.
 */
export default function RankingPage() {
  const { open } = useMembers()
  const [params, setParams] = useSearchParams()
  const [museums, setMuseums] = useState<MuseumListItem[] | null>(null)
  const [file, setFile] = useState<RankingFile | null>(null)
  const [artists, setArtists] = useState<Artist[] | null>(null)
  const [loaded, setLoaded] = useState<Record<string, ArtistHoldings>>({})
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(readSavedRanking)
  const [message, setMessage] = useState('')
  const [allByUsers, setAllByUsers] = useState(false)
  const [shown, setShown] = useState({ key: '', count: PER_PAGE })

  useEffect(() => {
    Promise.all([loadMuseumList(), loadRanking(), loadArtists()]).then(([list, ranking, painters]) => {
      setMuseums(list.museums)
      setFile(ranking)
      setArtists(painters)
    }).catch(() => setFailed(true))
  }, [])

  const rules = readRules(params, file?.signals ?? [])
  const change = (changes: Partial<Rules>) => {
    setMessage('')
    setParams(writeRules({ ...rules, ...changes }), { replace: true })
  }
  const setWeight = (id: string, value: number) => change({ weights: { ...rules.weights, [id]: value } })
  const place = usePlace(rules.town, (town) => change({ town }))

  const chosen = rules.artists.flatMap((id) => artists?.find((artist) => artist.id === id) ?? [])
  const wanted = chosen.map(({ id }) => id).join(',')
  useEffect(() => {
    let current = true
    for (const id of wanted ? wanted.split(',') : []) {
      loadHoldings(id).then((found) => current && setLoaded((before) => (before[id] ? before : { ...before, [id]: found }))).catch(() => current && setFailed(true))
    }
    return () => { current = false }
  }, [wanted])
  const holdings = chosen.flatMap(({ id }) => loaded[id] ?? [])

  const { from } = place
  const hiding = useHideVisited()
  const all = museums && file ? rank(museums, file, rules, { from, holdings }) : null
  // Afterwards, so that the others keep their place
  const results = all && hiding.hide ? all.filter(({ museum }) => !hiding.visited.has(museum.museum_id)) : all

  const custom = hasWeights(rules.weights)
  const style = STYLES.find(({ weights, program }) => sameWeights(weights, rules.weights) && (program ?? '') === rules.program)
  const address = writeRules(rules).toString()
  const key = `${address}|${from?.lat},${from?.lon}`
  const count = shown.key === key ? shown.count : PER_PAGE
  const broken = failed || place.failed
  const unscored = custom && !all?.some(({ score }) => score != null)

  const choosePainter = (artist: Artist | null) => {
    if (!artist || rules.artists.includes(artist.id)) return
    change({ artists: [...rules.artists, artist.id].slice(0, MAX_PAINTERS), weights: { ...rules.weights, [PAINTERS]: rules.weights[PAINTERS] || 2 } })
  }
  const dropPainter = (id: string) => {
    const left = rules.artists.filter((other) => other !== id)
    change({ artists: left, weights: { ...rules.weights, [PAINTERS]: left.length ? rules.weights[PAINTERS] ?? 0 : 0 } })
  }
  const reset = () => {
    place.forget()
    setMessage('')
    setParams({}, { replace: true })
  }
  const save = () => {
    const done = writeSavedRanking(address)
    if (done) setSaved(address)
    setMessage(done ? 'Saved in this browser.' : 'Your browser does not let us save this.')
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setMessage(place.isHere ? 'Link copied. Your location is not in it.' : 'Link copied.')
    } catch {
      setMessage('The link could not be copied. Copy the address of this page instead.')
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Rank museums your way</h1>
        <p className="mt-2 max-w-3xl text-muted">You start with our pick. Choose a style or move a slider, and the list follows.</p>
      </header>

      <div role="group" aria-label="Ranking style" className="flex flex-wrap gap-2">
        <Choice active={Boolean(file) && !custom} onClick={() => change({ weights: {}, artists: [], program: '' })}>Our pick</Choice>
        {STYLES.map(({ name, weights, program }) => (
          <Choice key={name} active={style?.name === name} onClick={() => change({ weights, artists: [], program: program ?? '' })}>{name}</Choice>
        ))}
        {custom && !style && <span className="rounded-full border border-brand bg-tint px-4 py-2 text-sm font-semibold text-brand">Your own mix</span>}
      </div>

      {broken && <p className="text-danger">The ranking could not be loaded. Check your connection and reload the page.</p>}
      {!broken && !results && <p role="status" className="text-muted">Loading…</p>}
      {!broken && results && file && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <form onSubmit={(event) => event.preventDefault()} aria-label="What matters to you" className="space-y-4 rounded-lg border border-line bg-panel p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-ink">What matters to you</h2>
            {GROUPS.map(([group, title], index) => {
              const all = file.signals.filter((signal) => signal.group === group)
              const signals = group === 'users' && !allByUsers ? all.filter(({ id }, place) => place < FIRST_BY_USERS || rules.weights[id]) : all
              return signals.length > 0 && (
                <Group key={group} title={title} open={index < 2 || signals.some(({ id }) => rules.weights[id])}>
                  {group === 'mood' && <p className="text-xs text-muted">A computer’s guess from our descriptions, most of them written by AI. These are not facts.</p>}
                  {signals.map(({ id, label, hint, ends, known }) => (
                    <PreferenceSlider key={id} label={label} ends={ends} value={rules.weights[id] ?? 0} onChange={(value) => setWeight(id, value)}
                      hint={`${hint}. Known for ${number(known)} museums`} />
                  ))}
                  {signals.length < all.length && <TextButton onClick={() => setAllByUsers(true)}>Show {all.length - signals.length} more</TextButton>}
                </Group>
              )
            })}
            <Group title="Your painters" open>
              {chosen.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {chosen.map(({ id, name }) => (
                    <li key={id}>
                      <button type="button" onClick={() => dropPainter(id)} aria-label={`Remove ${name}`} className="rounded-full bg-tint px-3 py-1 text-sm font-medium text-brand hover:bg-soft">
                        {name} <span aria-hidden="true">×</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {chosen.length < MAX_PAINTERS && (
                <Combobox key={wanted} label={chosen.length ? 'Add another painter' : 'Add a painter'} placeholder="Monet" chosen="" loading={!artists}
                  find={(text) => findArtists(artists ?? [], text)}
                  show={(artist) => ({ key: artist.id, label: artist.name, detail: `${artist.museums} ${artist.museums === 1 ? 'museum' : 'museums'}` })}
                  onChoose={choosePainter} nothing={(text) => `We do not know of a museum here that owns a painting by "${text}".`} />
              )}
              <PreferenceSlider label="Has my painters" value={rules.weights[PAINTERS] ?? 0} onChange={(value) => setWeight(PAINTERS, value)} disabled={!chosen.length}
                hint={chosen.length ? 'More paintings count for more' : 'Add a painter first'} />
            </Group>
            <Group title="Your trip" open>
              {place.field}
              {place.unknown && <p role="status" className="text-sm text-warning">{place.unknown}</p>}
              <PreferenceSlider label="Close to me" value={rules.weights[NEAR] ?? 0} onChange={(value) => setWeight(NEAR, value)} disabled={!from}
                hint={from ? 'Closer museums move up' : 'Choose a place first'} />
              <label className={`block text-sm font-medium text-ink ${from ? '' : 'opacity-60'}`}>
                <span className="flex justify-between"><span>No farther than</span><span aria-hidden="true" className="text-xs text-brand">{rules.within ? `${rules.within} miles` : 'Any distance'}</span></span>
                <input type="range" min={0} max={DISTANCES.length} step={1} disabled={!from} aria-label="No farther than"
                  aria-valuetext={rules.within ? `${rules.within} miles` : 'Any distance'} value={rules.within ? DISTANCES.indexOf(rules.within) : DISTANCES.length}
                  onChange={(event) => change({ within: DISTANCES[Number(event.target.value)] ?? null })} className="mt-1 h-6 w-full cursor-pointer accent-brand disabled:cursor-not-allowed" />
              </label>
              <label className="block text-sm font-medium text-ink">
                <span className="mb-1 block">Takes my membership card</span>
                <select value={rules.program} onChange={(event) => change({ program: event.target.value })} className="w-full rounded-md border border-line bg-panel px-3 py-2 text-base font-normal focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20">
                  {PROGRAM_OPTIONS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </label>
            </Group>
          </form>

          <section id="ranking" aria-labelledby="ranking-title" className="min-w-0 scroll-mt-32 space-y-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 id="ranking-title" className="mr-auto text-xl font-semibold text-ink">{custom && !unscored ? style?.name ?? 'Your ranking' : 'Our pick'}</h2>
              {(custom || address || place.isHere) && <TextButton onClick={reset}>Start over</TextButton>}
              {custom && <TextButton onClick={save}>Save</TextButton>}
              {custom && <TextButton onClick={copy}>Copy link</TextButton>}
              {saved && saved !== address && <TextButton onClick={() => setParams(new URLSearchParams(saved), { replace: true })}>Open my saved ranking</TextButton>}
              {saved && saved === address && <TextButton onClick={() => { writeSavedRanking(''); setSaved(''); setMessage('Your saved ranking was deleted.') }}>Delete saved ranking</TextButton>}
            </div>
            <p role="status" className="text-sm text-muted">
              {message || `${number(results.length)} ${results.length === 1 ? 'museum' : 'museums'}${place.name ? `, distances from ${place.name}` : ''}. ${custom
                ? 'Arrows compare with our pick.' : 'Only museums that we have scored. The sliders also rank others.'}`}
            </p>
            <HideVisited hiding={hiding} hidden={(all?.length ?? 0) - results.length} />
            {all?.length === 0 && <p>No museum fits. Try a larger distance or another membership.</p>}
            <ol className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm empty:hidden">
              {results.slice(0, count).map((result) => <Row key={result.museum.museum_id} result={result} favorite={open} />)}
            </ol>
            {results.length > count && (
              <button type="button" onClick={() => setShown({ key, count: count + PER_PAGE })} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">
                Show more ({number(results.length - count)} left)
              </button>
            )}
            <details className="rounded-lg border border-line bg-panel p-4 text-sm text-ink">
              <summary className="cursor-pointer font-medium text-brand">How the ranking works</summary>
              <div className="mt-3 space-y-2">
                <p>Every museum has a level from 0 to 5 for each slider. Your score, from 0 to 100, is their average, and what you find more important counts more. It all happens in your browser.</p>
                <p>Painters, birth years, movements and citizenship are facts from Wikidata, and the number of paintings is what we know a museum owns. The list is not complete. Other levels were written with the help of AI, and people have not checked them all.</p>
                <p>The mood sliders work differently. A small language model compared the words of each description with examples, such as a quiet place and a busy one. A museum’s mood is a guess, and a dull or wrong description gives a wrong mood.</p>
                <p>When we do not know something, the museum gets a low level for it, and we say so. <Link to="/roadmap/scoring" className="text-brand hover:underline">How our pick is made</Link></p>
              </div>
            </details>
          </section>

          {custom && results.length > 0 && (
            // On a phone the list is below the sliders, so the first places stay in sight.
            <a href="#ranking" className="sticky bottom-2 z-30 rounded-lg border border-brand bg-panel px-4 py-3 text-sm text-ink shadow-lg lg:hidden">
              <span className="block truncate">{results.slice(0, 3).map(({ museum }, index) => `${index + 1}. ${museum.museum_name}`).join('  ')}</span>
              <span className="font-medium text-brand">See the list</span>
            </a>
          )}
        </div>
      )}
    </div>
  )
}

function Row({ result: { museum, place, score, moved, miles, reasons, missing }, favorite }: { result: Ranked; favorite: boolean }) {
  return (
    <li className="flex items-start gap-3 p-4">
      <span className="w-9 shrink-0 text-right text-lg font-semibold text-muted">{place}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <Link to={`/museums/${museum.museum_id}`} className="font-medium text-brand hover:underline">{museum.museum_name}</Link>
          {score != null && <Move moved={moved} />}
          <span className="ml-auto text-sm font-medium text-ink">{score != null ? <>{score}<span className="text-muted"> of 100</span></> : null}</span>
        </div>
        <p className="text-sm text-muted">{museum.city}, {museum.state_province}{miles != null && ` · ${formatDistance(miles, 'mi')}`} <VisitedText id={museum.museum_id} /></p>
        {reasons.length > 0 && <p className="mt-1 text-sm text-ink">{reasons.map(({ text }) => text).join(' · ')}</p>}
        {missing.length > 0 && <p className="text-xs text-muted">Not known: {missing.join(', ')}</p>}
        <ProgramBadges programs={museum.programs} />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
        <AddToTrip museum={museum} compact />
        {favorite && <FavoriteButton museum={museum} compact />}
        <VisitButton museum={museum} compact />
      </div>
    </li>
  )
}

function Move({ moved }: { moved: number | null }) {
  if (moved === 0) return null
  if (moved == null) return <span className="rounded bg-soft px-1.5 py-0.5 text-xs text-muted">Not in our pick</span>
  return (
    <span className={`text-xs font-semibold ${moved > 0 ? 'text-success' : 'text-muted'}`}>
      <span aria-hidden="true">{moved > 0 ? '▲' : '▼'} {Math.abs(moved)}</span>
      <span className="sr-only">{moved > 0 ? 'up' : 'down'} {Math.abs(moved)} {Math.abs(moved) === 1 ? 'place' : 'places'}</span>
    </span>
  )
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`rounded-full border px-4 py-2 text-sm ${active ? 'border-brand bg-tint font-semibold text-brand' : 'border-line bg-panel font-medium text-ink hover:bg-soft'}`}>
      {children}
    </button>
  )
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className="text-sm font-medium text-brand hover:underline">{children}</button>
}

/** Stays as the visitor left it: `open` only says how it starts. */
function Group({ title, open, children }: { title: string; open: boolean; children: ReactNode }) {
  const [start] = useState(open)
  return (
    <details open={start} className="border-t border-line pt-3">
      <summary className="cursor-pointer font-medium text-ink">{title}</summary>
      <div className="mt-3 space-y-5">{children}</div>
    </details>
  )
}
