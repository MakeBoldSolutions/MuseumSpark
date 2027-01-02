import { createContext, useContext } from 'react'
import type { Account, AccountState } from './account'
import type { Notes } from './notes'
import type { Saved } from './trips'
import type { Visits } from './visits'

export type TripNotice = {
  text: string
  /** False when it could not be undone; the visitor is told why. */
  undo?: () => boolean
  /** The trip to offer a link to. */
  open?: string
}

/** What to say after a change, with the change that takes it back. */
type Done<T> = Omit<TripNotice, 'undo'> & { undo?: (saved: T) => T }

export type Stored<T> = {
  saved: T
  /** Why it cannot be kept here. "unreadable": something is stored that this version does not understand. */
  problem: '' | 'blocked' | 'unreadable'
  /** Changes what is stored now, which another tab may have changed. False when it was not saved; the visitor is told why. */
  update: (change: (saved: T) => T, notice?: Done<T> | ((saved: T) => Done<T> | null)) => boolean
  /** Deletes what cannot be read. */
  startOver: () => void
}

export type TripState = Stored<Saved> & {
  /** What just happened to a trip or a note. */
  notice: TripNotice | null
  setNotice: (notice: TripNotice | null) => void
}

/** Trips, notes, visits and cards in this browser that are not in the account. */
export type Leftover = { trips: number; notes: number; visits: number; cards: number; /** The member was not asked about all of them yet. */ ask: boolean }

export type PlanState = {
  /** Where the trips and notes on the page come from. "copy" can only be read. */
  place: 'browser' | 'copy' | 'account'
  account: Account
  state: AccountState
  leftover: Leftover | null
  /** Moves them to the account. */
  take: () => Promise<void>
  leave: () => void
}

export const PlanContext = createContext<PlanState | null>(null)
export const TripContext = createContext<TripState | null>(null)
export const NoteContext = createContext<Stored<Notes> | null>(null)
/** `available` is false when the member's account does not keep visits. */
export type VisitState = Stored<Visits> & { available: boolean }
export const VisitContext = createContext<VisitState | null>(null)

export function useTrips(): TripState {
  const trips = useContext(TripContext)
  if (!trips) throw new Error('useTrips needs a TripProvider')
  return trips
}

export function usePlan(): PlanState {
  const plan = useContext(PlanContext)
  if (!plan) throw new Error('usePlan needs a TripProvider')
  return plan
}

export function useVisits(): VisitState {
  const visits = useContext(VisitContext)
  if (!visits) throw new Error('useVisits needs a TripProvider')
  return visits
}

export function useNotes(): Stored<Notes> {
  const notes = useContext(NoteContext)
  if (!notes) throw new Error('useNotes needs a TripProvider')
  return notes
}
