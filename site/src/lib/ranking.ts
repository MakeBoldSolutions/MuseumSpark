/**
 * A visitor's own ranking. Everything runs in the browser, so the list follows the sliders at once and nobody else sees the choices.
 *
 * Each museum gets the weighted average of its levels, from 0 to 100. What we do not know counts as a low level, not as 0:
 * a museum without data does not win, and does not lose everything either.
 */
import { inProgram } from './programs'
import { isStrong, milesBetween, type ArtistHoldings, type Point } from './search'
import type { MuseumListItem } from './types'

export type Signal = {
  id: string
  group: 'art' | 'taste' | 'place' | 'mood' | 'users'
  label: string
  hint: string
  /** The names of both ends, when neither is better. The slider then goes both ways. */
  ends?: [low: string, high: string]
  /** The fact is a percentage of the paintings, not a number of them. */
  share?: boolean
  /** A guess from the description, not a fact or a score. */
  mood?: boolean
  known: number
  facts: number
  typical: [low: number, high: number]
}
/** data/index/ranking.json, made by site/scripts/ranking-signals.mjs. */
export type RankingFile = { signals: Signal[]; museums: Record<string, Record<string, [level: number, fact?: number]>> }

export const MOST = 3
export const STRENGTHS = ['Does not matter', 'A little', 'Important', 'Most important']
/** What the slider says in words. */
export function wordsFor(value: number, ends?: [string, string]): string {
  if (!value || !ends) return STRENGTHS[Math.abs(value)]
  return `${ends[value < 0 ? 0 : 1]}: ${STRENGTHS[Math.abs(value)].toLowerCase()}`
}

const FACTORS = [0, 1, 2, 4]
/** The two that depend on the visitor. */
export const PAINTERS = 'painters'
export const NEAR = 'near'
export const DISTANCES = [25, 50, 100, 250, 500]
const HALF_WAY = 100   // Miles at which being near counts for half

/** From -3 to 3. Below 0 is the first end of a two-ended slider. */
export type Weights = Record<string, number>
export type Rules = { weights: Weights; program: string; within: number | null; town: string; artists: string[] }

export const STYLES: { name: string; weights: Weights; program?: string }[] = [
  { name: 'Impressionist fan', weights: { impressionist: 3, fame: 1 } },
  { name: 'Modern and abstract', weights: { modern: 2, abstract: 3, exhibitions: 1 } },
  { name: 'Old masters', weights: { older: 3, abstract: -1, size: 1 } },
  { name: 'History lover', weights: { field: 3, history: 3 } },
  { name: 'Hidden gems', weights: { fame: -3, history: 2, city: -1 } },
  { name: 'Women artists', weights: { women: 3 } },
  { name: 'Family day out', weights: { family: 3, lively: 1 } },
  { name: 'Gardens and fresh air', weights: { outdoors: 3 } },
  { name: 'Best use of my card', weights: { size: 2, impressionist: 1, modern: 1, older: 1 }, program: 'any' },
]

/** For a visitor who has not said what they like: much good art, and not too far. The weight for near keeps a large museum an hour away behind a good one in town. */
export const BEST_ART: Weights = { size: 2, impressionist: 1, modern: 1, older: 1, [NEAR]: 2 }

export const hasWeights = (weights: Weights) => Object.values(weights).some(Boolean)
export const sameWeights = (a: Weights, b: Weights) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((id) => (a[id] ?? 0) === (b[id] ?? 0))

/** The rules in an address. A value that makes no sense is left out. */
export function readRules(params: URLSearchParams, signals: Signal[]): Rules {
  const weights: Weights = {}
  const read = (id: string, bothWays: boolean) => {
    const value = Number(params.get(`w.${id}`))
    if (Number.isInteger(value) && value && value <= MOST && value >= (bothWays ? -MOST : 0)) weights[id] = value
  }
  signals.forEach(({ id, ends }) => read(id, Boolean(ends)))
  read(PAINTERS, false)
  read(NEAR, false)
  const within = Number(params.get('within'))
  return {
    weights, program: params.get('program') ?? '', town: params.get('near') ?? '', within: DISTANCES.includes(within) ? within : null,
    artists: [...new Set((params.get('artists') ?? '').split(',').filter((id) => /^Q\d+$/.test(id)))].slice(0, 5),
  }
}

export function writeRules({ weights, program, within, town, artists }: Rules): URLSearchParams {
  const params = new URLSearchParams()
  for (const [id, value] of Object.entries(weights)) if (value) params.set(`w.${id}`, String(value))
  if (artists.length) params.set('artists', artists.join(','))
  if (town) params.set('near', town)
  if (within) params.set('within', String(within))
  if (program) params.set('program', program)
  return params
}

export type Reason = { id: string; text: string; /** How much of the score comes from this. */ points: number; /** It is what the visitor looks for, not only a fact. */ strong: boolean }
export type Ranked = {
  museum: MuseumListItem
  /** 0 to 100, or nothing in Our pick. */
  score: number | null
  place: number
  /** Places up (or down) from Our pick, or nothing when Our pick does not have the museum. */
  moved: number | null
  miles: number | null
  reasons: Reason[]
  missing: string[]
}

