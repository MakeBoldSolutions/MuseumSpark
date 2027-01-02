/**
 * The scores that a visitor can choose on the page with all museums, and what a museum page says about rubrics by users. The pages read
 * which rubrics exist from here, so a new rubric needs no change to the code.
 */
import { levelOf, rulesBy, scoreOf, strengthOf } from '../src/lib/scoreSources.ts'

const levels = ['reputation_level', 'collection_level']
const strengths = ['impressionist_strength', 'modern_contemporary_strength', 'hat_strength']

export const isArt = (museum) => museum.primary_domain === 'Art' || Boolean(museum.is_scoreable)

/** The number of the step that counts, 0 for the lowest, or null when nobody gave one. A level has a number too: its place. */
function stepOf(museum, { id, made_by, steps }) {
  if (made_by) return museum.extra_scores?.[id]?.score ?? null
  if (!levels.includes(id)) return (strengths.includes(id) ? strengthOf : scoreOf)(museum, id)?.value ?? null
  const found = steps.findIndex(({ value }) => value === levelOf(museum, id)?.value)
  return found < 0 ? null : steps.length - 1 - found
}

/** data/index/scores.json. A museum without a score is left out, which is not the same as a 0. */
export function buildScores(museums, rubrics) {
  const scores = {}
  const known = rubrics.filter(({ users_score_it, made_by }) => users_score_it || made_by).map((rubric) => {
    let count = 0
    for (const museum of museums) {
      const step = stepOf(museum, rubric)
      if (step == null) continue
      count += 1;
      (scores[museum.museum_id] ??= {})[rubric.id] = step
    }
    const { id, name, made_by, steps } = rubric
    return { id, name, ...(made_by && { made_by }), steps: steps.map((step) => step.name ?? step.value).reverse(), known: count }
  })
  return { scores: known.filter(({ known }) => known), museums: scores }
}

/** Whether nobody gave the score that counts with the rules of today. */
const isOlder = (given, version) => given.length > 0 && given.every(({ rules }) => rules !== version)

/** What the page of a museum adds about scores by users: every rubric by a user, and which of the other scores have older rules. */
export function scoresByUsers(museum, rubrics) {
  const extra = !isArt(museum) ? [] : rubrics.filter(({ made_by }) => made_by).map(({ id, name, made_by, version, steps }) => {
    const { score, given = [] } = museum.extra_scores?.[id] ?? {}
    if (score == null) return { id, name, made_by, ...(given.length && { disagree: true }) }
    return { id, name, made_by, score, step: steps.find(({ value }) => value === score).name, ...(isOlder(given.filter((one) => one.score === score), version) && { older: true }) }
  })
  const older = rubrics.filter(({ id, version, made_by }) => {
    const score = museum.user_scores?.[id]
    return !made_by && score != null && isOlder(museum.user_scores_given.filter(({ scores }) => scores[id] === score), version)
  }).map(({ id }) => id)
  return { ...(extra.length && { scores_by_users: extra }), ...(older.length && { older_rules: older }) }
}

/** A slider for each rubric by a user. Like the others it shows once enough museums have a score. */
export const signalsByUsers = (rubrics) => rubrics.filter(({ made_by }) => made_by).map(({ id, name, made_by }) => ({
  id, group: 'users', label: name, hint: rulesBy(made_by), score: (museum) => museum.extra_scores?.[id]?.score ?? null,
}))
