import { expect, test } from 'vitest'
import { alikeTo, currentMoods, fingerprint } from './moods.mjs'

const museum = (museum_id, more) => ({ museum_id, museum_name: museum_id.toUpperCase(), city: 'Town', state_province: 'OH', content_description: `About ${museum_id}`, ...more })

test('makes the same fingerprint as build-moods.py', () => {
  // tests/test_build_moods.py has the same text and the same answer.
  expect(fingerprint({ content_summary: 'A café.', content_description: null, content_highlights: ['One', 'Two'] })).toBe('4be4e4ca58dc')
})

test('leaves out museums that are gone, changed or closed', () => {
  const museums = [museum('a'), museum('b'), museum('changed'), museum('shut', { status: 'closed' })]
  const mood = (id) => ({ text: fingerprint(museum(id)), family: 0.1, alike: ['gone', 'changed', 'shut', 'b'] })
  const file = { museums: { a: mood('a'), b: mood('b'), gone: mood('gone'), shut: mood('shut'), changed: { ...mood('changed'), text: 'old' } } }
  const moods = currentMoods(file, museums)
  const records = new Map(museums.map((record) => [record.museum_id, record]))
  expect([...moods.keys()]).toEqual(['a', 'b', 'shut'])
  expect(alikeTo('a', moods, records)).toEqual([{ id: 'b', name: 'B', city: 'Town', place: 'OH' }])
  expect(alikeTo('changed', moods, records)).toEqual([])
})
