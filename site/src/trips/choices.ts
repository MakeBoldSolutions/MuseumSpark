import { BEST_ART, rank, type Reason } from '../lib/ranking'
import { milesBetween, plain, type Point } from '../lib/search'
import type { MuseumListItem } from '../lib/types'
import type { RankingData } from './useRanking'

/** "own" is the visitor's saved ranking. */
export type Order = 'own' | 'art' | 'nearest'
/** The museums that the visitor saved or wrote about, those with a reason to go, and all others. */
export type Group = 'yours' | 'best' | 'other'
export type Row = { museum: MuseumListItem; miles: number | null; group: Group; reasons: Reason[] }

/** The most reasons to show for a museum. */
const REASONS = 2
const byDistance = (a: Row, b: Row) => (a.miles ?? Infinity) - (b.miles ?? Infinity) || a.museum.museum_name.localeCompare(b.museum.museum_name)

const rowsOf = (museums: MuseumListItem[], point: Point | null) => museums.map((museum): Row => ({
  museum, group: 'other', reasons: [],
  miles: point && museum.latitude != null && museum.longitude != null ? milesBetween(point, { lat: museum.latitude, lon: museum.longitude }) : null,
}))

export function findByName(museums: MuseumListItem[], text: string, point: Point | null): Row[] {
  return rowsOf(museums, point).filter(({ museum }) => plain(`${museum.museum_name} ${museum.city}`).includes(plain(text))).sort(byDistance)
}

/**
 * The museums within `limit` miles, by group. A museum without a reason to go is not hidden: it comes last, by distance.
 * When there is none, `near` is false and the nearest five are given.
 */
export function museumsNear(museums: MuseumListItem[], point: Point, limit: number, { order, ranking, mine }: { order: Order; ranking: RankingData | null; /** IDs. */ mine: Set<string> }): { rows: Row[]; near: boolean } {
  const known = rowsOf(museums, point).filter(({ miles }) => miles != null).sort(byDistance)
  const close = known.filter(({ miles }) => miles! <= limit)
  if (!close.length) return { rows: known.slice(0, 5), near: false }

  const own = order === 'own' ? ranking?.own : null
  const ranked = order === 'nearest' || !ranking ? [] : rank(museums, ranking.file, {
    weights: own?.rules.weights ?? BEST_ART, artists: own?.rules.artists ?? [], town: '', program: '', within: limit,
  }, { from: point, holdings: own?.holdings })
  const places = new Map(ranked.map(({ museum, reasons }, index) => [museum.museum_id, { index, reasons: reasons.filter(({ strong }) => strong).slice(0, REASONS) }]))
  const groups: Record<Group, Row[]> = { yours: [], best: [], other: [] }
  for (const row of close) {
    const reasons = places.get(row.museum.museum_id)?.reasons ?? []
    const group = mine.has(row.museum.museum_id) ? 'yours' : reasons.length ? 'best' : 'other'
    groups[group].push({ ...row, reasons, group })
  }
  const place = ({ museum, reasons }: Row) => (reasons.length ? places.get(museum.museum_id)!.index : ranked.length)
  // Sorting keeps the order by distance among those without a reason.
  const inOrder = (rows: Row[]) => rows.sort((a, b) => place(a) - place(b))
  return { rows: [...inOrder(groups.yours), ...inOrder(groups.best), ...groups.other], near: true }
}
