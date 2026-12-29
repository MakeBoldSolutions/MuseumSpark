import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { loadPrograms } from '../lib/api'
import { PROGRAM_GUIDE } from '../lib/programs'
import type { ProgramsFile } from '../lib/types'

const WALKER_LEVELS = 'https://www.walkerart.org/join-give/membership/'
const number = (value: number) => value.toLocaleString('en-US')

/** What the reciprocal programs are, how museums take part, and how to find the best places to use a card. */
export default function MembershipsPage() {
  const [data, setData] = useState<ProgramsFile | null>(null)
  const [failed, setFailed] = useState(false)
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])
  useEffect(() => {
    loadPrograms().then(setData).catch(() => setFailed(true))
  }, [])

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">One membership, many museums</h1>
        <p className="mt-3 max-w-3xl text-lg text-muted">
          Join one museum at the right level, and museums across the country treat you as a member too.
          {data && ` ${number(data.museums)} museums on this site take part.`} Here is how it works, and how to find the ones worth the trip.
        </p>
        <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {[['how', 'How it works'], ['programs', 'The programs'], ['find', 'Find the best places'], ['visit', 'Before you go'], ['more', 'Full directory']].map(([id, text]) => (
            <a key={id} href={`#${id}`} className="font-medium text-brand hover:underline">{text}</a>
          ))}
        </nav>
      </header>

      <Part id="how" title="How it works">
        <p>
          A <strong>reciprocal program</strong> is an agreement between museums. Each museum welcomes the others’ members, usually with free
          admission, and its own members get the same in return. You cannot join a program yourself. You join a museum that belongs to it.
        </p>
        <ol className="list-decimal space-y-2 pl-6">
          <li><strong>A museum joins a program.</strong> It agrees to welcome members of the other museums, and may set limits, such as no members from a museum nearby.</li>
          <li><strong>It chooses which membership level includes the program.</strong> This is usually one of the higher levels, not the cheapest.</li>
          <li><strong>Your card shows the program’s name or logo.</strong> That mark is what the front desk looks for.</li>
        </ol>
        <p>
          A museum can belong to several programs, and that is how the lists get so long. The Walker Art Center in Minneapolis belongs to all five
          below. Its <External href={WALKER_LEVELS}>Travelers membership</External> puts them together in{' '}
          {data ? <External href={data.walker.url}>one list of {number(data.walker.listed)} museums</External> : 'one list'}. That list is where MuseumSpark started.
        </p>
      </Part>

      <Part id="programs" title="The five programs">
        {failed && <p className="text-danger">The numbers could not be loaded. Reload the page to try again.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(PROGRAM_GUIDE).map(([id, guide]) => {
            const facts = data?.programs.find((program) => program.id === id)
            return (
              <article key={id} className="flex flex-col rounded-lg border border-line bg-panel p-5 shadow-sm">
                <h3 className="text-lg font-semibold text-ink">{id}</h3>
                {facts && <p className="text-sm text-muted">{facts.name}</p>}
                <p className="mt-2 text-ink">{guide.kind}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <Fact name="Run by">{guide.run}</Fact>
                  <Fact name="You get">{guide.gets}</Fact>
                  <Fact name="For">{guide.people}</Fact>
                  <Fact name="Good to know">{guide.know}</Fact>
                </dl>
                {facts && (
                  <p className="mt-auto pt-4 text-sm text-muted">
                    <Link to={`/browse?program=${encodeURIComponent(id)}`} className="font-medium text-brand hover:underline">See {number(facts.museums)} museums</Link>
                    {' · '}<External href={facts.url}>{number(facts.listed)} on the program’s list</External>
                    {facts.list_date && ` (${facts.list_date})`}
                  </p>
                )}
              </article>
            )
          })}
        </div>
      </Part>

      <Part id="find" title="Find the best places for what you want to see">
        <p>With this many museums, the question is not where your card works, but where to use it. Start from what you care about.</p>
        <ul className="grid gap-4 md:grid-cols-2">
          <Idea title="You love an artist" to="/search?artist=Q296&program=any" action="Try it with Monet">
            Choose a painter in Find art and set “Reciprocal membership” to your program. Tick “Strong collections” to skip museums with a single work.
          </Idea>
          <Idea title="You are going somewhere" to="/search?near=Houston%2C+TX&within=50&program=any" action="Try it with Houston">
            Enter the town and a distance. You see every museum nearby that accepts your card, closest first.
          </Idea>
          <Idea title="You want the very best" to="/browse?program=any" action="Browse by quality">
            Browse lists the strongest collections first. A star marks a museum worth planning a trip around.
          </Idea>
          <Idea title="You want to get your money’s worth" to="/browse?program=MARP" action="See the MARP museums">
            Large art museums tend to charge the most, so a free visit there saves the most. Many are in the smaller programs, so check that your card has their logo.
          </Idea>
        </ul>
        <p>Each museum’s page shows its programs, what you get and the limits. Save the ones you like as favorites.</p>
      </Part>

      <Part id="visit" title="Before you go">
        <ul className="list-disc space-y-2 pl-6">
          <li><strong>Check your card.</strong> You need the mark of a program that the museum is in. If your card has not arrived, ask your museum for an email with your name, level and end date.</li>
          <li><strong>Look at the limits.</strong> The distance is measured from <em>your own museum</em>. A museum far from home is rarely a problem; one in your own city often is.</li>
          <li><strong>Call or look at the museum’s website.</strong> Ask how to book a free ticket online, how many people are included, and whether special exhibitions cost extra.</li>
          <li><strong>Bring the card and a photo ID.</strong></li>
        </ul>
      </Part>

      <Part id="more" title="See every place, and how the list is made">
        <p>
          The <Link to="/memberships/directory" className="font-medium text-brand hover:underline">full directory</Link> puts all five programs in one list
          {data && ` of ${number(data.places)} places`}, including those without a page here yet. It also shows where the list comes from, how it is checked, and who joined or left.
        </p>
      </Part>

      <footer className="space-y-1 border-t border-line pt-4 text-xs text-muted">
        <p>
          Which museums take part comes from each program’s public list.
          {data && ` Last checked: ${data.programs.filter((p) => p.read_on).map((p) => `${p.id} ${p.read_on}`).join(', ')}. The Mod/Co and AMRN lists are updated by hand.`}
        </p>
        <p>MuseumSpark is independent. It is not part of these programs or the Walker Art Center, and a list can be wrong. The museum decides.</p>
      </footer>
    </div>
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

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return <div><dt className="font-medium text-muted">{name}</dt><dd className="text-ink">{children}</dd></div>
}

function Idea({ title, to, action, children }: { title: string; to: string; action: string; children: ReactNode }) {
  return (
    <li className="rounded-lg border border-line bg-panel p-5 shadow-sm">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm">{children}</p>
      <Link to={to} className="mt-3 inline-block text-sm font-medium text-brand hover:underline">{action} →</Link>
    </li>
  )
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="text-brand hover:underline">{children}</a>
}
