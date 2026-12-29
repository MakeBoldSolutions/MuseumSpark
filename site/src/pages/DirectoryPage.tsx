import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { loadDirectory, loadPrograms } from '../lib/api'
import { ANY_PROGRAM, describeLimits, PROGRAM_GUIDE, PROGRAM_OPTIONS } from '../lib/programs'
import { plain } from '../lib/search'
import type { DirectoryEntry, ProgramsFile } from '../lib/types'

const PER_PAGE = 50
const CHANGES_SHOWN = 40
const CORRECTIONS = 'https://github.com/MakeBoldSolutions/MuseumSpark/issues'
const number = (value: number) => value.toLocaleString('en-US')
const fieldClass = 'w-full rounded-md border border-line bg-panel px-4 py-2 text-base font-normal focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

/** Every place in every reciprocal program, and how that list is made and kept current. */
export default function DirectoryPage() {
  const [facts, setFacts] = useState<ProgramsFile | null>(null)
  const [places, setPlaces] = useState<DirectoryEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    Promise.all([loadPrograms(), loadDirectory()]).then(([programs, all]) => {
      setFacts(programs)
      setPlaces(all)
    }).catch(() => setFailed(true))
  }, [])

  return (
    <div className="space-y-10">
      <header>
        <p className="text-sm"><Link to="/memberships" className="text-brand hover:underline">How memberships work</Link></p>
        <h1 className="mt-1 text-3xl font-bold text-ink sm:text-4xl">Every museum in every program</h1>
        <p className="mt-3 max-w-3xl text-lg text-muted">
          {facts ? `${number(facts.places)} places in five reciprocal programs, in one list.` : 'Five reciprocal programs in one list.'} We check the programs’ lists every week.
        </p>
        <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {[['list', 'The list'], ['programs', 'Program by program'], ['made', 'How the list is made'], ['changes', 'Who joined and left']].map(([id, text]) => (
            <a key={id} href={`#${id}`} className="font-medium text-brand hover:underline">{text}</a>
          ))}
        </nav>
      </header>

      {failed && <p className="text-danger">The list could not be loaded. Check your connection and reload the page.</p>}
      {!failed && !(facts && places) && <p role="status" className="text-muted">Loading…</p>}
      {facts && places && (
        <>
          <Part id="list" title="The list"><Places places={places} /></Part>
          <Part id="programs" title="Program by program"><Programs facts={facts} /></Part>
          <Part id="made" title="How the list is made"><Method facts={facts} /></Part>
          <Part id="changes" title="Who joined and left"><Changes changes={facts.changes} /></Part>
        </>
      )}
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

function Programs({ facts }: { facts: ProgramsFile }) {
  const cell = 'border-b border-line px-3 py-2 text-left align-top'
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-line bg-panel shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr>{['Program', 'Run by', 'On its list', 'With a page here', 'In no other program', 'Limit members from nearby', 'Date of its list', 'Last checked'].map((text) => <th key={text} scope="col" className={`${cell} font-semibold`}>{text}</th>)}</tr>
          </thead>
          <tbody>
            {facts.programs.map((program) => (
              <tr key={program.id}>
                <th scope="row" className={`${cell} font-normal`}>
                  <External href={program.url}>{program.id}</External><span className="block text-muted">{program.name}</span>
                </th>
                <td className={cell}>{PROGRAM_GUIDE[program.id]?.run}</td>
                <td className={cell}>{number(program.listed)}</td>
                <td className={cell}>{number(program.museums)}</td>
                <td className={cell}>{number(program.only)}</td>
                <td className={cell}>{number(program.near_limit)}</td>
                <td className={cell}>{program.list_date || 'Not given'}</td>
                <td className={cell}>{program.read_on ?? 'By hand'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>The benefits of each program are on <Link to="/memberships#programs" className="text-brand hover:underline">the page about memberships</Link>.</p>
    </>
  )
}

function Method({ facts }: { facts: ProgramsFile }) {
  return (
    <>
      <p>
        It began with a gift: a Walker Art Center membership, and <External href={facts.walker.url}>a page with {number(facts.walker.listed)} museums</External> where
        it is good. That page does not say which program each museum is in or what the limits are, and it misses some newer members. So we go to the programs themselves.
      </p>
      <ol className="list-decimal space-y-3 pl-6">
        <li><strong>Read.</strong> Once a week, a program reads the public lists of NARM, ROAM and MARP, and the Walker’s page. We keep only facts: the museum, its place and its limits. Mod/Co and AMRN rarely publish a new list, so a person updates those two.</li>
        <li><strong>Combine.</strong> One museum can have a different name on each list. We match them by phone number, website, or name and place.</li>
        <li><strong>Review.</strong> When a match is not certain, we do not guess. A person decides, and the decision is kept for the next time. Until then the place is in the list without a page.</li>
        <li><strong>Check.</strong> If more than 5% of a program’s museums disappear at once, or far more appear than usual, nothing is published until a person has looked. If a list cannot be read, the last good one stays.</li>
        <li><strong>Publish.</strong> Normal changes go to this site by themselves, with the date of the check.</li>
      </ol>
      <p>
        The details of a museum, such as its address and collection, come from other sources and are not part of a program’s list.
        A program’s list can be wrong or late, so confirm with the museum. Found a mistake? <External href={CORRECTIONS}>Tell us on GitHub</External>.
      </p>
      <p className="text-sm text-muted">MuseumSpark is independent. It is not part of these programs or the Walker Art Center.</p>
    </>
  )
}

function Changes({ changes }: { changes: ProgramsFile['changes'] }) {
  if (!changes.length) return <p>We started to keep track in December 2026. Changes appear here after the next new list.</p>
  return (
    <>
      <ul className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
        {changes.slice(0, CHANGES_SHOWN).map((change) => (
          <li key={`${change.date}|${change.program}|${change.what}|${change.name}|${change.place}`} className="px-4 py-2 text-sm">
            <span className="text-muted">{change.date}</span> <strong className="font-medium">{change.name}</strong>
            <span className="text-muted"> ({[change.city, change.place].filter(Boolean).join(', ')})</span> {change.what} {change.program}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">A museum that changes its name can appear as one that left and one that joined.</p>
    </>
  )
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-32">
      <h2 id={`${id}-title`} className="mb-4 text-2xl font-semibold text-ink">{title}</h2>
      <div className="space-y-4 text-ink">{children}</div>
    </section>
  )
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="text-brand hover:underline">{children}</a>
}
