/** Reads data/moods/moods.json, made by scripts/builders/build-moods.py. */
import { createHash } from 'node:crypto'

/** The same as fingerprint() in build-moods.py. */
export function fingerprint({ content_summary, content_description, content_highlights }) {
  const text = [content_summary || '', content_description || '', ...(content_highlights || [])].join('\n')
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12)
}

/** The moods that still fit: a museum that is gone, or whose text has changed since, is left out. */
export function currentMoods(file, museums) {
  const records = new Map(museums.map((museum) => [museum.museum_id, museum]))
  const fits = ([id, { text }]) => records.has(id) && fingerprint(records.get(id)) === text
  return new Map(Object.entries(file.museums).filter(fits))
}

const shown = 5

/** For the museum page: the most similar museums that are open. */
export function alikeTo(id, moods, records) {
  return (moods.get(id)?.alike ?? [])
    .filter((other) => moods.has(other) && records.get(other).status !== 'closed')
    .slice(0, shown)
    .map((other) => {
      const { museum_name: name, city, state_province: place } = records.get(other)
      return { id: other, name, city, place }
    })
}
