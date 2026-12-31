import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { loadRubrics } from '../lib/api'
import type { Rubric } from '../lib/types'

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
  const inWords = (text: string) => rubrics.reduce((all, { id, name }) => all.replaceAll(id, `“${name}”`), text)
  return (
    <div className="space-y-3">
      {rubrics.map((rubric) => {
        const { id, name, full_name, version, in_priority_score, about, steps } = rubric
        return (
          <details key={id} id={id} ref={hash === `#${id}` ? asked : undefined} className="scroll-mt-32 rounded-lg border border-line bg-page p-4">
            <summary className="cursor-pointer font-semibold text-ink">{name}{full_name && <span className="font-normal text-muted"> · {full_name}</span>}</summary>
            <div className="mt-3 space-y-3 text-sm text-ink">
              {about.map((text) => <p key={text}>{inWords(text)}</p>)}
              <dl className="divide-y divide-line rounded-lg border border-line bg-panel">
                {steps.map(({ value, name: step, text, example }) => (
                  <div key={value} className="p-3 sm:flex sm:gap-3">
                    <dt className="shrink-0 font-semibold sm:w-44">{value}{step && ` · ${step}`}</dt>
                    <dd className="text-muted">
                      {text}
                      {example && <span className="block">Example: <Link to={`/museums/${example.id}`} className="text-brand hover:underline">{example.name}</Link>, {example.city}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted">{in_priority_score ? 'Counts for the priority score.' : 'Does not count for the priority score.'} Rules from {version}.</p>
            </div>
          </details>
        )
      })}
    </div>
  )
}
