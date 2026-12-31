import { createContext, useContext } from 'react'
import type { Saved } from './trips'

export type TripNotice = {
  text: string
  undo?: (saved: Saved) => Saved
  /** The trip to offer a link to. */
  open?: string
}

export type TripState = {
  saved: Saved
  /** Why trips cannot be kept here. "unreadable": something is stored that this version does not understand. */
  problem: '' | 'blocked' | 'unreadable'
  /** Changes what is stored now, which another tab may have changed. False when it was not saved; the visitor is told why. */
  update: (change: (saved: Saved) => Saved, notice?: TripNotice | ((saved: Saved) => TripNotice | null)) => boolean
  /** Deletes what cannot be read. */
  startOver: () => void
  notice: TripNotice | null
  setNotice: (notice: TripNotice | null) => void
}

export const TripContext = createContext<TripState | null>(null)

export function useTrips(): TripState {
  const trips = useContext(TripContext)
  if (!trips) throw new Error('useTrips needs a TripProvider')
  return trips
}
