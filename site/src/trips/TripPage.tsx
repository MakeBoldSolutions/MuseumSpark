import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { download } from '../lib/download'
import { useSavedSite } from '../offline/offline'
import { useMembers } from '../members/context'
import Cards from './Cards'
import { useNotes, usePlan, useTrips } from './context'
import { doneIn, KINDS, type Kind } from './notes'
import { Checklist } from './NoteParts'
import StepMuseums from './StepMuseums'
import StepWhere from './StepWhere'
import TripStops from './TripStops'
import { addStop, addTrip, changeTrip, move, museumCount, removeStop, removeTrip, route, setDay, setMinutes, setOrder, staysOf, summary, writeLink, type Trip } from './trips'
import Today from './Today'
import { PastStops } from './VisitParts'
import { calendarOf } from './calendar'
import { dayOn, useToday } from './running'
import { useMuseumFacts, type MuseumFacts } from './useMuseumFacts'
import { useTowns } from './useTowns'

const STEPS = [
  { id: 'where', label: 'Where', title: 'Where and when' },
  { id: 'museums', label: 'Museums', title: 'Choose museums' },
  { id: 'days', label: 'Days', title: 'Arrange your days' },
  { id: 'take', label: 'Take it', title: 'Take it with you' },
] as const
type StepId = (typeof STEPS)[number]['id']

export default function TripPage() {
  const { tripId } = useParams()
  const { saved } = useTrips()
  const { place } = usePlan()
  const { status } = useMembers()
  const trip = saved.trips.find(({ id }) => id === tripId)
  if (!trip && status === 'checking') return <p role="status" className="text-muted">Loading…</p>
  if (!trip) {
    return (
      <div className="space-y-3 rounded-lg border border-line bg-panel p-6 text-ink">
        <h1 className="text-2xl font-bold">This trip is not in {place === 'browser' ? 'this browser' : 'your account'}</h1>
        <p>{place === 'browser' ? 'A trip stays in the browser where it was made. To open it somewhere else, use “Copy link” on the trip’s page there.'
          : 'It was deleted, or it is in a browser where it was made without signing in.'}</p>
        <p><Link to="/trips" className="text-brand hover:underline">Your trips</Link></p>
      </div>
    )
  }
  return <Plan key={trip.id} trip={trip} />
}

/** Where a trip is opened: at the first thing that is missing. */
const firstStep = (trip: Trip): StepId => (trip.stops.length ? 'days' : staysOf(trip).some(({ town }) => town) ? 'museums' : 'where')

