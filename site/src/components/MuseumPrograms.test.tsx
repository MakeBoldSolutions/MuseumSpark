import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { expect, test } from 'vitest'
import { inProgram } from '../lib/programs'
import type { Membership } from '../lib/types'
import MuseumPrograms from './MuseumPrograms'

const html = (membership?: Membership) => renderToStaticMarkup(<MemoryRouter><MuseumPrograms membership={membership} /></MemoryRouter>)
const narm = { id: 'NARM', name: 'North American Reciprocal Museum Association', url: 'https://narmassociation.org/', list_date: 'Winter 2026-2027', read_on: '2026-12-29' }

test('shows each program with its limits and the date of its list', () => {
  const shown = html({ walker: true, programs: [{ ...narm, limits: { miles: 15, events: true, except: 'Film <b>tickets</b>' } }] })
  expect(shown).toContain('Not for members of a museum within 15 miles')
  expect(shown).toContain('may cost extra')
  expect(shown).toContain('Film &lt;b&gt;tickets&lt;/b&gt;')
  expect(shown).toContain('Winter 2026-2027, checked 2026-12-29')
  expect(shown).toContain('confirm before you go')
})

test('does not promise free entry when no list has the museum', () => {
  expect(html({ walker: true, programs: [] })).toContain('Call before you go')
  expect(html()).toContain('expect to pay admission')
})

test('filters by one program or by any', () => {
  expect([inProgram({ programs: ['ROAM'] }, 'any'), inProgram({ programs: ['ROAM'] }, 'NARM'), inProgram({ programs: [] }, 'any'), inProgram({}, '')]).toEqual([true, false, false, true])
})
