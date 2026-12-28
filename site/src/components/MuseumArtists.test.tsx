import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { MuseumArt } from '../lib/types'
import MuseumArtists from './MuseumArtists'

const art: MuseumArt = {
  source: 'Wikidata', retrieved_on: '2026-12-28', artist_count: 3, shared: false,
  artists: [
    { id: 'Q296', name: 'Claude Monet', paintings: 5, notable: [{ id: 'Q1', title: 'Water <b>Lilies</b>' }] },
    { id: 'Q5582', name: 'Vincent van Gogh', paintings: 1, notable: [] },
  ],
}
const html = (changes: Partial<MuseumArt> = {}) => renderToStaticMarkup(<MuseumArtists art={{ ...art, ...changes }} />)

test('shows each artist with the number of paintings and a link to the source of a work', () => {
  expect(html()).toContain('5 paintings')
  expect(html()).toContain('1 painting<')
  expect(html()).toContain('href="https://www.wikidata.org/wiki/Q1"')
  expect(html()).toContain('Water &lt;b&gt;Lilies&lt;/b&gt;')
})

test('says how many artists are left out, where the facts come from and that a work may not be on display', () => {
  expect(html()).toContain('And 1 more artist.')
  expect(html({ artist_count: 2 })).not.toContain('more artist')
  expect(html()).toContain('Wikidata</a> on 2026-12-28')
  expect(html()).toContain('may not be on display')
})

test('says when a collection is shared by several museums', () => {
  expect(html()).not.toContain('more than one museum')
  expect(html({ shared: true })).toContain('more than one museum')
})
