import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { loadRubrics } from '../lib/api'
import { rulesBy } from '../lib/scoreSources'
import type { Rubric } from '../lib/types'

/** A version can have a number after the day. */
const day = (version: string) => version.slice(0, 10)

/** The rules for each score. The address can name one, which is then open. */
export default function Rubrics() {
  const [rubrics, setRubrics] = useState<Rubric[] | null>(null)
  const [failed, setFailed] = useState(false)
  const { hash } = useLocation()
  const asked = useRef<HTMLDetailsElement>(null)
  useEffect(() => { loadRubrics().then(setRubrics).catch(() => setFailed(true)) }, [])
  useEffect(() => {
    if (!asked.current) return
    asked.current.open = true
    asked.current.querySelector('summary')?.focus({ preventScroll: true })
    asked.current.scrollIntoView?.()
  }, [hash, rubrics])

  if (failed) return <p className="text-danger">The rubrics could not be loaded. Check your connection and reload the page.</p>
  if (!rubrics) return <p className="text-muted">Loading the rubrics…</p>
  /** The rules name other scores by their field. */
  const inWords = (text: string) => rubrics.reduce((all, { id, name }) => all.replaceAll(id, () => `“${name}”`), text)
  const byUsers = rubrics.filter(({ made_by }) => made_by)
  const show = ({ id, name, full_name, version, made_by, in_priority_score, about, steps }: Rubric) => (
    <details key={id} id={id} ref={hash === `#${id}` ? asked : undefined} className="scroll-mt-32 wrap-anywhere rounded-lg border border-line bg-page p-4">
      <summary className="cursor-pointer font-semibold text-ink">{name}{full_name && <span className="font-normal text-muted"> · {full_name}</span>}</summary>
      <div className="mt-3 space-y-3 text-sm text-ink">
        {about.map((text) => <p key={text}>{inWords(text)}</p>)}
        <dl className="divide-y divide-line rounded-lg border border-line bg-panel">
          {steps.map(({ value, name: step, text, example }) => (
            <div key={value} className="p-3 sm:flex sm:gap-3">
              <dt className="shrink-0 font-semibold sm:w-44">{value}{step && ` · ${step}`}</dt>
              <dd className="min-w-0 text-muted">
                {text}
                {example && <span className="block">Example: <Link to={`/museums/${example.id}`} className="text-brand hover:underline">{example.name}</Link>, {example.city}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted">{in_priority_score ? 'Counts for the priority score.' : 'Does not count for the priority score.'} {made_by ? `${rulesBy(made_by)}, from ${day(version)}.` : `Rules from ${day(version)}.`}</p>
      </div>
    </details>
  )
  return (
    <div className="space-y-3">
      {rubrics.filter(({ made_by }) => !made_by).map(show)}
      {byUsers.length > 0 && (
        <>
          <h3 className="pt-4 text-xl font-bold text-ink">Rubrics by users</h3>
          <p className="text-muted">Users, or the owner of this site, wrote these rules and chose the examples. Their scores never change the priority score.</p>
          {byUsers.map(show)}
        </>
      )}
    </div>
  )
}
