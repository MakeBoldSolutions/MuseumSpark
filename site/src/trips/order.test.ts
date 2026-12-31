import { expect, test } from 'vitest'
import type { Point } from '../lib/search'
import { lengthOf, MOST_IN_ORDER, shortestOrder } from './order'
import { setOrder, type Trip } from './trips'

/** The same places in each run. */
function places(count: number, seed: number): Point[] {
  let value = seed
  const next = () => (value = (value * 16807) % 2147483647) / 2147483647
  return Array.from({ length: count }, () => ({ lat: 40 + next(), lon: -80 + next() }))
}
const every = (items: Point[]): Point[][] => (items.length ? items.flatMap((item, at) => every(items.filter((_, index) => index !== at)).map((rest) => [item, ...rest])) : [[]])

test('the suggested order is the shortest of all orders, with and without a start and an end', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const count = 1 + (seed % 6)
    const [from, to, ...points] = places(count + 2, seed)
    for (const [start, end] of [[from, to], [from, from], [from, null], [null, to], [null, null]]) {
      const miles = (route: Point[]) => lengthOf([start, ...route, end].filter((point) => point !== null))
      const order = shortestOrder(points, start, end)
      expect([...order].sort()).toEqual(points.map((_, index) => index))
      expect(miles(order.map((index) => points[index]))).toBeCloseTo(Math.min(...every(points).map(miles)), 6)
    }
  }
})

test('a full day is ordered quickly, also when places are the same', () => {
  const began = performance.now()
  expect(new Set(shortestOrder(places(MOST_IN_ORDER, 7))).size).toBe(MOST_IN_ORDER)
  expect(performance.now() - began).toBeLessThan(1000)
  const [here] = places(1, 3)
  expect([...shortestOrder([here, here, here], here, here)].sort()).toEqual([0, 1, 2])
  expect(shortestOrder([])).toEqual([])
})

test('a new order changes one day only, and keeps a museum that was added meanwhile', () => {
  const stop = (museum_id: string, day: number) => ({ museum_id, museum_name: museum_id, day, minutes: null })
  const trip: Trip = { id: 't', name: 'T', start: '', days: 2, town: '', nights: ['', ''], note: '', stops: [stop('a', 1), stop('b', 1), stop('new', 1), stop('c', 2), stop('d', 0)] }
  expect(setOrder(trip, 1, ['b', 'a', 'gone']).stops.map(({ museum_id }) => museum_id)).toEqual(['b', 'a', 'new', 'c', 'd'])
})
