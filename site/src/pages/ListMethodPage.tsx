import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { External, Part } from '../components/PageParts'
import { loadPrograms } from '../lib/api'
import { PROGRAM_GUIDE } from '../lib/programs'
import type { ProgramsFile } from '../lib/types'

const CHANGES_SHOWN = 40
const CORRECTIONS = 'https://github.com/MakeBoldSolutions/MuseumSpark/issues'
const number = (value: number) => value.toLocaleString('en-US')

/** Where the list of reciprocal museums comes from, how it stays current, and what changed. */
export default function ListMethodPage() {
  const [facts, setFacts] = useState<ProgramsFile | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    loadPrograms().then(setFacts).catch(() => setFailed(true))
  }, [])

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">How the list is made</h1>
        <p className="mt-3 max-w-3xl text-lg text-muted">We combine the lists of five reciprocal programs, and check most of them every week.</p>
      </header>
      {failed && <p className="text-danger">The numbers could not be loaded. Check your connection and reload the page.</p>}
      {!failed && !facts && <p role="status" className="text-muted">Loading…</p>}
      {facts && (
        <>
          <Part id="made" title="From five lists to one"><Method facts={facts} /></Part>
          <Part id="programs" title="Program by program"><Programs facts={facts} /></Part>
          <Part id="changes" title="Who joined and left"><Changes changes={facts.changes} /></Part>
        </>
      )}
    </div>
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
