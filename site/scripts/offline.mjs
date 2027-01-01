// Makes dist/sw.js, which lets trips open without a signal. Runs after the build.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const here = (name) => new URL(name, import.meta.url)
const sumOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16)

/** The lists that every trip needs. They are the same for everyone, so they do not show which museums are in a trip. */
const LISTS = ['data/index/museum-list.json', 'data/programs/directory.json', 'data/places/places.json']

/** The start of the SHA-256 of each list. The site asks for a list with it, so a page never gets the list of another version. */
export const listSums = () => Object.fromEntries(LISTS.map((name) => [name, sumOf(here(`../public/${name}`))]))

/** The page as it is saved. Fonts from elsewhere would keep it waiting. */
export const savedPage = (html, builtAt) => html
  .replace(/\s*<link[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>/g, '')
  .replace('<html', `<html data-saved="${builtAt}"`)

export function serviceWorker(html, files, builtAt) {
  // A function, because "$&" in the page would mean something in a text
  return readFileSync(here('service-worker.js'), 'utf8')
    .replace("'__FILES__'", () => JSON.stringify(files)).replace("'__PAGE__'", () => JSON.stringify(savedPage(html, builtAt)))
}

function main() {
  const dist = here('../dist/')
  if (process.env.VITE_OFFLINE === 'off') {
    writeFileSync(new URL('sw.js', dist), readFileSync(here('service-worker-off.js')))
    return console.log('[OK] Trips do not open without a signal: VITE_OFFLINE is off')
  }
  const html = readFileSync(new URL('index.html', dist), 'utf8')
  const assets = [...new Set(html.match(/\/assets\/[\w.-]+\.(?:js|css)/g))]
  const unknown = readdirSync(new URL('assets/', dist)).filter((name) => /\.(js|css)$/.test(name) && !assets.includes(`/assets/${name}`))
  if (!assets.length || unknown.length) throw new Error(`The page does not name all its scripts and styles, so they would not be saved: ${unknown.join(', ')}`)
  const files = Object.fromEntries(assets.map((name) => [name, sumOf(new URL(`.${name}`, dist))]))
  const script = assets.filter((name) => name.endsWith('.js')).map((name) => readFileSync(new URL(`.${name}`, dist), 'utf8')).join('')
  for (const name of LISTS) {
    const sum = sumOf(new URL(name, dist))
    if (!script.includes(sum)) throw new Error(`The site was built with another ${name}`)
    files[`/${name}?v=${sum}`] = sum
  }
  writeFileSync(new URL('sw.js', dist), serviceWorker(html, files, new Date().toISOString()))
  console.log(`[OK] Saved copy for trips -> ${Object.keys(files).length} files`)
}

if (process.argv.includes('--write')) main()
