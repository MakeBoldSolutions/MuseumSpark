import { useMemo, useState, type ReactNode } from 'react'
import { NoteContext, TripContext, type TripNotice, type TripState } from './context'
import { NO_NOTES, readNotes } from './notes'
import { NOTHING, readSaved } from './trips'
import { useStored } from './useStored'

const TRIPS = {
  key: 'museumspark.trips', read: readSaved, nothing: NOTHING,
  refusals: {
    blocked: 'Your browser does not let this site keep trips, so nothing was saved.',
    unreadable: 'Your saved trips cannot be read, so nothing was changed. Open Trips to see what you can do.',
  },
}
const NOTES = {
  key: 'museumspark.notes', read: readNotes, nothing: NO_NOTES,
  refusals: {
    blocked: 'Your browser does not let this site keep notes, so nothing was saved.',
    unreadable: 'Your saved notes cannot be read, so nothing was changed. Open Trips to see what you can do.',
  },
}

/** Keeps the trips and the notes on museums in this browser. */
export default function TripProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<TripNotice | null>(null)
  const trips = useStored(TRIPS, setNotice)
  const notes = useStored(NOTES, setNotice)
  const value = useMemo<TripState>(() => ({ ...trips, notice, setNotice }), [trips, notice])
  return (
    <TripContext.Provider value={value}>
      <NoteContext.Provider value={notes}>{children}</NoteContext.Provider>
    </TripContext.Provider>
  )
}
