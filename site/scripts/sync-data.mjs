import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import url from 'node:url'

const __filename = url.fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(siteRoot, '..')

const srcDataDir = path.join(repoRoot, 'data')
const destDataDir = path.join(siteRoot, 'public', 'data')

// The browse and search pages, their filters and the CSV download use only these fields. The full index is over 14 MB.
const listFields = [
  'museum_id', 'state_province', 'city', 'museum_name', 'alternate_names', 'museum_type', 'primary_domain',
  'time_needed', 'reputation', 'collection_based_strength', 'eca_score', 'overall_quality_score',
  'priority_score', 'nearby_museum_count', 'impressionist_strength', 'modern_contemporary_strength',
  'historical_context_score', 'must_see_candidate', 'is_scoreable', 'website', 'street_address',
  'postal_code', 'latitude', 'longitude', 'phone', 'status',
]

// Kept in the repo's data/ but never published: reviewers' personal data and Google content we may not
// republish, plus notes written for maintainers.
const privateFields = ['google_reviews', 'google_reviews_count', 'google_rating', 'row_notes_internal']

// Artist lists that a language model wrote without a source. data/art/holdings.json has the real ones.
const inventedFields = ['signature_artists']

function removeInventedFields(value) {
  if (Array.isArray(value)) value.forEach(removeInventedFields)
  else if (value && typeof value === 'object') {
    for (const field of inventedFields) delete value[field]
    Object.values(value).forEach(removeInventedFields)
  }
}

