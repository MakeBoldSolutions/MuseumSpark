import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { External, Part } from '../components/PageParts'
import { loadCoverage } from '../lib/api'
import type { Coverage, CoverageFile } from '../lib/types'

const number = (value: number) => value.toLocaleString('en-US')
const percent = (part: number, whole: number) => (whole ? Math.floor((part / whole) * 100) : 0)

const MEASURES: { key: keyof Coverage; of: 'museums' | 'art_museums'; label: string; note?: string }[] = [
  { key: 'website', of: 'museums', label: 'Link to the museum’s website' },
  { key: 'position', of: 'museums', label: 'Place on the map', note: 'Needed to find museums near you' },
  { key: 'membership', of: 'museums', label: 'In a membership program', note: 'Not every museum is in one, so this will never be 100%' },
  { key: 'description', of: 'museums', label: 'Description' },
  { key: 'hours', of: 'museums', label: 'Link to opening hours' },
  { key: 'art_scored', of: 'art_museums', label: 'Art museums with a score', note: 'The score puts the strongest collections first' },
]

/** What works, what is being done and what comes next, with how complete the museum data is. */
export default function RoadmapPage() {
  const [coverage, setCoverage] = useState<CoverageFile | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    loadCoverage().then(setCoverage).catch(() => setFailed(true))
  }, [])
  const total = coverage?.total

  return (
    <div className="space-y-12">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Progress and plans</h1>
        <p className="mt-3 max-w-3xl text-lg text-muted">What MuseumSpark can do today, what we are working on, and what comes after that.</p>
      </header>

      <Part id="plans" title="The plan">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <Column title="Working on now">
            <Item title="Fill the gaps">
              Add missing opening hours and descriptions.
            </Item>
            <Item title="Score more art museums">
              {total ? `${number(total.art_museums - total.art_scored)} of ${number(total.art_museums)} still need a score.` : 'Many still need a score.'}
            </Item>
            <Item title="Scores from people we know">
              A few people with an account can now score the museums they know. Each museum’s page says who gave a score.
            </Item>
            <Item title="Add more museums">
              {coverage ? `${number(coverage.without_page)} places in a membership program have no page here yet.` : 'Some places in a membership program have no page here yet.'}
            </Item>
          </Column>
          <Column title="Next">
            <Item title="AI for the scores of users">It may help to score museums on a new rubric, once it passes a test against scores by a person.</Item>
          </Column>
          <Column title="Later">
            <Item title="Check the descriptions">Have people who know art review them.</Item>
            <Item title="Museums along a route">And plans for a day, if people need them.</Item>
            <Item title="Search by meaning">Questions such as “a quiet house with gardens”. This is still an idea.</Item>
          </Column>
        </div>
      </Part>

      <Part id="works" title="What works today">
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          <Done to="/search" title="Find art near you">Museums by painter and distance</Done>
          <Done to="/rank" title="Rank museums your way">Sliders for the art and places you like</Done>
          <Done to="/trips" title="Trips">Museums by day, from city to city, with directions and a link to take along</Done>
          <Done to="/trips" title="Help with filling a trip">The best art near each city first, or your own ranking, and a shorter order for a day</Done>
          <Done to="/trips" title="Your notes on museums">Written once, private, and in every trip with that museum</Done>
          <Done to="/trips" title="Your trip on the road">A screen for today, and a plan that opens without a signal</Done>
          <Done to="/trips" title="Trips in an account">The same trips, notes and visits on every device, for the few people with an account</Done>
          <Done to="/visited" title="Visited museums">Mark where you have been, and leave those museums out of lists</Done>
          <Done to="/browse" title="Browse all museums">Filter by state, type and membership</Done>
          <Done to="/browse" title="Find museums by a score">Choose one and the least you want, and share the link</Done>
          <Done to="/roadmap/scoring" title="Rubrics">The rules for every score. People with an account can add a score of their own</Done>
          <Done to="/memberships" title="Membership guide">Five programs, what you get and the limits</Done>
          <Done to="/memberships/directory" title="Full directory">Every place in a membership program</Done>
          <Done to="/favorites" title="Favorites">Save museums and artworks for later, without an account</Done>
          <Done to="/memberships/how-the-list-is-made" title="Weekly updates">Paintings and membership lists are checked again</Done>
        </ul>
        <p className="text-sm text-muted">Every change is in the <External href="https://github.com/MakeBoldSolutions/MuseumSpark/blob/main/CHANGELOG.md">changelog</External>.</p>
      </Part>

      <Part id="data" title="How complete the data is">
        {failed && <p className="text-danger">The numbers could not be loaded. Check your connection and reload the page.</p>}
        {!failed && !coverage && <p role="status" className="text-muted">Loading…</p>}
        {coverage && total && (
          <>
            <p>MuseumSpark has {number(total.museums)} museums. This is what we know about them:</p>
            <ul className="space-y-5 rounded-lg border border-line bg-panel p-5 shadow-sm">
              {MEASURES.map(({ key, of, label, note }) => (
                <li key={key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span className="font-medium">{label}</span>
                    <span className="text-sm text-muted"><strong className="text-ink">{percent(total[key], total[of])}%</strong> · {number(total[key])} of {number(total[of])}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-soft" aria-hidden="true">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${percent(total[key], total[of])}%` }} />
                  </div>
                  {note && <p className="mt-1 text-xs text-muted">{note}</p>}
                </li>
              ))}
            </ul>
            <Places places={coverage.places} />
          </>
        )}
      </Part>
    </div>
  )
}

function Places({ places }: { places: CoverageFile['places'] }) {
  const cell = 'border-t border-line px-3 py-2'
  return (
    <details className="rounded-lg border border-line bg-panel shadow-sm">
      <summary className="cursor-pointer px-4 py-3 font-medium text-brand">See each state and country</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>{['Place', 'Museums', 'Description', 'Opening hours', 'Art museums scored'].map((text, index) => (
              <th key={text} scope="col" className={`${cell} font-semibold ${index ? 'text-right' : 'text-left'}`}>{text}</th>
            ))}</tr>
          </thead>
          <tbody>
            {Object.entries(places).sort(([a], [b]) => a.localeCompare(b)).map(([place, counts]) => (
              <tr key={place}>
                <th scope="row" className={`${cell} text-left font-medium`}>{place}</th>
                <td className={`${cell} text-right`}>{number(counts.museums)}</td>
                <td className={`${cell} text-right`}>{percent(counts.description, counts.museums)}%</td>
                <td className={`${cell} text-right`}>{percent(counts.hours, counts.museums)}%</td>
                <td className={`${cell} text-right`}>{counts.art_museums ? `${counts.art_scored} of ${counts.art_museums}` : 'None here'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-panel p-5 shadow-sm">
      <h3 className="text-lg font-semibold text-brand">{title}</h3>
      <ul className="mt-3 space-y-4">{children}</ul>
    </section>
  )
}

function Item({ title, children }: { title: string; children: ReactNode }) {
  return <li><strong className="font-medium">{title}</strong><p className="text-sm text-muted">{children}</p></li>
}

function Done({ title, to, children }: { title: string; to?: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="font-bold text-success">✓</span>
      <span>
        {to ? <Link to={to} className="font-medium text-brand hover:underline">{title}</Link> : <strong className="font-medium">{title}</strong>}
        <span className="block text-sm text-muted">{children}</span>
      </span>
    </li>
  )
}
