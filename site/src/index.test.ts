import { expect, test } from 'vitest'
import page from '../index.html?raw'
import notFound from '../public/404.html?raw'

// Any script on the page can act as a signed-in member, so the site runs only its own.
test.each([['index.html', page], ['404.html', notFound]])('%s loads no script from another site', (_name, html) => {
  const sources = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)].map((match) => match[1])
  expect(sources.filter((source) => !/^\/(?!\/)/.test(source))).toEqual([])
})
