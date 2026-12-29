import { Link } from 'react-router-dom'
import { External, Part } from '../components/PageParts'

const REPOSITORY = 'https://github.com/MakeBoldSolutions/MuseumSpark'
const link = 'text-brand hover:underline'

/** What the site is, how far to trust it, and where to read more. */
export default function AboutPage() {
  return (
    <div className="max-w-3xl space-y-10">
      <header>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">About MuseumSpark</h1>
        <p className="mt-3 text-lg text-muted">MuseumSpark helps you choose which museums to visit, and get the most from a museum membership.</p>
      </header>

      <Part id="why" title="Why it exists">
        <p>
          It began with a Walker Art Center membership that is good at more than a thousand other museums. A list that long does not tell you
          where to go. MuseumSpark adds what you need to choose: which museum has the painters you love, what is near you, and
          which collections are worth a trip.
        </p>
        <p>
          Start with <Link to="/search" className={link}>Find art</Link>, or read <Link to="/memberships" className={link}>how memberships work</Link>.
        </p>
      </Part>

      <Part id="trust" title="How far you can trust it">
        <ul className="list-disc space-y-2 pl-6">
          <li><strong>Paintings and memberships</strong> come from public sources and are checked again regularly. They can be incomplete. A painting a museum owns is not always on display.</li>
          <li><strong>Scores and descriptions</strong> are written with the help of AI, from Wikipedia and museum websites. People have not checked all of them.</li>
          <li><strong>Before you travel,</strong> check hours, prices and membership rules with the museum.</li>
        </ul>
      </Part>

      <Part id="more" title="Read more">
        <ul className="space-y-3">
          <li><Link to="/roadmap" className={`font-medium ${link}`}>Progress and plans</Link>: what works, and what comes next</li>
          <li><Link to="/roadmap/scoring" className={`font-medium ${link}`}>Scoring</Link>: how a collection gets its score</li>
          <li><Link to="/roadmap/pipeline" className={`font-medium ${link}`}>Data sources</Link>: the steps from a list of names to a museum page</li>
          <li><Link to="/roadmap/data-model" className={`font-medium ${link}`}>Data fields</Link>: every field we keep, for developers</li>
        </ul>
      </Part>

      <Part id="who" title="Who makes it">
        <p>
          <External href="https://markhazleton.com">Mark Hazleton</External> of <External href="https://makeboldsolutions.com">Make Bold Solutions</External>.
          MuseumSpark is independent of the museums and programs it lists. The code and the data are <External href={REPOSITORY}>on GitHub</External>, where
          you can also <External href={`${REPOSITORY}/issues`}>report a mistake</External>.
        </p>
      </Part>
    </div>
  )
}
