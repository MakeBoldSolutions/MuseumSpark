import { milesBetween, type Point } from '../lib/search'

/** The most museums in a day for which every order is compared. */
export const MOST_IN_ORDER = 12
/** Towns are stored to about a mile, so a smaller gain may not be real. */
export const WORTH_MILES = 1

/** The length of a route in a straight line from each point to the next. */
export const lengthOf = (route: Point[]): number => route.slice(1).reduce((sum, point, index) => sum + milesBetween(route[index], point), 0)

/**
 * The shortest order for the points, as their indexes, between a start and an end when these are known. It compares all orders,
 * a set of visited points at a time.
 */
export function shortestOrder(points: Point[], from?: Point | null, to?: Point | null): number[] {
  const count = points.length
  if (count > MOST_IN_ORDER) throw new Error(`No more than ${MOST_IN_ORDER} points`)
  if (!count) return []
  const between = points.map((a) => points.map((b) => milesBetween(a, b)))
  const all = (1 << count) - 1
  // The shortest way through the points in `seen` that ends at `last`, and the point before it.
  const best = Array.from({ length: all + 1 }, () => new Array<number>(count).fill(Infinity))
  const before = Array.from({ length: all + 1 }, () => new Array<number>(count).fill(-1))
  points.forEach((point, index) => { best[1 << index][index] = from ? milesBetween(from, point) : 0 })
  for (let seen = 1; seen <= all; seen++) {
    for (let last = 0; last < count; last++) {
      if (best[seen][last] === Infinity) continue
      for (let next = 0; next < count; next++) {
        if (seen & (1 << next)) continue
        const miles = best[seen][last] + between[last][next]
        const then = seen | (1 << next)
        if (miles < best[then][next]) {
          best[then][next] = miles
          before[then][next] = last
        }
      }
    }
  }
  const total = (last: number) => best[all][last] + (to ? milesBetween(points[last], to) : 0)
  let last = points.reduce((winner, _, index) => (total(index) < total(winner) ? index : winner), 0)
  const order: number[] = []
  for (let seen = all; last >= 0;) {
    order.unshift(last)
    const previous = before[seen][last]
    seen ^= 1 << last
    last = previous
  }
  return order
}