async function removePrivateFields() {
  const statesDir = path.join(destDataDir, 'states')
  const files = [
    path.join(destDataDir, 'index', 'all-museums.json'),
    path.join(destDataDir, 'index', 'all-museums-enriched.json'),
    path.join(destDataDir, 'index', 'tour-planning-scores.json'),
    ...(await readdir(statesDir)).filter((name) => name.endsWith('.json')).map((name) => path.join(statesDir, name)),
  ].filter((file) => existsSync(file))
  for (const file of files) {
    const data = JSON.parse(await readFile(file, 'utf8'))
    for (const museum of data.museums ?? []) {
      for (const field of privateFields) delete museum[field]
    }
    removeInventedFields(data)
    await writeFile(file, JSON.stringify(data))
  }

  // Stop the build if a new or restructured data file would publish them anyway. The schema only names the fields.
  const markers = [...[...privateFields, ...inventedFields].map((field) => `"${field}"`), 'google.com/maps/contrib/', 'googleusercontent.com']
  for (const entry of await readdir(destDataDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.schema.json')) continue
    const file = path.join(entry.parentPath, entry.name)
    const text = await readFile(file, 'utf8')
    const found = markers.find((marker) => text.includes(marker))
    if (found) throw new Error(`${path.relative(destDataDir, file)} still contains ${found}`)
  }
  console.log(`[OK] Private fields removed from ${files.length} files`)
}

async function writeMuseumList() {
  const enriched = path.join(destDataDir, 'index', 'all-museums-enriched.json')
  const source = existsSync(enriched) ? enriched : path.join(destDataDir, 'index', 'all-museums.json')
  const index = JSON.parse(await readFile(source, 'utf8'))
  const museums = index.museums.map((museum) =>
    Object.fromEntries(listFields.filter((field) => museum[field] != null).map((field) => [field, museum[field]])),
  )
  if (museums.length === 0) throw new Error(`No museums in ${source}`)
  const target = path.join(destDataDir, 'index', 'museum-list.json')
  await writeFile(target, JSON.stringify({ generated_at: index.generated_at, total_museums: museums.length, museums }))
  console.log(`[OK] Museum list -> ${museums.length} museums, ${Math.round((await stat(target)).size / 1024)} KB`)
}

// Enough for the museum page. Some museums have paintings by hundreds of artists, and the files have to stay small.
const artistsOnPage = 24

async function readArt() {
  const { source, retrieved_on, artists, holdings } = JSON.parse(await readFile(path.join(destDataDir, 'art', 'holdings.json'), 'utf8'))
  const art = new Map()
  // Holdings are sorted by museum, most paintings first.
  for (const { museum_id, artist, paintings, notable, shared_with } of holdings) {
    if (!art.has(museum_id)) art.set(museum_id, { source, retrieved_on, artist_count: 0, shared: false, artists: [] })
    const museum = art.get(museum_id)
    museum.artist_count += 1
    museum.shared ||= Boolean(shared_with)
    if (museum.artists.length < artistsOnPage) museum.artists.push({ id: artist, name: artists[artist].name, paintings, notable })
  }
  return art
}

const plainWords = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[.'’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)

const artistNamesKept = 4

/** Other names with a word that the names before it do not have, such as "Il Guercino". Initials add nothing. */
function usefulNames(name, others) {
  const known = new Set(plainWords(name))
  return others.filter((other) => {
    const added = plainWords(other).filter((word) => word.length > 2 && !known.has(word))
    if (!added.length || /[^\p{Script=Latin}\p{M}\p{P}\p{Zs}\d]/u.test(other)) return false
    added.forEach((word) => known.add(word))
    return true
  }).slice(0, artistNamesKept)
}

// For the search page: a small list of all artists, and one file per artist with the museums that own their paintings.
async function writeArtistFiles() {
  const artDir = path.join(destDataDir, 'art')
  const { source, retrieved_on, artists, holdings } = JSON.parse(await readFile(path.join(artDir, 'holdings.json'), 'utf8'))
  const byArtist = Map.groupBy(holdings, (holding) => holding.artist)
  await mkdir(path.join(artDir, 'artists'))
  const list = []
  for (const [id, { name, other_names, paintings }] of Object.entries(artists)) {
    if (!/^Q\d+$/.test(id)) throw new Error(`Artist ID cannot be used as a file name: ${id}`)
    const owned = (byArtist.get(id) ?? []).map(({ museum_id, paintings, notable, shared_with }) =>
      ({ museum_id, paintings, notable: notable.slice(0, 3), ...(shared_with && { shared: true }) }))
    if (!owned.length) continue
    list.push([id, name, owned.length, ...usefulNames(name, other_names)])
    await writeFile(path.join(artDir, 'artists', `${id}.json`), JSON.stringify({ source, retrieved_on, id, name, paintings, holdings: owned }))
  }
  if (!list.length) throw new Error('No artists in data/art/holdings.json')
  await writeFile(path.join(artDir, 'artists.json'), JSON.stringify(list))
  console.log(`[OK] Artist files -> ${list.length}`)
}

// One small file per museum, so a museum page does not download its whole state.
async function writeMuseumFiles() {
  const statesDir = path.join(destDataDir, 'states')
  const museumsDir = path.join(destDataDir, 'museums')
  await mkdir(museumsDir)
  const written = new Set()
  const art = await readArt()
  for (const name of (await readdir(statesDir)).filter((file) => file.endsWith('.json'))) {
    const { museums = [] } = JSON.parse(await readFile(path.join(statesDir, name), 'utf8'))
    for (const museum of museums) {
      const id = museum.museum_id
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Museum ID cannot be used as a file name: ${id}`)
      if (written.has(id)) throw new Error(`Museum ID used twice: ${id}`)
      written.add(id)
      await writeFile(path.join(museumsDir, `${id}.json`), JSON.stringify(art.has(id) ? { ...museum, art: art.get(id) } : museum))
    }
  }
  const unknown = [...art.keys()].filter((id) => !written.has(id))
  if (unknown.length) throw new Error(`Art facts for unknown museums, run build-art-holdings.py again: ${unknown.join(', ')}`)
  const index = JSON.parse(await readFile(path.join(destDataDir, 'index', 'all-museums.json'), 'utf8'))
  const missing = index.museums.filter((museum) => !written.has(museum.museum_id)).length
  if (missing || written.size !== index.museums.length) {
    throw new Error(`${written.size} museum files, ${index.museums.length} museums in the index, ${missing} without a file`)
  }
  console.log(`[OK] Museum files -> ${written.size}, ${art.size} with art facts`)
}

async function main() {
  if (!existsSync(srcDataDir)) {
    throw new Error(`Expected data directory at: ${srcDataDir}`)
  }

  // Remove existing generated copy to avoid stale files.
  if (existsSync(destDataDir)) {
    await rm(destDataDir, { recursive: true, force: true })
  }

  // Copy the repo's data/ into site/public/data so Vite serves it.
  // Not published: archives, API response caches, the pipeline's per-museum working folders (states/XX/m_*) and its backups.
  const isWorkingFile = (name) => name === 'cache' || name === 'archive' || name.startsWith('m_') || name.includes('.backup')
  await cp(srcDataDir, destDataDir, { recursive: true, filter: (source) => !isWorkingFile(path.basename(source)) })

  // Quick sanity check for key artifacts.
  const mustExist = [
    path.join(destDataDir, 'index', 'all-museums.json'),
    path.join(destDataDir, 'index', 'progress.json'),
    path.join(destDataDir, 'places', 'places.json'),
  ]
  for (const p of mustExist) {
    await stat(p)
  }

  await removePrivateFields()
  await writeMuseumList()
  await writeMuseumFiles()
  await writeArtistFiles()

  console.log(`[OK] Synced data -> ${path.relative(repoRoot, destDataDir)}`)
}

main().catch((err) => {
  console.error('[ERROR] sync-data failed')
  console.error(err)
  process.exitCode = 1
})