/** A trip in four steps. The visitor can go to any of them at any time. */
function Plan({ trip }: { trip: Trip }) {
  const { saved, update, setNotice } = useTrips()
  const { place, state: { busy, unsaved } } = usePlan()
  const { facts, failed, from } = useMuseumFacts()
  const savedSite = useSavedSite(true)
  const { saved: notes, problem: notesProblem } = useNotes()
  const [only, setOnly] = useState<Kind | ''>('')
  const [printNotes, setPrintNotes] = useState(true)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const today = useToday()
  const day = dayOn(trip, today)
  const [opened] = useState(() => (day ? 'today' : firstStep(trip)))
  const asked = params.get('step') ?? opened
  const onRoad = asked === 'today' && day > 0
  // A link to today is also opened after the trip.
  const at = Math.max(0, STEPS.findIndex(({ id }) => id === (asked === 'today' ? firstStep(trip) : asked)))
  const step = STEPS[at]
  const view = onRoad ? 'today' : step.id
  const { towns, failed: townsFailed } = useTowns(Boolean(trip.town) || trip.nights.some(Boolean))

  // Another step is another page to someone who does not see it.
  const heading = useRef<HTMLHeadingElement>(null)
  const last = useRef<string>(view)
  useEffect(() => {
    if (last.current === view) return
    last.current = view
    // Its Undo would also undo what is done in this step.
    setNotice(null)
    heading.current?.focus()
    heading.current?.scrollIntoView?.({ block: 'center' })
  }, [view, setNotice])

  const change = (edit: (trip: Trip) => Trip | null) => update((now) => changeTrip(now, trip.id, edit))
  const remove = () => {
    const index = saved.trips.indexOf(trip)
    if (update((now) => removeTrip(now, trip.id), { text: `${trip.name} was deleted.`, undo: (now) => addTrip(now, trip, index) })) navigate('/trips')
  }
  const next = STEPS.at(at + 1)
  // In the order of the visits.
  const mine = trip.stops.flatMap(({ museum_id }) => notes.notes.filter((note) => note.museum_id === museum_id))
  const ticks = { tripId: trip.id, done: doneIn(notes, trip.id) }
  const noPrint = printNotes ? '' : 'print:hidden'
  const loose = trip.days ? trip.stops.filter(({ day }) => !day).length : 0

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm print:hidden"><Link to="/trips" className="text-brand hover:underline">All trips</Link></p>
        <h1 className="mt-1 text-3xl font-bold break-words text-ink sm:text-4xl">{trip.name}</h1>
        <p className="mt-1 text-muted">{summary(trip)}{!route(trip) && trip.town && ` · Starts in ${trip.town}`}</p>
        {route(trip) && <p className="text-muted">{route(trip)}</p>}
        {trip.note && <p className="mt-3 hidden whitespace-pre-wrap print:block">{trip.note}</p>}
      </header>

      {day > 0 && (
        <p className="print:hidden">
          <Link to={onRoad ? `?step=${firstStep(trip)}` : '?step=today'} className="inline-flex rounded-md border border-brand bg-tint px-4 py-2 text-sm font-medium text-brand hover:bg-soft">{onRoad ? 'Whole trip' : 'Today'}</Link>
        </p>
      )}
      {!onRoad && <nav aria-label="Steps" className="print:hidden">
        <ol className="grid grid-cols-4 gap-1 rounded-lg border border-line bg-panel p-1">
          {STEPS.map(({ id, label }, index) => (
            <li key={id}>
              <Link to={`?step=${id}`} aria-current={index === at ? 'step' : undefined}
                className={`flex h-full flex-col items-center rounded-md px-1 py-2 text-center text-sm font-medium sm:flex-row sm:justify-center sm:gap-2 ${index === at ? 'bg-brand text-white' : 'text-ink hover:bg-soft'}`}>
                <span>{index + 1}</span><span>{label}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>}

      <section aria-labelledby="step-title" className="space-y-4">
        <h2 id="step-title" ref={heading} tabIndex={-1} className="text-2xl font-semibold text-ink focus:outline-none print:hidden">{onRoad ? 'Today' : step.title}</h2>
        {townsFailed && <p className="text-sm text-danger">The list of towns could not be loaded. Check your connection and reload the page.</p>}
        {failed && view !== 'where' && <p className="text-danger">Museum details could not be loaded. Your trip is safe. Check your connection and reload the page.</p>}

        {notesProblem === 'unreadable' && view !== 'where' && <p className="text-warning print:hidden">Your museum notes cannot be read, so they are not shown. We have not changed them. <Link to="/trips" className="text-brand hover:underline">See what you can do</Link></p>}

        {onRoad && <Today trip={trip} day={day} today={today} facts={facts} cards={saved.cards} places={towns.places} notes={{ list: mine, ticks, only: '', className: noPrint }} />}
        {!onRoad && view === 'days' && <PastStops trip={trip} today={today} />}
        {view === 'where' && <StepWhere trip={trip} towns={towns} />}
        {view === 'museums' && <StepMuseums trip={trip} facts={facts} places={towns.places} />}
        {view === 'days' && (
          <>
            {!trip.stops.length && <Empty>No museums yet. <Link to="?step=museums" className="text-brand hover:underline">Choose museums</Link></Empty>}
            {loose > 0 && <p className="rounded-md bg-warning-tint p-3 text-sm text-warning">{museumCount(loose)} {loose === 1 ? 'has' : 'have'} no day yet. You find {loose === 1 ? 'it' : 'them'} at the end. Choose a day there.</p>}
            {(only || mine.some(({ kind }) => kind !== 'memory')) && (
              <label className="flex flex-wrap items-center gap-2 text-sm text-ink print:hidden">
                Show my notes
                <select value={only} onChange={(event) => setOnly(event.target.value as Kind | '')} className="rounded-md border border-line bg-panel px-2 py-1.5">
                  <option value="">All</option>
                  {KINDS.filter(({ id }) => id !== 'memory').map(({ id, label }) => <option key={id} value={id}>Only “{label}”</option>)}
                </select>
              </label>
            )}
            {(trip.stops.length > 0 || trip.days > 0) && (
              <TripStops trip={trip} facts={facts} cards={saved.cards} places={towns.places} notes={{ list: mine, ticks, only, className: noPrint, onSaved: (kind) => { if (only && only !== kind) setOnly('') } }} actions={{
                move: (id, by) => change((now) => move(now, id, by)),
                setDay: (id, day) => change((now) => setDay(now, id, day)),
                setOrder: (day, ids) => {
                  const before = trip.stops.filter((stop) => stop.day === day).map(({ museum_id }) => museum_id)
                  const order = (ids: string[]) => (now: typeof saved) => changeTrip(now, trip.id, (trip) => setOrder(trip, day, ids))
                  update(order(ids), { text: `Day ${day} has a new order.`, undo: order(before) })
                },
                setMinutes: (id, minutes) => change((now) => setMinutes(now, id, minutes)),
                remove: (id) => {
                  const index = trip.stops.findIndex((stop) => stop.museum_id === id)
                  const stop = trip.stops[index]
                  update((now) => removeStop(now, trip.id, id), { text: `${stop.museum_name} is no longer in ${trip.name}.`, undo: (now) => addStop(now, trip.id, stop, { stop, at: index }) })
                },
              }} />
            )}
            <Cards />
          </>
        )}
        {view === 'take' && (
          <>
            <Calendar trip={trip} facts={facts} ready={Boolean(facts) || failed} />
            <Share trip={trip} notes={mine.some(({ kind }) => kind !== 'memory') && <Include label="Print my museum notes" checked={printNotes} onChange={setPrintNotes} />} />
            <Checklist notes={mine.filter(({ kind }) => kind === 'todo')} ticks={ticks} className={noPrint} />
            {trip.stops.length ? <TripStops trip={trip} facts={facts} cards={saved.cards} places={towns.places} notes={{ list: mine, ticks, only: '', apart: true, className: noPrint }} />
              : <Empty>No museums yet. <Link to="?step=museums" className="text-brand hover:underline">Choose museums</Link></Empty>}
          </>
        )}
        {from && view !== 'where' && <Age from={from} today={today} />}
      </section>

      {next && !onRoad && (
        <p className="print:hidden">
          <Link to={`?step=${next.id}`} className="inline-flex rounded-md bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-deep">Next: {next.title.toLowerCase()}</Link>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-4 text-sm print:hidden">
        <p className="mr-auto text-muted">{place === 'browser' ? 'Saved as you go, in this browser only.' : place === 'copy' ? 'Kept in your account.' : busy ? (unsaved ? 'Not saved yet.' : 'Saving…') : 'Saved in your account.'} Directions open Google Maps, which then sees the two places.{savedSite && ` This trip also opens without a signal${place === 'browser' ? '' : ', but then you cannot change it'}. Some browsers delete what a site keeps after a week without a visit, so open it again shortly before you leave.`}</p>
        {!onRoad && <button type="button" onClick={remove} className="font-medium text-danger hover:underline">Delete trip</button>}
      </div>
    </div>
  )
}

/** How old the facts about the museums are. They are made again about every week. */
function Age({ from, today }: { from: string; today: string }) {
  const old = Date.parse(today) - Date.parse(from) > 30 * 86_400_000
  return (
    <p className={`text-sm ${old ? 'text-warning' : 'text-muted'}`}>
      Museum details are from {new Date(from).toLocaleDateString('en-US', { dateStyle: 'medium' })}.{old && ' That is more than a month ago, so check them before you go.'}
    </p>
  )
}

function Calendar({ trip, facts, ready }: { trip: Trip; facts: MuseumFacts | null; /** Nothing more will be known about the museums. */ ready: boolean }) {
  const loose = trip.stops.filter(({ day }) => !day).length
  return (
    <div className="space-y-3 rounded-lg border border-line bg-panel p-4 shadow-sm print:hidden">
      {!trip.start || !trip.days ? <p className="text-sm text-muted">To put this trip in your calendar, give it a start date in <Link to="?step=where" className="text-brand hover:underline">Where and when</Link>.</p> : (
        <>
          <p className="text-sm text-muted">A calendar file has an entry for each day, with its museums and their addresses. It has no times and none of your notes. After a change to the trip, download it again.{loose > 0 && ` ${museumCount(loose)} without a day ${loose === 1 ? 'is' : 'are'} not in it.`}</p>
          <button type="button" aria-disabled={!ready} onClick={() => { if (ready) download(`${trip.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'trip'}.ics`, 'text/calendar', calendarOf(trip, facts)) }} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft aria-disabled:opacity-40">Download for my calendar</button>
        </>
      )}
    </div>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-lg border border-line bg-panel p-6 text-ink">{children}</p>

function Include({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-brand" />
      {label}
    </label>
  )
}

function Share({ trip, notes }: { trip: Trip; /** The choice to print them, when there are any. */ notes: ReactNode }) {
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
    <div className="space-y-3 rounded-lg border border-line bg-panel p-4 shadow-sm print:hidden">
      <p className="text-sm text-muted">The link opens a copy of the trip on your phone or for a friend. Later changes are not in it. The trip is in the link itself, so anyone who has the link can read it. We do not receive it.{notes && ' Your museum notes are never in the link.'}</p>
      {(nights || trip.town) && <Include label={nights ? 'Include the towns where I start, sleep and finish' : 'Include my starting town'} checked={towns} onChange={setTowns} />}
      {trip.note && <Include label="Include my note" checked={note} onChange={setNote} />}
      {notes}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void copy()} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Copy link</button>
        <button type="button" onClick={() => window.print()} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">Print</button>
      </div>
      <p role="status" className="text-sm text-ink">{answer && (answer.done ? 'Link copied.' : 'The link could not be copied. Select it here and copy it:')}</p>
      {answer && !answer.done && <input readOnly aria-label="Link to this trip" value={link} onFocus={(event) => event.target.select()} className="w-full rounded-md border border-line bg-panel px-3 py-2" />}
    </div>
  )
}
