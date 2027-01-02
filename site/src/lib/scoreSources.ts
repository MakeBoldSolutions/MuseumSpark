/**
 * Which score counts when several sources gave one: the owner of this site first, then users, then AI. Suggestions of our small
 * model that the owner accepted come last, as AI. A score that the owner put in place of a suggestion is the owner's. The ranking, the
 * museum page and scripts/phases/phase3_priority.py use the same order. The script site/scripts/ranking-signals.mjs reads this file too.
 */
import type { Museum } from './types'

export type NumberName = 'impressionist_strength' | 'modern_contemporary_strength' | 'hat_strength' | 'historical_context_score' | 'eca_score'
export type LevelName = 'reputation_level' | 'collection_level'
export type Source = 'owner' | 'user' | 'ai' | 'paintings'
export type Score<T> = { value: T; by: Source }

const ownerField = {
  impressionist_strength: 'planner_impressionist_strength',
  modern_contemporary_strength: 'planner_modern_contemporary_strength',
  hat_strength: 'planner_traditional_strength',
  historical_context_score: 'planner_historical_context',
  eca_score: 'planner_exhibition_advantage',
  reputation_level: 'planner_reputation_level',
  collection_level: 'planner_collection_level',
} as const

const levels = {
  reputation_level: ['International', 'National', 'Regional', 'Supra-Local', 'Local'],
  collection_level: ['Flagship', 'Strong', 'Moderate', 'Small'],
}
// Older records have a number, which has no Supra-Local
const olderLevels = {
  reputation_level: ['reputation', ['International', 'National', 'Regional', 'Local']],
  collection_level: ['collection_tier', levels.collection_level],
} as const

/** The number that counts, and who gave it. */
export function scoreOf(museum: Partial<Museum>, name: NumberName): Score<number> | null {
  const given: [number | null | undefined, Source][] = [
    [museum[ownerField[name]], 'owner'], [museum.suggested_scores?.by_owner?.[name], 'owner'], [museum.user_scores?.[name], 'user'], [museum[name], 'ai'],
    [museum.suggested_scores?.by_ai?.[name], 'ai'],
  ]
  for (const [value, by] of given) if (value != null) return { value, by }
  return null
}

/** The same for a level. A word that is not a level does not count. */
export function levelOf(museum: Partial<Museum>, name: LevelName): Score<string> | null {
  const [older, words] = olderLevels[name]
  const number = museum[older]
  const given: [string | null | undefined, Source][] = [
    [museum[ownerField[name]], 'owner'], [museum.suggested_scores?.by_owner?.[name], 'owner'], [museum.user_scores?.[name], 'user'], [museum[name], 'ai'],
    [number == null ? null : words[number], 'ai'], [museum.suggested_scores?.by_ai?.[name], 'ai'],
  ]
  for (const [value, by] of given) if (value && levels[name].includes(value)) return { value, by }
  return null
}

/** An art strength. Known paintings can raise one by AI, but not one that a person gave. */
export function strengthOf(museum: Partial<Museum>, name: 'impressionist_strength' | 'modern_contemporary_strength' | 'hat_strength'): Score<number> | null {
  const score = scoreOf(museum, name)
  const proven = museum.art_from_paintings?.[name]
  if (proven == null || score?.by === 'owner' || score?.by === 'user' || (score && score.value >= proven)) return score
  return { value: proven, by: 'paintings' }
}

/** Who wrote the rules of a rubric that is not one of the first eight. */
export const rulesBy = (maker: string) => `Rules by ${maker === 'owner' ? 'the owner of this site' : maker}`

/** Where a page can link to for the rules of one score. */
export const rubricPath = (id: string) => `/roadmap/scoring#${id}`
