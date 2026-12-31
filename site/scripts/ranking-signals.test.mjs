import { expect, test } from 'vitest'
import { abstractionOf, buildRanking, fewestMuseums, levelOf, periodOf } from './ranking-signals.mjs'

test('more paintings always give a higher level, and none is not known', () => {
  expect([0, 1, 5, 25, 150, 900].map((count) => levelOf(count))).toEqual([null, 2, 3, 4, 5, 5])
  expect(levelOf(10)).toBeGreaterThan(levelOf(9))
})

test('a painter counts in one period', () => {
  expect([{ born: 1606 }, { born: 1840, movements: ['Q40415'] }, { born: 1840 }, { born: 1881, movements: ['Q166713'] }, {}].map(periodOf))
    .toEqual(['older', 'impressionist', null, 'modern', null])
})

test('abstract or realistic comes from the movement, and is not guessed', () => {
  expect([{ born: 1606 }, { born: 1912, movements: ['Q177725'] }, { born: 1881, movements: ['Q42934'] }, { born: 1882, movements: ['Q10857409'] }, { born: 1900 }].map(abstractionOf))
    .toEqual([0, 1, 0.5, 0, null])
})

const museums = Array.from({ length: fewestMuseums }, (_, i) => ({ museum_id: `m${i}`, impressionist_strength: 2, reputation: i % 4 }))
const art = {
  artists: { A: { born: 1840, movements: ['Q40415'] }, B: { born: 1912, movements: ['Q177725'], woman: true } },
  holdings: [
    { museum_id: 'm0', artist: 'A', paintings: 150 }, { museum_id: 'm1', artist: 'A', paintings: 1 },
    ...museums.map(({ museum_id }, i) => ({ museum_id, artist: 'B', paintings: i < 5 ? 2 : 5 + i })),
  ],
}

test('the higher of a score and the paintings counts, and rare data makes no slider', () => {
  const { signals, museums: levels } = buildRanking([...museums, { museum_id: 'unknown' }], art)
  expect(levels.m0.impressionist).toEqual([5, 150])
  expect(levels.m1.impressionist).toEqual([2, 1])
  expect(levels.m2.impressionist).toEqual([2])
  expect(levels.unknown).toBeUndefined()
  expect(levels.m0.fame).toEqual([5])
  expect(levels.m3.fame).toEqual([0.5])
  expect(signals.map(({ id }) => id)).not.toContain('history')
})

test('a mood places a museum among the others, and stays unknown without a description', () => {
  const moods = new Map(museums.map(({ museum_id }, i) => [museum_id, { family: i / 1000 }]))
  const { signals, museums: levels } = buildRanking([...museums, { museum_id: 'unknown' }], art, moods)
  expect([levels.m0.family, levels[`m${fewestMuseums - 1}`].family, levels.unknown]).toEqual([[0], [5], undefined])
  expect(signals.find(({ id }) => id === 'family')).toMatchObject({ mood: true, known: fewestMuseums, facts: 0 })
  expect(signals.map(({ id }) => id)).not.toContain('lively')
})

test('a score by a user comes after the owner’s and before one by AI', () => {
  const levels = buildRanking([
    ...museums,
    { museum_id: 'user', impressionist_strength: 2, reputation: 0, user_scores: { impressionist_strength: 4, reputation_level: 'Local' } },
    { museum_id: 'owner', planner_impressionist_strength: 1, impressionist_strength: 2, user_scores: { impressionist_strength: 4 } },
  ], art).museums
  expect([levels.user.impressionist, levels.user.fame, levels.owner.impressionist]).toEqual([[4], [0.5], [1]])
})