const WORDS = ['little', 'some', 'some', 'good', 'very strong', 'outstanding']
const paintings = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'painting' : 'paintings'}`

function describe({ label, ends, share, mood, id }: Signal, [level, fact]: [number, number?], towardsLow: boolean): string {
  if (share && ends && fact != null) return towardsLow ? `${ends[0]}: ${100 - fact}% of paintings` : `${ends[1]}: ${fact}% of paintings`
  if (fact != null) return `${id === 'size' ? 'Collection' : label}: ${paintings(fact)}`
  if (ends) {
    // A guess names an end only for the clearest fifth of the museums on each side.
    const words = level < (mood ? 1 : 2) ? ends[0] : level > (mood ? 4 : 3) ? ends[1] : `Between ${ends[0].toLowerCase()} and ${ends[1].toLowerCase()}`
    if (id === 'size' && !words.startsWith('Between')) return `${words} collection`
    return mood ? `By its description: ${words.toLowerCase()}` : words
  }
  return `${label}: ${WORDS[Math.round(level)]}`
}

/** Whether a level is high enough to be a reason to go. In a spectrum it must be past the middle, where describe() names the end. */
const standsOut = ({ ends, mood }: Signal, level: number) => (ends ? level > (mood ? 4 : 3) : level >= 3)

/** How good a museum is for one painter, 0 to 5. */
const painterLevel = (count: number, all: number) => (count ? (isStrong(count, all) ? Math.min(5, 3 + Math.log10(count)) : 2) : 0)

/** Equal scores share a place. */
function withPlaces<T>(items: T[], value: (item: T) => number): (T & { place: number })[] {
  let place = 0
  return items.map((item, index) => {
    if (!index || value(item) !== value(items[index - 1])) place = index + 1
    return { ...item, place }
  })
}

export type Visitor = { from?: Point | null; holdings?: ArtistHoldings[] }

export function rank(museums: MuseumListItem[], file: RankingFile, rules: Rules, { from = null, holdings = [] }: Visitor = {}): Ranked[] {
  const milesTo = ({ latitude: lat, longitude: lon }: MuseumListItem) => (from && lat != null && lon != null ? milesBetween(from, { lat, lon }) : null)
  const open = museums
    .filter((museum) => museum.status !== 'closed' && inProgram(museum, rules.program))
    .map((museum) => ({ museum, miles: milesTo(museum) }))
    .filter(({ miles }) => !from || !rules.within || (miles != null && miles <= rules.within))

  const byName = (a: { museum: MuseumListItem }, b: { museum: MuseumListItem }) => a.museum.museum_name.localeCompare(b.museum.museum_name)
  const ours = withPlaces(
    open.filter(({ museum }) => museum.priority_score != null).sort((a, b) => a.museum.priority_score! - b.museum.priority_score! || byName(a, b)),
    ({ museum }) => museum.priority_score!,
  )
  // Without a painter or a place, those two sliders have nothing to work with.
  const weightOf = (id: string) => ((id === PAINTERS && !holdings.length) || (id === NEAR && !from) ? 0 : rules.weights[id] ?? 0)
  const signals = file.signals.filter(({ id }) => weightOf(id))
  const [painterFactor, nearFactor] = [FACTORS[weightOf(PAINTERS)], FACTORS[weightOf(NEAR)]]
  const total = signals.reduce((sum, { id }) => sum + FACTORS[Math.abs(weightOf(id))], painterFactor + nearFactor)
  if (!total) return ours.map((entry) => ({ ...entry, score: null, moved: null, reasons: [], missing: [] }))

  const owned = holdings.map((list) => ({ list, counts: new Map(list.holdings.map((holding) => [holding.museum_id, holding.paintings])) }))
  const scored = open.flatMap(({ museum, miles }) => {
    const levels = file.museums[museum.museum_id] ?? {}
    const reasons: Reason[] = []
    const missing: string[] = []
    let sum = 0
    const add = (id: string, level: number, factor: number, text: string | null, strong: boolean) => {
      sum += level * factor
      if (text) reasons.push({ id, text, points: level * factor, strong })
    }
    for (const signal of signals) {
      const weight = weightOf(signal.id)
      const low = weight < 0
      const entry = levels[signal.id]
      const level = entry ? entry[0] : low ? signal.typical[1] : signal.typical[0]
      const wanted = low ? 5 - level : level
      add(signal.id, wanted, FACTORS[Math.abs(weight)], entry ? describe(signal, entry, low) : null, standsOut(signal, wanted))
      if (!entry) missing.push(signal.label.toLowerCase())
    }
    if (painterFactor) {
      const found = owned.map(({ list, counts }) => ({ list, count: counts.get(museum.museum_id) ?? 0 }))
      const level = found.reduce((all, { list, count }) => all + painterLevel(count, list.paintings), 0) / found.length
      add(PAINTERS, level, painterFactor, found.filter(({ count }) => count).map(({ list, count }) => `${count} by ${list.name}`).join(', ') || null, true)
      if (!level) missing.push(holdings.length > 1 ? 'your painters' : `paintings by ${holdings[0].name}`)
    }
    if (nearFactor) {
      if (miles == null) missing.push('distance')
      // The distance itself is shown beside the museum.
      add(NEAR, miles == null ? 0 : (5 * HALF_WAY) / (HALF_WAY + miles), nearFactor, null, false)
    }
    // A museum about which we know nothing that the visitor asked for is not ranked.
    if (!reasons.length && !(nearFactor && miles != null)) return []
    return [{ museum, miles, score: Math.round((sum / total) * 20), exact: sum / total, reasons: reasons.sort((a, b) => b.points - a.points), missing }]
  })
  scored.sort((a, b) => b.exact - a.exact || (a.museum.priority_score ?? 999) - (b.museum.priority_score ?? 999) || byName(a, b))

  const before = new Map(ours.map(({ museum, place }) => [museum.museum_id, place]))
  return withPlaces(scored, ({ exact }) => exact).map(({ museum, miles, score, reasons, missing, place }) => {
    const was = before.get(museum.museum_id)
    return { museum, miles, score, reasons, missing, place, moved: was == null ? null : was - place }
  })
}
