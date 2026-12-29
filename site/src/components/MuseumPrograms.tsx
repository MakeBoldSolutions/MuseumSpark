import { Link } from 'react-router-dom'
import { describeLimits, PROGRAM_GUIDE } from '../lib/programs'
import type { Membership } from '../lib/types'

/** Which membership cards this museum accepts, and under which limits. */
export default function MuseumPrograms({ membership }: { membership?: Membership }) {
  const programs = membership?.programs ?? []
  return (
    <div className="space-y-4 text-sm">
      {programs.length === 0 && (
        <p className="text-ink">
          {membership?.walker
            ? 'The Walker Art Center lists this museum as a reciprocal partner, but we did not find it on the list of any program. Call before you go.'
            : 'We did not find this museum on the list of a reciprocal program, so expect to pay admission.'}
        </p>
      )}
      <ul className="space-y-4">
        {programs.map(({ id, name, url, list_date, read_on, limits }) => (
          <li key={id}>
            <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">{id}</a>
            <span className="text-muted"> · {name}</span>
            {PROGRAM_GUIDE[id] && <p className="mt-1 text-ink">{PROGRAM_GUIDE[id].gets}</p>}
            {describeLimits(limits).length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink">{describeLimits(limits).map((text) => <li key={text}>{text}</li>)}</ul>
            )}
            <p className="mt-1 text-xs text-muted">
              {[list_date && `List: ${list_date}`, read_on && `checked ${read_on}`].filter(Boolean).join(', ')}
            </p>
          </li>
        ))}
      </ul>
      <p className="border-t border-line pt-3 text-xs text-muted">
        {programs.length > 0 && 'Your card must show the program’s name or logo. Museums can change their rules, so confirm before you go. '}
        <Link to="/memberships" className="text-brand hover:underline">How reciprocal memberships work</Link>
      </p>
    </div>
  )
}
