import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const script = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]

/** GitHub Pages answers an address of the app with 404.html, which sends the visitor to index.html, which restores it. */
function open(address) {
  let at = new URL(address, 'https://museum.example')
  const location = (url) => ({ protocol: url.protocol, host: url.host, pathname: url.pathname, search: url.search, hash: url.hash, replace: (to) => { at = new URL(to) } })
  new Function('window', script('public/404.html'))({ location: location(at) })
  new Function('window', script('index.html'))({ location: location(at), history: { replaceState: (_state, _title, to) => { at = new URL(to, at) } } })
  return at.pathname + at.search + at.hash
}

test.each([
  '/about', '/memberships#programs', '/browse?program=Mod%2FCo', '/search?artist=Q296&near=Pittsburgh%2C+PA&strong=1',
  '/rank?w.abstract=3&w.fame=-1&near=Houston%2C+TX#ranking',
  '/trips/shared#eyJ2IjoxfQ-_',
  '/art-institute/27992', '/art-institute?artist=Georges+Seurat&onview=1&page=2',
])('%s survives the redirect', (address) => expect(open(address)).toBe(address))
