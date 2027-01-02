import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import MuseumText from '../components/MuseumText'
import MuseumArtists from '../components/MuseumArtists'
import MuseumPrograms from '../components/MuseumPrograms'
import FavoriteButton from '../members/FavoriteButton'
import AddToTrip from '../trips/AddToTrip'
import { MuseumVisit, VisitButton } from '../trips/VisitParts'
import { usePlan } from '../trips/context'
import { MuseumNotes } from '../trips/NoteParts'
import { loadMuseum } from '../lib/api'
import { isFullRecord } from '../lib/fullness'
import { levelOf, rubricPath, rulesBy, scoreOf, strengthOf, type Score, type Source } from '../lib/scoreSources'
import type { Museum, ScoreByUsers } from '../lib/types'
import { ART_INSTITUTE } from '../artic/api'

const SOURCES: Record<Source, string> = {
  owner: 'Scored by the owner of this site',
  user: 'Scored by a user',
  ai: 'Scored by AI',
  paintings: 'From the paintings we know of',
}

// MRD v3: Collection-Based Strength replaces Collection Tier (0-5 scale)
const COLLECTION_STRENGTH_MAP: Record<number, string> = {
  5: 'Canon-Defining',
  4: 'Major Scholarly',
  3: 'Strong Regional',
  2: 'Modest',
  1: 'Limited',
  0: 'None',
}

// MRD v3: Updated 0-5 scale for art strength fields
const STRENGTH_MAP: Record<number, string> = {
  5: 'Canon-Defining',
  4: 'Major Scholarly',
  3: 'Strong Regional',
  2: 'Modest',
  1: 'Limited',
  0: 'None',
}

// MRD v3: Exhibitions & Curatorial Authority (ECA)
const ECA_MAP: Record<number, string> = {
  5: 'Field-Shaping',
  4: 'Nationally Recognized',
  3: 'Strong Regional',
  2: 'Competent',
  1: 'Minimal',
  0: 'None',
}

// MRD v3: Historical Context
const CONTEXT_MAP: Record<number, string> = {
  5: 'Canon-Defining',
  4: 'Deep, Integrated',
  3: 'Intentional Framing',
  2: 'Descriptive',
  1: 'Minimal',
  0: 'None',
}

