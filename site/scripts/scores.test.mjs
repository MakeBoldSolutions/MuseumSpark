import { expect, test } from 'vitest'
import { buildRanking, fewestMuseums } from './ranking-signals.mjs'
import { buildScores, scoresByUsers, signalsByUsers } from './scores.mjs'

const numbers = [5, 4, 3, 2, 1, 0].map((value) => ({ value, name: `Step ${value}`, text: 'x' }))
const eca = { id: 'eca_score', name: 'Exhibitions', version: '2026-12-31', users_score_it: true, steps: numbers }
const fame = { id: 'reputation_level', name: 'Reputation', version: '2026-12-31', users_score_it: true, steps: ['International', 'National', 'Regional', 'Supra-Local', 'Local'].map((value) => ({ value, text: 'x' })) }
const unused = { id: 'collection_based_strength', name: 'Whole', version: '2026-12-31', users_score_it: false, steps: numbers }
const gardens = { id: 'extra_gardens', name: 'Gardens', version: '2027-01-02.2', made_by: 'user-1', steps: numbers }
const rubrics = [eca, fame, unused, gardens]
const art = { artists: {}, holdings: [] }
const given = (score, rules = gardens.version) => ({ by: 'user-1', on: '2027-01-02', reason: 'r', source: 's', rules, score })
const withGardens = (count) => Array.from({ length: count }, (_, i) => ({ museum_id: `m${i}`, primary_domain: 'Art', extra_scores: { extra_gardens: { score: i % 6, given: [given(i % 6)] } } }))

test('a score has the number of its step, and not scored is not a 0', () => {
  const { scores, museums } = buildScores([
    { museum_id: 'a', eca_score: 2, planner_exhibition_advantage: 0, reputation_level: 'Local', collection_based_strength: 5 },
    { museum_id: 'b', extra_scores: { extra_gardens: { score: 0, given: [given(0)] } } },
    { museum_id: 'c', extra_scores: { extra_gardens: { given: [given(1), given(2)] } } },
  ], rubrics)
  expect(museums).toEqual({ a: { eca_score: 0, reputation_level: 0 }, b: { extra_gardens: 0 } })
  expect(scores.map(({ id, known, made_by }) => [id, known, made_by])).toEqual([['eca_score', 1, undefined], ['reputation_level', 1, undefined], ['extra_gardens', 1, 'user-1']])
  expect(scores[1].steps[0]).toBe('Local')
})

test('known paintings raise a score by AI here too', () => {
  const impressionist = { ...eca, id: 'impressionist_strength' }
  expect(buildScores([{ museum_id: 'a', impressionist_strength: 1, art_from_paintings: { impressionist_strength: 4 } }], [impressionist]).museums.a.impressionist_strength).toBe(4)
})

test('a rubric by a user gets a slider at the limit, without a change to the code', () => {
  const build = (count) => buildRanking(withGardens(count), art, new Map(), signalsByUsers(rubrics))
  expect(build(fewestMuseums - 1).signals).toEqual(buildRanking(withGardens(fewestMuseums - 1), art).signals)
  const { signals, museums } = build(fewestMuseums)
  expect(signals.find(({ id }) => id === 'extra_gardens')).toMatchObject({ group: 'users', label: 'Gardens', hint: 'Rules by user-1', known: fewestMuseums, facts: 0 })
  expect([museums.m0.extra_gardens, museums.m5.extra_gardens]).toEqual([[0], [5]])
})

test('the page of an art museum gets every rubric by a user, with what is not scored', () => {
  const of = (extra, more) => scoresByUsers({ primary_domain: 'Art', ...(extra && { extra_scores: { extra_gardens: extra } }), ...more }, rubrics)
  expect(of()).toEqual({ scores_by_users: [{ id: 'extra_gardens', name: 'Gardens', made_by: 'user-1' }] })
  expect(of({ score: 0, given: [given(0)] }).scores_by_users[0]).toEqual({ id: 'extra_gardens', name: 'Gardens', made_by: 'user-1', score: 0, step: 'Step 0' })
  expect(of({ given: [given(0), given(1)] }).scores_by_users[0].disagree).toBe(true)
  expect(scoresByUsers({ primary_domain: 'History' }, rubrics)).toEqual({})
  expect(scoresByUsers({ primary_domain: 'Art' }, [eca])).toEqual({})
})

test('a score is older when nobody gave it with the rules of today', () => {
  const older = (...all) => scoresByUsers({ is_scoreable: true, extra_scores: { extra_gardens: { score: 3, given: all } } }, rubrics).scores_by_users[0].older
  expect([older(given(3, '2027-01-02')), older(given(3)), older(given(3, '2027-01-02'), given(3)), older(given(3, '2027-01-02'), given(4))]).toEqual([true, undefined, undefined, true])
  const first = (rules) => scoresByUsers({ user_scores: { eca_score: 3 }, user_scores_given: [{ by: 'user-1', rules, scores: { eca_score: 3 } }] }, rubrics).older_rules
  expect([first('2026-01-01'), first('2026-12-31')]).toEqual([['eca_score'], undefined])
})
