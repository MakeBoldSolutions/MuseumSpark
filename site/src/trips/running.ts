import { useCallback, useSyncExternalStore } from 'react'
import { useTrips } from './context'
import { isDate, type Trip } from './trips'
import { useStored } from './useStored'

/** The day of a trip on a date, from 1, or 0 when the trip is not running then. */
export function dayOn({ start, days }: Trip, date: string): number {
  if (!start) return 0
  const day = Math.round((Date.parse(date) - Date.parse(start)) / 86_400_000) + 1
  return day >= 1 && day <= days ? day : 0
}

function follow(change: () => void) {
  const timer = setInterval(change, 30_000)
  // A phone stops timers while it sleeps
  document.addEventListener('visibilitychange', change)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', change)
  }
}
/** The date on this device, YYYY-MM-DD. */
export const useToday = () => useSyncExternalStore(follow, () => new Date().toLocaleDateString('sv'))

/** The stops that are done on one date, as "trip/museum". It is not a record of visits: the next day it is forgotten. */
type Done = { date: string; stops: string[] }
const NOTHING: Done = { date: '', stops: [] }
const DONE = {
  key: 'museumspark.today', nothing: NOTHING,
  read: (text: string | null): Done => {
    try {
      const value = JSON.parse(text ?? '{}')
      return isDate(value?.date) && Array.isArray(value.stops) ? { date: value.date, stops: value.stops.filter((stop: unknown) => typeof stop === 'string') } : NOTHING
    } catch {
      return NOTHING
    }
  },
  refusals: { blocked: 'Your browser does not let this site keep what is done.', unreadable: '' },
}

/** Forgets what is done in these trips. */
export function forgetToday(trips: string[]) {
  try {
    const { date, stops } = DONE.read(localStorage.getItem(DONE.key))
    const rest = stops.filter((stop) => !trips.includes(stop.split('/')[0]))
    if (rest.length < stops.length) localStorage.setItem(DONE.key, JSON.stringify({ date, stops: rest }))
  } catch {
    // The browser keeps nothing.
  }
}

/** The museums of a trip that are done today, and a way to change that. */
export function useDone(trip: Trip, today: string) {
  const { setNotice } = useTrips()
  const { saved, update } = useStored(DONE, setNotice)
  const stopsOf = ({ date, stops }: Done) => (date === today ? stops : [])
  const done = stopsOf(saved).filter((stop) => stop.startsWith(`${trip.id}/`)).map((stop) => stop.slice(trip.id.length + 1))
  const toggle = useCallback((museumId: string) => update(({ date, stops }) => {
    const [now, stop] = [date === today ? stops : [], `${trip.id}/${museumId}`]
    return { date: today, stops: now.includes(stop) ? now.filter((other) => other !== stop) : [...now, stop] }
  }), [update, today, trip.id])
  return { done, toggle }
}