function Section({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-lg border border-line bg-panel shadow-sm ${className}`}>
      <div className="border-b border-line bg-page px-4 py-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink">{title}</h2>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function Field({ label, value, href }: { label: string; value: React.ReactNode; href?: string | null }) {
  let content = value
  if (content === null || content === undefined) return null
  if (href && typeof content === 'string') {
    content = (
      <a href={href} target="_blank" rel="noreferrer" className="text-brand hover:underline">
        {content}
      </a>
    )
  }
  return (
    <div className="mb-3 last:mb-0">
      <div className="text-xs font-medium text-muted uppercase">{label}</div>
      <div className="text-sm text-ink">{content}</div>
    </div>
  )
}

function RatingBar({ label, value }: { label: string; value: number | null | undefined }) {
  if (!value) return null
  const pct = (value / 5) * 100
  const colorClass = value >= 4 ? 'bg-success' : value >= 3 ? 'bg-brand' : 'bg-line'
  
  return (
    <div className="mb-4">
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="text-muted">{STRENGTH_MAP[value] || value}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-soft">
        <div className={`h-full ${colorClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** The name of a score, with a link to its rules. */
function ScoreName({ id, label }: { id: string; label: string }) {
  return <Link to={rubricPath(id)} title={`How ${label} is scored`} className="font-medium text-ink underline decoration-line underline-offset-4 hover:text-brand">{label}</Link>
}

function ScoreLine({ id, label, value, word }: { id: string; label: string; value: number; word: string }) {
  return (
    <>
      <div className="mb-1 flex justify-between gap-3 text-sm">
        <ScoreName id={id} label={label} />
        <span className="text-right text-muted">{word} <span className="whitespace-nowrap">({value} of 5)</span></span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-soft">
        <div className={`h-full ${value >= 4 ? 'bg-success' : value >= 3 ? 'bg-brand' : 'bg-line'}`} style={{ width: `${value * 20}%` }} />
      </div>
    </>
  )
}

/** A score with the words for its level, and who gave it. `older`: the scores by a user from before the rules changed. */
function ScoreBar({ id, label, score, words = STRENGTH_MAP, older }: { id: string; label: string; score: Score<number> | null; words?: Record<number, string>; older?: string[] }) {
  if (!score) return null
  return (
    <div className="mb-4">
      <ScoreLine id={id} label={label} value={score.value} word={words[score.value]} />
      <GivenBy id={id} by={score.by} older={older} />
    </div>
  )
}

function GivenBy({ id, by, older }: { id: string; by: Source; older?: string[] }) {
  return <p className="mt-1 text-xs text-muted">{SOURCES[by]}{by === 'user' && older?.includes(id) && ` · ${OLDER}`}</p>
}

function ScoreLevel({ id, label, score, older }: { id: string; label: string; score: Score<string> | null; older?: string[] }) {
  if (!score) return null
  return (
    <div className="mb-4">
      <div className="flex justify-between gap-3 text-sm">
        <ScoreName id={id} label={label} />
        <span className="text-right text-muted">{score.value}</span>
      </div>
      <GivenBy id={id} by={score.by} older={older} />
    </div>
  )
}

const OLDER = 'Scored with older rules'

/** The scores on rubrics that users made. One without a score is named too: not scored is not a 0. */
function ScoresByUsers({ scores }: { scores: ScoreByUsers[] }) {
  const scored = scores.filter(({ score }) => score != null)
  const disagree = scores.filter((score) => score.disagree)
  const open = scores.filter(({ score, disagree }) => score == null && !disagree)
  const names = (list: ScoreByUsers[]) => list.map(({ id, name }, index) => <span key={id}>{index > 0 && ', '}<ScoreName id={id} label={name} /></span>)
  return (
    <Section title="Scores by users">
      <div className="space-y-4 wrap-anywhere text-sm">
        {scored.map(({ id, name, made_by, score, step, older }) => (
          <div key={id}>
            <ScoreLine id={id} label={name} value={score!} word={step!} />
            <p className="mt-1 text-xs text-muted">{SOURCES.user} · {rulesBy(made_by)}{older && ` · ${OLDER}`}</p>
          </div>
        ))}
        {disagree.length > 0 && <p className="text-muted">Users disagree, so there is no score yet: {names(disagree)}</p>}
        {open.length > 0 && <p className="text-muted">Not scored: {names(open)}</p>}
      </div>
    </Section>
  )
}

function ExternalStepLink({ label, url, primary = false }: { label: string; url?: string | null; primary?: boolean }) {
  if (!url) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-block w-full rounded-md px-4 py-2 text-center text-sm font-medium transition-colors ${
        primary
          ? 'bg-brand text-white hover:bg-brand-deep'
          : 'border border-line bg-panel text-ink hover:bg-page'
      }`}
    >
      {label}
    </a>
  )
}

export default function MuseumDetailPage() {
  const { place } = usePlan()
  const { museumId } = useParams()
  const id = museumId ? decodeURIComponent(museumId) : ''
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [museum, setMuseum] = useState<Museum | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Reset state when ID changes
  const [prevId, setPrevId] = useState(id)
  if (id !== prevId) {
    setPrevId(id)
    setLoading(true)
    setFailed(false)
    setMuseum(null)
  }

  useEffect(() => {
    let cancelled = false

    loadMuseum(id)
      .then((found) => {
        if (!cancelled) setMuseum(found)
      })
      .catch((e: unknown) => {
        console.error(e)
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [id, attempt])

  function retry() {
    setLoading(true)
    setFailed(false)
    setAttempt(attempt + 1)
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-line bg-panel p-6">
        <div className="text-lg text-muted animate-pulse">Loading museum details...</div>
      </div>
    )
  }

  if (!museum) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-line bg-panel p-6 text-center">
        <h1 className="mb-2 text-xl font-semibold text-ink">{failed ? 'This museum could not be loaded' : 'Museum not found'}</h1>
        <p className="text-sm text-muted">
          {failed ? 'Check your connection, then try again.' : 'The link may be old or mistyped. Search the list to find the museum.'}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {failed && (
            <button type="button" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-deep" onClick={retry}>
              Try again
            </button>
          )}
          <Link className="rounded-md bg-panel px-4 py-2 text-sm font-medium text-ink shadow-sm ring-1 ring-line hover:bg-page" to="/browse">
            Browse museums
          </Link>
        </div>
      </div>
    )
  }

  const isFull = isFullRecord(museum)
  const isArt = museum.primary_domain === 'Art' || museum.museum_type?.toLowerCase().includes('art')
  const reputation = levelOf(museum, 'reputation_level')
  const collection = levelOf(museum, 'collection_level')
  const exhibitions = scoreOf(museum, 'eca_score')
  const hasScores = museum.art_from_paintings || museum.user_scores || museum.suggested_scores || reputation || collection || museum.is_scored || museum.is_scoreable || (museum.priority_score !== null && museum.priority_score !== undefined)
  const hasContent = museum.content_summary || museum.content_description || museum.content_highlights
  const hasPlannerData = museum.planner_priority_score || museum.planner_outcome_tier || museum.planner_notes

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl border border-line bg-panel p-6 shadow-sm md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-muted">
              <span>{museum.city}, {museum.state_province}</span>
              {museum.country && <span>• {museum.country}</span>}
            </div>
            <h1 className="text-3xl font-bold text-ink sm:text-4xl">{museum.museum_name}</h1>
            <div className="flex flex-wrap gap-2">
              <AddToTrip museum={museum} />
              <FavoriteButton museum={museum} />
              <VisitButton museum={museum} />
            </div>
            <MuseumVisit museum={museum} />
            {museum.alternate_names && museum.alternate_names.length > 0 && (
              <p className="text-sm text-muted">Also known as: {museum.alternate_names.join(', ')}</p>
            )}
            {museum.status === 'closed' && (
              <p className="mt-2 rounded-md bg-warning-tint p-3 text-sm text-warning">
                <strong>This museum is closed.</strong>{museum.notes && !museum.notes.startsWith('CSV:') && ` ${museum.notes}`}
              </p>
            )}
            
            <div className="mt-2 flex flex-wrap gap-2">
              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${isFull ? 'bg-success-tint text-success' : 'bg-warning-tint text-warning'}`}>
                {isFull ? 'Complete Record' : 'Draft Record'}
              </span>
              {museum.museum_type && (
                <span className="inline-flex items-center rounded-full bg-soft px-2.5 py-0.5 text-xs font-medium text-ink">
                  {museum.museum_type}
                </span>
              )}
              {reputation && (
                <span className="inline-flex items-center rounded-full bg-tint px-2.5 py-0.5 text-xs font-medium text-brand">
                  {reputation.value} Reputation
                </span>
              )}
              {typeof museum.collection_based_strength === 'number' && (
                <span className="inline-flex items-center rounded-full bg-soft px-2.5 py-0.5 text-xs font-medium text-ink">
                  {COLLECTION_STRENGTH_MAP[museum.collection_based_strength]} Collection
                </span>
              )}
              {exhibitions && exhibitions.value >= 4 && (
                <span className="inline-flex items-center rounded-full bg-warning-tint px-2.5 py-0.5 text-xs font-medium text-warning">
                  {ECA_MAP[exhibitions.value]} Curatorial Program
                </span>
              )}
              {museum.must_see_candidate && (
                <span className="inline-flex items-center rounded-full bg-tint px-2.5 py-0.5 text-xs font-medium text-brand">
                  ★ Must-See Candidate
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-shrink-0 flex-col items-end gap-3">
             {museum.overall_quality_score !== undefined && museum.overall_quality_score !== null && (
               <div className="flex flex-col items-center rounded-lg border-2 border-success bg-success-tint p-3 text-center">
                 <span className="text-xs font-semibold uppercase tracking-wider text-success">Quality Score</span>
                 <span className="text-3xl font-bold text-success">{museum.overall_quality_score}</span>
                 <span className="text-xs text-success">Higher is better</span>
               </div>
             )}
             {museum.priority_score !== undefined && museum.priority_score !== null && (
               <div className="flex flex-col items-center rounded-lg border-2 border-brand bg-tint p-3 text-center">
                 <span className="text-xs font-semibold uppercase tracking-wider text-brand">Priority Score</span>
                 <span className="text-3xl font-bold text-brand">{museum.priority_score.toFixed(1)}</span>
                 <span className="text-xs text-brand">Lower is better</span>
               </div>
             )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: 2/3 width */}
        <div className="space-y-6 lg:col-span-2">
          
          {museum.museum_id === ART_INSTITUTE && (
            <Section title="See the Collection">
              <p className="text-ink">Search this museum’s artworks here, see what is on view now, and save the ones you want to visit.</p>
              <Link to="/art-institute" className="mt-3 inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Explore the collection</Link>
            </Section>
          )}

          <Section title="My Notes">
            <p className="mb-3 text-sm text-muted">Private, and in every trip with this museum. {place === 'browser' ? 'Kept in this browser only.' : 'Kept in your account.'}</p>
            <MuseumNotes key={museum.museum_id} museum={museum} />
          </Section>

          {/* LLM-Generated Content Summary */}
          {museum.content_summary && (
            <Section title="About This Museum">
              <div className="prose prose-slate max-w-none">
                <p className="text-lg leading-relaxed text-ink">{museum.content_summary}</p>
                {museum.content_model && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted">
                    <span className="rounded-full bg-soft px-2 py-0.5 font-medium text-ink">
                      AI-Generated with {museum.content_model}
                    </span>
                  </div>
                )}
              </div>
            </Section>
          )}

          {/* LLM-Generated Full Description */}
          {museum.content_description && (
            <Section title="Visitor Experience">
              <div className="prose prose-slate max-w-none leading-relaxed">
                <MuseumText text={museum.content_description} />
              </div>
            </Section>
          )}

          {/* LLM-Generated Highlights */}
          {museum.content_highlights && museum.content_highlights.length > 0 && (
            <Section title="Collection Highlights">
              <ul className="space-y-2">
                {museum.content_highlights.map((highlight, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="flex-shrink-0 text-brand mt-1">✓</span>
                    <span className="text-ink leading-relaxed">{highlight}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Fallback: Old Notes Field */}
          {!hasContent && (
            <Section title="Overview">
              {museum.notes && museum.status !== 'closed' ? (
                <p className="whitespace-pre-wrap text-ink leading-relaxed">{museum.notes}</p>
              ) : (
                <p className="italic text-muted">No description available.</p>
              )}
              
              {museum.visit_priority_notes && (
                 <div className="mt-4 rounded-md bg-soft p-4">
                   <h3 className="mb-1 text-sm font-semibold text-ink">Why Visit?</h3>
                   <p className="text-sm text-ink">{museum.visit_priority_notes}</p>
                 </div>
              )}
            </Section>
          )}

          {hasScores && (isArt || museum.user_scores || museum.suggested_scores) && (
            <Section title="Artistic Profile (MRD v3)">
              <div className="grid gap-8 md:grid-cols-2">
                <div>
                   <h3 className="mb-3 text-sm font-semibold text-ink">Collection Strengths (0-5)</h3>
                   <ScoreBar id="impressionist_strength" label="Impressionist" score={strengthOf(museum, 'impressionist_strength')} older={museum.older_rules} />
                   <ScoreBar id="modern_contemporary_strength" label="Modern & Contemporary" score={strengthOf(museum, 'modern_contemporary_strength')} older={museum.older_rules} />
                   <ScoreBar id="hat_strength" label="Historical Art" score={strengthOf(museum, 'hat_strength')} older={museum.older_rules} />
                   <ScoreBar id="collection_based_strength" label="Collection-Based Strength" score={museum.collection_based_strength == null ? null : { value: museum.collection_based_strength, by: 'ai' }} />
                   <ScoreLevel id="collection_level" label="Collection Level" score={collection} older={museum.older_rules} />
                   {museum.art_from_paintings && <p className="text-xs text-muted">Known paintings can raise a score by AI. We do not know of every painting.</p>}
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-ink">Context & Authority</h3>
                  <ScoreBar id="historical_context_score" label="Historical Context" score={scoreOf(museum, 'historical_context_score')} words={CONTEXT_MAP} older={museum.older_rules} />
                  <ScoreBar id="eca_score" label="Exhibitions & Curatorial (ECA)" score={exhibitions} words={ECA_MAP} older={museum.older_rules} />
                  <ScoreLevel id="reputation_level" label="Reputation" score={reputation} older={museum.older_rules} />
                  
                  {museum.primary_art && (
                    <div className="mt-4">
                      <div className="text-xs font-medium text-muted uppercase">Primary Focus</div>
                      <div className="text-lg font-medium text-ink">{museum.primary_art}</div>
                    </div>
                  )}
                  
                  {museum.must_see_candidate && (
                    <div className="mt-4 rounded-lg border-2 border-brand/30 bg-tint p-3">
                      <div className="flex items-center gap-2 text-brand font-semibold">
                        <span className="text-lg">★</span>
                        <span>Must-See Candidate</span>
                      </div>
                      <p className="mt-1 text-sm text-brand">
                        Outstanding historical context score qualifies this museum for Must-See status.
                      </p>
                    </div>
                  )}
                  
                  {museum.score_notes && (
                    <div className="mt-4 wrap-anywhere text-sm text-muted bg-page p-3 rounded border border-line">
                      <h4 className="mb-1 font-medium text-ink">What AI said about its own scores</h4>
                      {museum.score_notes}
                    </div>
                  )}
                </div>
              </div>
            </Section>
          )}

          {museum.scores_by_users && <ScoresByUsers scores={museum.scores_by_users} />}

          {museum.art && (
            <Section title="Artists in the Collection">
              <MuseumArtists art={museum.art} />
            </Section>
          )}

          {museum.alike && museum.alike.length > 0 && (
            <Section title="More Like This">
              <ul className="grid gap-3 sm:grid-cols-2">
                {museum.alike.map(({ id, name, city, place }) => (
                  <li key={id}>
                    <Link to={`/museums/${id}`} className="font-medium text-brand hover:underline">{name}</Link>
                    <span className="block text-sm text-muted">{city}, {place}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted">A computer compared our descriptions. Most of them were written by AI.</p>
            </Section>
          )}

          {hasPlannerData && (
            <Section title="Planner Assessment">
              <div className="grid gap-6 md:grid-cols-2">
                {/* Left Column: Priority & Tier */}
                <div className="space-y-4">
                  {museum.planner_priority_score !== undefined && museum.planner_priority_score !== null && (
                    <div className="rounded-lg border-2 border-line bg-soft p-4">
                      <div className="text-xs font-semibold uppercase tracking-wider text-ink">Planner Priority</div>
                      <div className="mt-1 text-3xl font-bold text-ink">{museum.planner_priority_score}</div>
                    </div>
                  )}
                  
                  {museum.planner_outcome_tier && (
                    <Field label="Outcome Tier" value={
                      <span className="inline-flex rounded-full bg-tint px-3 py-1 text-sm font-semibold text-brand">
                        {museum.planner_outcome_tier}
                      </span>
                    } />
                  )}
                  
                  {museum.planner_consider_label && (
                    <Field label="Category" value={museum.planner_consider_label} />
                  )}
                  
                  {museum.planner_reputation_level && (
                    <Field label="Planner Reputation" value={museum.planner_reputation_level} />
                  )}
                  
                  {museum.planner_collection_level && (
                    <Field label="Planner Collection Level" value={museum.planner_collection_level} />
                  )}
                </div>

                {/* Right Column: Collection Strengths & Scores */}
                <div className="space-y-4">
                  {(museum.planner_impressionist_strength || museum.planner_modern_contemporary_strength || museum.planner_traditional_strength) && (
                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-ink">Planner Collection Strengths</h3>
                      {museum.planner_impressionist_strength && (
                        <RatingBar label="Impressionist" value={museum.planner_impressionist_strength} />
                      )}
                      {museum.planner_modern_contemporary_strength && (
                        <RatingBar label="Modern/Contemporary" value={museum.planner_modern_contemporary_strength} />
                      )}
                      {museum.planner_traditional_strength && (
                        <RatingBar label="Traditional" value={museum.planner_traditional_strength} />
                      )}
                      {museum.planner_historical_context && (
                        <RatingBar label="Historical Context" value={museum.planner_historical_context} />
                      )}
                    </div>
                  )}
                  
                  {(museum.planner_exhibition_advantage || museum.planner_collection_pas || museum.planner_effective_pas) && (
                    <div className="grid grid-cols-3 gap-2">
                      {museum.planner_exhibition_advantage !== undefined && museum.planner_exhibition_advantage !== null && (
                        <div className="rounded bg-page p-2 text-center">
                          <div className="text-xs text-muted">ECA</div>
                          <div className="text-lg font-semibold text-ink">{museum.planner_exhibition_advantage}</div>
                        </div>
                      )}
                      {museum.planner_collection_pas !== undefined && museum.planner_collection_pas !== null && (
                        <div className="rounded bg-page p-2 text-center">
                          <div className="text-xs text-muted">Coll PAS</div>
                          <div className="text-lg font-semibold text-ink">{museum.planner_collection_pas}</div>
                        </div>
                      )}
                      {museum.planner_effective_pas !== undefined && museum.planner_effective_pas !== null && (
                        <div className="rounded bg-page p-2 text-center">
                          <div className="text-xs text-muted">Eff PAS</div>
                          <div className="text-lg font-semibold text-ink">{museum.planner_effective_pas}</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              
              {museum.planner_notes && (
                <div className="mt-4 rounded-md border border-line bg-soft p-4">
                  <h3 className="mb-2 text-sm font-semibold text-ink">Planner Notes</h3>
                  <p className="whitespace-pre-wrap text-sm text-ink leading-relaxed">{museum.planner_notes}</p>
                </div>
              )}
              
              {museum.planner_data_updated_at && (
                <div className="mt-3 text-xs text-muted">
                  Planner data last updated: {new Date(museum.planner_data_updated_at).toLocaleDateString()}
                </div>
              )}
            </Section>
          )}

          <Section title="Details & Amenities">
            <div className="grid gap-4 sm:grid-cols-2">
               <Field label="Audience Focus" value={museum.audience_focus} />
               <Field label="Topics" value={museum.topics?.join(', ')} />
               <Field label="Best Season to Visit" value={museum.best_season} />
               <Field label="Time Needed" value={museum.time_needed} />
               {museum.estimated_visit_minutes && (
                 <Field label="Est. Minutes" value={`${museum.estimated_visit_minutes} min`} />
               )}
            </div>
            
            {(museum.parking_notes || museum.public_transit_notes) && (
              <div className="mt-4 border-t border-line pt-4">
                 <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Parking" value={museum.parking_notes} />
                    <Field label="Public Transit" value={museum.public_transit_notes} />
                 </div>
              </div>
            )}
          </Section>

        </div>

        {/* Right Column: 1/3 width - Sidebar */}
        <div className="space-y-6">
          <Section title="Action & Info">
            <div className="flex flex-col gap-2">
               <ExternalStepLink label="Official Website" url={museum.website} primary />
               <ExternalStepLink label="Tickets / Booking" url={museum.tickets_url} />
               <ExternalStepLink label="Google Maps" url={museum.place_id ? `https://www.google.com/maps/place/?q=place_id:${museum.place_id}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${museum.museum_name}, ${museum.city}, ${museum.state_province}`)}`} />
            </div>

            <div className="mt-6 space-y-4 border-t border-line pt-4">
              <Field label="Hours" value={museum.open_hours_url ? "View Opening Hours" : null} href={museum.open_hours_url} />
              <Field label="Accessibility" value={museum.accessibility_url ? "View Accessibility Info" : null} href={museum.accessibility_url} />
              <Field 
                label="Reservations" 
                value={museum.reservation_required === true ? 'Required' : museum.reservation_required === false ? 'Not Required' : null} 
              />
            </div>
          </Section>

          <Section title="Reciprocal Membership">
            <MuseumPrograms membership={museum.membership} />
          </Section>

          <Section title="Location">
             <Field label="Address" value={
               <div className="whitespace-pre-line">
                 {[museum.street_address, museum.address_line2, `${museum.city}, ${museum.state_province} ${museum.postal_code || ''}`].filter(Boolean).join('\n')}
               </div>
             } />
             <Field label="Neighborhood" value={museum.neighborhood} />
             <Field label="Region" value={museum.city_region} />
             {museum.nearby_museum_count !== null && museum.nearby_museum_count !== undefined && (
               <div className="mt-2 rounded bg-page p-2 text-center text-xs text-muted">
                 {museum.nearby_museum_count} other museums nearby
               </div>
             )}
          </Section>

          <Section title="Metadata">
             <Field label="Museum ID" value={museum.museum_id} />
             <Field label="Confidence Score" value={
               museum.confidence ? (
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <div key={s} className={`h-1.5 w-1.5 rounded-full ${s <= (museum.confidence || 0) ? 'bg-muted' : 'bg-line'}`} />
                    ))}
                    <span className="ml-1 text-xs text-muted">({museum.confidence}/5)</span>
                  </div>
               ) : null
             } />
             <Field label="Data Sources" value={
               museum.data_sources?.map((s, i) => (
                 <div key={i} className="wrap-anywhere text-xs">{s}</div>
               ))
             } />
             {museum.updated_at && <Field label="Last Updated" value={museum.updated_at} />}
          </Section>

          <div className="text-center">
            <Link className="text-sm font-medium text-muted hover:text-ink hover:underline" to="/">
              &larr; Return to Master List
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
