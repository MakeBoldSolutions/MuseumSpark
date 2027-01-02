import { useSyncExternalStore } from 'react'
import { usePlan, useTrips, useVisits } from './context'
import { isDate, type Trip } from './trips'
import { useStored } from './useStored'
import { localDate, removeVisit, setVisit, visitOf } from './visits'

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
export const useToday = () => useSyncExternalStore(follow, localDate)

/** The stops that are done on one date, as "trip/museum". The next day it is forgotten. */
type Done = {
  date: string; stops: string[]
  /** For each stop whose visit was marked with it: the date of the visit before, or null when there was none. */
  before: Record<string, string | null>
}
const NOTHING: Done = { date: '', stops: [], before: {} }
const DONE = {
  key: 'museumspark.today', nothing: NOTHING,
  read: (text: string | null): Done => {
    try {
      const value = JSON.parse(text ?? '{}')
      return isDate(value?.date) && Array.isArray(value.stops) ? { date: value.date, stops: value.stops.filter((stop: unknown) => typeof stop === 'string'), before: value.before ?? {} } : NOTHING
    } catch {
      return NOTHING
    }
  },
  refusals: { blocked: 'Your browser does not let this site keep what is done.', unreadable: '' },
}

/** Forgets what is done in these trips. */
export function forgetToday(trips: string[]) {
  try {
    const { date, stops, before } = DONE.read(localStorage.getItem(DONE.key))
    const other = (stop: string) => !trips.includes(stop.split('/')[0])
    const rest = stops.filter(other)
    if (rest.length < stops.length) localStorage.setItem(DONE.key, JSON.stringify({ date, stops: rest, before: Object.fromEntries(Object.entries(before).filter(([stop]) => other(stop))) }))
  } catch {
    // The browser keeps nothing.
  }
}

/** The museums of a trip that are done today, and a way to change that. It also marks the visit, and takes back only what it marked. */
export function useDone(trip: Trip, today: string) {
  const { setNotice } = useTrips()
  const { saved, update } = useStored(DONE, setNotice)
  const stopsOf = ({ date, stops }: Done) => (date === today ? stops : [])
  const done = stopsOf(saved).filter((stop) => stop.startsWith(`${trip.id}/`)).map((stop) => stop.slice(trip.id.length + 1))
  const { place } = usePlan()
  const { saved: visits, update: updateVisits, available } = useVisits()
  const toggle = (museumId: string) => {
    const museum = trip.stops.find(({ museum_id }) => museum_id === museumId)
    const stop = `${trip.id}/${museumId}`
    const before = saved.date === today ? saved.before[stop] : undefined
    const visit = visitOf(visits, museumId)
    let marked: string | null | undefined
    // Without a signal the account cannot be changed. The trip asks about the visit once that is possible.
    if (museum && available && place !== 'copy') {
      if (!done.includes(museumId)) {
        if (visit?.date !== today && updateVisits((now) => setVisit(now, museum, today))) marked = visit ? visit.date : null
      } else if (before !== undefined && visit?.date === today) {
        updateVisits((now) => (before === null ? removeVisit(now, museumId) : setVisit(now, museum, before)))
      }
    }
    update((now) => {
      const { stops, before } = now.date === today ? now : NOTHING
      const rest = Object.fromEntries(Object.entries(before).filter(([other]) => other !== stop))
      return { date: today, stops: stops.includes(stop) ? stops.filter((other) => other !== stop) : [...stops, stop], before: marked === undefined ? rest : { ...rest, [stop]: marked } }
    })
  }
  return { done, toggle }
}
