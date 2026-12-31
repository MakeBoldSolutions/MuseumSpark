import { useRef, useState } from 'react'
import { formatDistance, type Point } from '../lib/search'
import { lengthOf, MOST_IN_ORDER, shortestOrder, WORTH_MILES } from './order'
import type { Stop } from './trips'

type Town = { name: string; point: Point | null }

/** Suggests a shorter order for the museums of one day. Nothing changes until the visitor accepts it. */
export default function DayOrder({ title, stops, points, from, to, onUse }: {
  title: string
  stops: Stop[]
  /** Where each museum is, when it is known. */
  points: Map<string, Point>
  /** Where the day starts and ends, when these are known. */
  from: Town | null
  to: Town | null
  onUse: (ids: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const known = stops.filter(({ museum_id }) => points.has(museum_id))
  const unknown = stops.filter(({ museum_id }) => !points.has(museum_id))
  const [start, end] = [from?.point ?? null, to?.point ?? null]
  // With two places in all there is only one way.
  if (known.length < 2 || known.length + Number(Boolean(start)) + Number(Boolean(end)) < 3) return null
  if (known.length > MOST_IN_ORDER) return <p className="mt-3 text-sm text-muted print:hidden">We can suggest an order for a day with {MOST_IN_ORDER} museums at most.</p>

  const suggest = () => {
    const at = known.map(({ museum_id }) => points.get(museum_id)!)
    const miles = (route: Point[]) => lengthOf([...(start ? [start] : []), ...route, ...(end ? [end] : [])])
    const order = shortestOrder(at, start, end)
    return { order: [...order.map((index) => known[index]), ...unknown], now: miles(at), then: miles(order.map((index) => at[index])) }
  }
  const found = open ? suggest() : null
  const better = found && found.now - found.then >= WORTH_MILES
  const close = () => { setOpen(false); button.current?.focus() }
  const ends = [start && `from ${from!.name}`, end && `to ${to!.name}`].filter(Boolean).join(' ')

  return (
    <div className="mt-3 text-sm print:hidden">
      <button ref={button} type="button" aria-expanded={open} aria-label={`Suggest an order: ${title}`} onClick={() => setOpen(!open)} className="font-medium text-brand hover:underline">Suggest an order</button>
      <div role="status">
        {found && (better ? (
          <div className="mt-2 space-y-3 rounded-lg border border-line bg-panel p-4 text-ink">
            <p><strong className="font-medium">{formatDistance(found.then, 'mi')} instead of {formatDistance(found.now, 'mi')}</strong>{ends && `, ${ends}`}, in straight lines. We did not look at roads or opening hours.</p>
            <ol className="list-decimal pl-6">{found.order.map(({ museum_id, museum_name }) => <li key={museum_id}>{museum_name}</li>)}</ol>
          </div>
        ) : <p className="mt-2 text-ink">Your order is fine. We found none that is clearly shorter, in straight lines{ends && ` ${ends}`}.</p>)}
        {found && unknown.length > 0 && <p className="mt-2 text-muted">{better ? 'Last, because we' : 'We'} do not know where {unknown.length === 1 ? 'it is' : 'they are'}: {unknown.map(({ museum_name }) => museum_name).join(', ')}.</p>}
      </div>
      {better && (
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => { onUse(found.order.map(({ museum_id }) => museum_id)); close() }} className="rounded-md bg-brand px-4 py-2 font-medium text-white hover:bg-brand-deep">Use this order</button>
          <button type="button" onClick={close} className="rounded-md border border-line bg-panel px-4 py-2 font-medium text-ink hover:bg-soft">Keep mine</button>
        </div>
      )}
    </div>
  )
}
