import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { alikeTo, currentMoods } from './moods.mjs'
import { buildRanking } from './ranking-signals.mjs'
import { buildScores, scoresByUsers, signalsByUsers } from './scores.mjs'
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
  'historical_context_score', 'must_see_candidate', 'is_scoreable', 'website', 'open_hours_url', 'street_address',
  'postal_code', 'latitude', 'longitude', 'phone', 'status',
]

// Never published: notes written for maintainers, and Google content that its terms do not allow us to keep or
// republish. The records no longer have the Google fields; they stay listed so they can never be published again.
const privateFields = [
  'google_reviews', 'google_reviews_count', 'google_rating', 'opening_hours_structured', 'open_now', 'business_status',
  'website_google', 'row_notes_internal',
]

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

// Which reciprocal programs a museum is in. The museum page gets the limits, lists only the names.
async function readMemberships() {
  const { programs, walker, others, museums, changes = [] } = JSON.parse(await readFile(path.join(srcDataDir, 'programs', 'memberships.json'), 'utf8'))
  const facts = Object.fromEntries(Object.entries(programs).map(([id, { name, url, list_date, read_on }]) => [id, { name, url, list_date, read_on }]))
  const ofMuseum = (id) => museums[id] && {
    programs: Object.entries(museums[id].programs).map(([program, limits]) => ({ id: program, ...facts[program], limits })),
    walker: Boolean(museums[id].walker),
  }
  return { programs, walker, others, museums, changes, ofMuseum }
}

// For the pages about the programs: the numbers, and one list of every place in any of them.
async function writePrograms() {
  const { programs, walker, others, museums, changes } = await readMemberships()
  const { states } = JSON.parse(await readFile(path.join(destDataDir, 'places', 'places.json'), 'utf8'))
  const placeName = (code) => ({ DC: 'District of Columbia', PR: 'Puerto Rico' })[code] ?? states[code]?.name ?? code
  const index = JSON.parse(await readFile(path.join(destDataDir, 'index', 'all-museums.json'), 'utf8'))
  const records = new Map(index.museums.map((museum) => [museum.museum_id, museum]))
  const places = [
    ...Object.entries(museums).map(([id, { programs, walker }]) => {
      const { museum_name: name, city, state_province: place } = records.get(id)
      return { id, name, city, place, programs, ...(walker && { walker }) }
    }),
    ...others.map(({ name, city, state, country, programs }) => ({ name, city, place: placeName(state ?? country), programs })),
  ].sort((a, b) => a.place.localeCompare(b.place) || a.name.localeCompare(b.name))
  const inAny = Object.values(museums).filter((museum) => Object.keys(museum.programs).length > 0).length
  if (!inAny) throw new Error('No museum is in a program, run build-memberships.py again')

  const directory = path.join(destDataDir, 'programs')
  await writeFile(path.join(directory, 'programs.json'), JSON.stringify({
    programs: Object.entries(programs).map(([id, facts]) => {
      const members = places.filter((entry) => entry.programs[id])
      return {
        id, ...facts,
        only: members.filter((entry) => Object.keys(entry.programs).length === 1).length,
        near_limit: members.filter((entry) => entry.programs[id].miles).length,
      }
    }),
    walker, museums: inAny, places: places.filter((entry) => Object.keys(entry.programs).length).length,
    changes: changes.map((change) => ({ ...change, place: placeName(change.place) })),
  }))
  await writeFile(path.join(directory, 'directory.json'), JSON.stringify(places))
  console.log(`[OK] Programs -> ${inAny} museums, ${others.length} other places`)
}

// What the site knows about its museums, for the page about what works and what comes next.
async function writeCoverage() {
  const museumsDir = path.join(destDataDir, 'museums')
  const { others } = await readMemberships()
  const empty = () => ({ museums: 0, website: 0, position: 0, membership: 0, description: 0, hours: 0, art_museums: 0, art_scored: 0 })
  const total = empty()
  const places = {}
  for (const name of await readdir(museumsDir)) {
    const museum = JSON.parse(await readFile(path.join(museumsDir, name), 'utf8'))
    const isArt = museum.primary_domain === 'Art'
    const has = {
      museums: true, website: museum.website, position: museum.latitude != null && museum.longitude != null,
      membership: museum.membership?.programs.length, description: museum.content_description || museum.content_summary,
      hours: museum.open_hours_url, art_museums: isArt, art_scored: isArt && museum.priority_score != null,
    }
    for (const counts of [total, (places[museum.state_province] ??= empty())]) {
      for (const key of Object.keys(counts)) counts[key] += has[key] ? 1 : 0
    }
  }
  await writeFile(path.join(destDataDir, 'index', 'coverage.json'), JSON.stringify({ total, places, without_page: others.length }))
  console.log(`[OK] Coverage -> ${total.description} of ${total.museums} museums have a description`)
}

const readMoods = async (museums) => currentMoods(JSON.parse(await readFile(path.join(destDataDir, 'moods', 'moods.json'), 'utf8')), museums)

// What a visitor can weigh on the ranking page. The rules are in ranking-signals.mjs.
async function writeRanking() {
  const museumsDir = path.join(destDataDir, 'museums')
  const museums = await Promise.all((await readdir(museumsDir)).map(async (name) => JSON.parse(await readFile(path.join(museumsDir, name), 'utf8'))))
  const ranking = buildRanking(museums, JSON.parse(await readFile(path.join(destDataDir, 'art', 'holdings.json'), 'utf8')), await readMoods(museums), signalsByUsers(await readRubrics()))
  await writeFile(path.join(destDataDir, 'index', 'ranking.json'), JSON.stringify(ranking))
  console.log(`[OK] Ranking -> ${Object.keys(ranking.museums).length} museums; ${ranking.signals.map(({ id, known, facts, typical }) => `${id} ${known} (${facts} facts, typical ${typical})`).join(', ')}`)
}

