import { expect, test } from 'vitest'
import { levelOf, scoreOf, strengthOf } from './scoreSources'

test('the owner comes first, then users, then AI', () => {
  const ai = { hat_strength: 1 as const, reputation: 3 as const }
  const user = { ...ai, user_scores: { hat_strength: 0, reputation_level: 'Regional' } }
  const owner = { ...user, planner_traditional_strength: 4, planner_reputation_level: 'National' }
  expect([owner, user, ai, {}].map((museum) => scoreOf(museum, 'hat_strength')))
    .toEqual([{ value: 4, by: 'owner' }, { value: 0, by: 'user' }, { value: 1, by: 'ai' }, null])
  expect([owner, user, ai, {}].map((museum) => levelOf(museum, 'reputation_level')))
    .toEqual([{ value: 'National', by: 'owner' }, { value: 'Regional', by: 'user' }, { value: 'Local', by: 'ai' }, null])
})

test('a word that is not a level does not count', () => {
  expect(levelOf({ planner_collection_level: 'Huge', collection_tier: 2 }, 'collection_level')).toEqual({ value: 'Moderate', by: 'ai' })
})

test('known paintings raise a score by AI, never one by a person', () => {
  const art_from_paintings = { impressionist_strength: 3 }
  expect(strengthOf({ art_from_paintings, impressionist_strength: 1 }, 'impressionist_strength')).toEqual({ value: 3, by: 'paintings' })
  expect(strengthOf({ art_from_paintings, impressionist_strength: 4 }, 'impressionist_strength')).toEqual({ value: 4, by: 'ai' })
  expect(strengthOf({ art_from_paintings, user_scores: { impressionist_strength: 1 } }, 'impressionist_strength')).toEqual({ value: 1, by: 'user' })
  expect(strengthOf({ art_from_paintings, planner_impressionist_strength: 1 }, 'impressionist_strength')).toEqual({ value: 1, by: 'owner' })
})

test('an accepted suggestion comes last, and a score that the owner changed is the owner\'s', () => {
  const suggested_scores = { model: 'M', rules: '2026-12-31', on: '2027-01-02', by_ai: { hat_strength: 2, reputation_level: 'Local' }, by_owner: { eca_score: 5, collection_level: 'Small' } }
  expect(scoreOf({ suggested_scores }, 'hat_strength')).toEqual({ value: 2, by: 'ai' })
  expect(scoreOf({ suggested_scores, hat_strength: 0 }, 'hat_strength')).toEqual({ value: 0, by: 'ai' })
  expect(scoreOf({ suggested_scores, user_scores: { eca_score: 1 } }, 'eca_score')).toEqual({ value: 5, by: 'owner' })
  expect(scoreOf({ suggested_scores, planner_exhibition_advantage: 3 }, 'eca_score')).toEqual({ value: 3, by: 'owner' })
  expect(levelOf({ suggested_scores }, 'reputation_level')).toEqual({ value: 'Local', by: 'ai' })
  expect(levelOf({ suggested_scores, reputation: 1 }, 'reputation_level')).toEqual({ value: 'National', by: 'ai' })
  expect(levelOf({ suggested_scores, user_scores: { collection_level: 'Strong' } }, 'collection_level')).toEqual({ value: 'Small', by: 'owner' })
})
