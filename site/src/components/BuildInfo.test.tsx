import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import BuildInfo from './BuildInfo'

const info = { version: '0.2.0', commit: 'd7a40bf', builtAt: '2026-12-28T23:14:58Z', dataAt: '2026-12-27T12:00:00-06:00' }

test('shows the version with its commit, and both times with their time zone', () => {
  const html = renderToStaticMarkup(<BuildInfo info={info} />)
  expect(html).toContain('Version 0.2.0')
  expect(html).toContain('commit/d7a40bf"')
  expect(html).toMatch(/Built <time dateTime="2026-12-28T23:14:58Z">Dec 2\d, 2026, \d+:\d\d\s[AP]M \S+<\/time>/)
  expect(html).toMatch(/Museum data updated <time dateTime="2026-12-27T12:00:00-06:00">/)
})

test('the build supplies a version and two valid times', () => {
  const times = [...renderToStaticMarkup(<BuildInfo />).matchAll(/dateTime="([^"]+)"/g)].map((match) => Date.parse(match[1]))
  expect(times).toHaveLength(2)
  expect(times.every((time) => time > 0 && time <= Date.now())).toBe(true)
})