async function writeMuseumList() {
  const { museums: memberships } = await readMemberships()
  const enriched = path.join(destDataDir, 'index', 'all-museums-enriched.json')
  const source = existsSync(enriched) ? enriched : path.join(destDataDir, 'index', 'all-museums.json')
  const index = JSON.parse(await readFile(source, 'utf8'))
  const museums = index.museums.map((museum) =>
    ({
      ...Object.fromEntries(listFields.filter((field) => museum[field] != null).map((field) => [field, museum[field]])),
      programs: Object.keys(memberships[museum.museum_id]?.programs ?? {}),
    }),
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
  const memberships = await readMemberships()
  const stateFiles = (await readdir(statesDir)).filter((file) => file.endsWith('.json'))
  const states = await Promise.all(stateFiles.map(async (name) => JSON.parse(await readFile(path.join(statesDir, name), 'utf8')).museums ?? []))
  const records = new Map(states.flat().map((museum) => [museum.museum_id, museum]))
  const moods = await readMoods(states.flat())
  const rubrics = await readRubrics()
  for (const museums of states) {
    for (const museum of museums) {
      const id = museum.museum_id
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Museum ID cannot be used as a file name: ${id}`)
      if (written.has(id)) throw new Error(`Museum ID used twice: ${id}`)
      written.add(id)
      await writeFile(path.join(museumsDir, `${id}.json`), JSON.stringify({ ...museum, art: art.get(id), membership: memberships.ofMuseum(id), alike: alikeTo(id, moods, records), ...scoresByUsers(museum, rubrics) }))
    }
  }
  const unknown = [...art.keys()].filter((id) => !written.has(id))
  if (unknown.length) throw new Error(`Art facts for unknown museums, run build-art-holdings.py again: ${unknown.join(', ')}`)
  const strangers = Object.keys(memberships.museums).filter((id) => !written.has(id))
  if (strangers.length) throw new Error(`Memberships of unknown museums, run build-memberships.py again: ${strangers.join(', ')}`)
  const index = JSON.parse(await readFile(path.join(destDataDir, 'index', 'all-museums.json'), 'utf8'))
  const missing = index.museums.filter((museum) => !written.has(museum.museum_id)).length
  if (missing || written.size !== index.museums.length) {
    throw new Error(`${written.size} museum files, ${index.museums.length} museums in the index, ${missing} without a file`)
  }
  console.log(`[OK] Museum files -> ${written.size}, ${art.size} with art facts, ${moods.size} with a mood`)
}

// Every rubric in use: those of the owner in their order, and then those by users by name. The folder of the users can be missing.
async function readRubrics() {
  const read = async (directory) => {
    const files = existsSync(directory) ? (await readdir(directory)).filter((name) => name.endsWith('.json')) : []
    return Promise.all(files.map(async (name) => JSON.parse(await readFile(path.join(directory, name), 'utf8'))))
  }
  const directory = path.join(srcDataDir, 'rubrics')
  const rubrics = await read(directory)
  if (!rubrics.length) throw new Error('No rubrics in data/rubrics/')
  const byUsers = (await read(path.join(directory, 'users'))).filter(({ retired }) => !retired)
  return [...rubrics.sort((a, b) => a.order - b.order), ...byUsers.sort((a, b) => a.name.localeCompare(b.name))]
}

async function writeScores() {
  const museumsDir = path.join(destDataDir, 'museums')
  const museums = await Promise.all((await readdir(museumsDir)).map(async (name) => JSON.parse(await readFile(path.join(museumsDir, name), 'utf8'))))
  const scores = buildScores(museums, await readRubrics())
  await writeFile(path.join(destDataDir, 'index', 'scores.json'), JSON.stringify(scores))
  console.log(`[OK] Scores -> ${scores.scores.map(({ id, known }) => `${id} ${known}`).join(', ')}`)
}

// The rules for each score in one file, with the names of the museums that are examples.
async function writeRubrics() {
  const rubrics = await readRubrics()
  const { museums } = JSON.parse(await readFile(path.join(destDataDir, 'index', 'all-museums.json'), 'utf8'))
  const records = new Map(museums.map((museum) => [museum.museum_id, museum]))
  const withExample = ({ example, ...step }) => {
    const museum = records.get(example)
    if (example && !museum) throw new Error(`A rubric has an unknown museum as an example: ${example}`)
    return { ...step, ...(museum && { example: { id: example, name: museum.museum_name, city: museum.city } }) }
  }
  await writeFile(path.join(destDataDir, 'rubrics', 'all.json'), JSON.stringify(rubrics.map((rubric) => ({ ...rubric, steps: rubric.steps.map(withExample) }))))
  console.log(`[OK] Rubrics -> ${rubrics.length}`)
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
  // Not published: the programs' lists as they were read (the site needs only what follows from them), archives, API response caches, the pipeline's per-museum working folders (states/XX/m_*) and its backups.
  const isWorkingFile = (name) => name === 'cache' || name === 'archive' || name.startsWith('m_') || name.includes('.backup') || name.endsWith('rosters.json') || name.endsWith('rosters.csv')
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
  await writePrograms()
  await writeCoverage()
  await writeRanking()
  await writeScores()
  await writeRubrics()

  console.log(`[OK] Synced data -> ${path.relative(repoRoot, destDataDir)}`)
}

main().catch((err) => {
  console.error('[ERROR] sync-data failed')
  console.error(err)
  process.exitCode = 1
})
