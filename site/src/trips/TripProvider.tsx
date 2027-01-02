import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useMembers } from '../members/context'
import { Account } from './account'
import { NoteContext, PlanContext, TripContext, VisitContext, type Leftover, type PlanState, type Stored, type TripNotice, type TripState, type VisitState } from './context'
import { moveToAccount, visitKey } from './move'
import { NO_NOTES, readNotes, type Notes } from './notes'
import { NOTHING, readSaved, type Saved } from './trips'
import { useStored } from './useStored'
import { NO_VISITS, readStoredVisits } from './visits'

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
const VISITS = {
  key: 'museumspark.visits', read: readStoredVisits, nothing: NO_VISITS,
  refusals: {
    blocked: 'Your browser does not let this site keep visits, so nothing was saved.',
    unreadable: 'Your saved visits cannot be read, so nothing was changed. Open “Visited museums” to see what you can do.',
  },
}
/** What a member chose to leave in this browser, by ID, so that they are not asked again. */
const LEFT: string[] = []
const STAY = {
  key: 'museumspark.left-here', nothing: LEFT,
  read: (text: string | null): string[] => {
    try {
      const value: unknown = JSON.parse(text ?? '[]')
      return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : LEFT
    } catch {
      return LEFT
    }
  },
  refusals: { blocked: 'Your browser does not let this site keep that choice.', unreadable: '' },
}
/** After this time, a page that is looked at again asks for changes from other devices. */
const OLD = 15_000
const nothing = () => undefined

/** Gives every page the trips, the notes on museums and the visits: those of the account for a member who is signed in, and otherwise those in this browser. */
export default function TripProvider({ children }: { children: ReactNode }) {
  const { status, member, plan, left, forget, reload } = useMembers()
  const [notice, setNotice] = useState<TripNotice | null>(null)
  const browserTrips = useStored(TRIPS, setNotice)
  const browserNotes = useStored(NOTES, setNotice)
  const browserVisits = useStored(VISITS, setNotice)
  const { saved: leftHere, update: updateLeft } = useStored(STAY, setNotice)
  const [account] = useState(() => new Account())
  const state = useSyncExternalStore(account.subscribe, account.getState)
  const memberId = member?.id

  useLayoutEffect(() => account.listen(setNotice, forget), [account, forget])
  useLayoutEffect(() => {
    if (status === 'signed-out') {
      // When the session ended by itself, changes that are not saved yet wait for the member to sign in again.
      if (!left && account.waiting) account.hide()
      else account.close()
    } else if (status === 'signed-in' && plan === 'missing') account.hide()
    else if (status === 'signed-in' && memberId && plan && typeof plan === 'object') account.open(memberId, plan)
    else account.openCopy()
  }, [account, status, memberId, plan, left])

  const unreachable = status === 'unavailable' || plan === 'unreachable'
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') void account.refresh(OLD); else void account.save() }
    const online = () => { if (unreachable) void reload(); else void account.save() }
    const leave = (event: BeforeUnloadEvent) => { if (account.waiting) event.preventDefault() }
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', online)
    window.addEventListener('beforeunload', leave)
    return () => {
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('online', online)
      window.removeEventListener('beforeunload', leave)
    }
  }, [account, unreachable, reload])

  const place = state.mode === 'live' ? 'account' : state.mode === 'copy' ? 'copy' : 'browser'
  useEffect(() => {
    // An "Undo" from before would change what is no longer on the page.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only when the place changes
    setNotice((now) => (now?.undo ? null : now))
  }, [place])

  const leftover = useMemo<Leftover | null>(() => {
    if (place !== 'account') return null
    const { saved: { trips, cards } } = browserTrips
    const { saved: { notes } } = browserNotes
    const visits = state.keepsVisits ? browserVisits.saved.visits : []
    const missing = cards.filter((card) => !state.saved.cards.includes(card))
    const ids = [...[...trips, ...notes].map(({ id }) => id), ...visits.map(({ museum_id }) => visitKey(museum_id))]
    if (!ids.length && !missing.length) return null
    return { trips: trips.length, notes: notes.length, visits: visits.length, cards: missing.length, ask: [...ids, ...missing].some((id) => !leftHere.includes(id)) }
  }, [place, browserTrips, browserNotes, browserVisits, state.saved.cards, state.keepsVisits, leftHere])

  const leave = useCallback(() => {
    updateLeft(() => [...[...browserTrips.saved.trips, ...browserNotes.saved.notes].map(({ id }) => id), ...browserVisits.saved.visits.map(({ museum_id }) => visitKey(museum_id)), ...browserTrips.saved.cards])
  }, [updateLeft, browserTrips, browserNotes, browserVisits])
  const { keepsVisits } = state
  const take = useCallback(async () => {
    const { text, stay, signedOut } = await moveToAccount({ trips: browserTrips, notes: browserNotes, visits: keepsVisits ? browserVisits : null }, account)
    if (stay.length) updateLeft((now) => [...new Set([...now, ...stay])])
    if (signedOut) forget()
    setNotice({ text })
  }, [browserTrips, browserNotes, browserVisits, keepsVisits, account, updateLeft, forget])

  const { saved, notes: savedNotes, visits: savedVisits } = state
  const trips = useMemo<TripState>(() => {
    const stored: Stored<Saved> = place === 'browser' ? browserTrips : { saved, problem: '', update: account.updateTrips, startOver: nothing }
    return { ...stored, notice, setNotice }
  }, [place, browserTrips, saved, account, notice])
  const notes = useMemo<Stored<Notes>>(() => (place === 'browser' ? browserNotes : { saved: savedNotes, problem: '', update: account.updateNotes, startOver: nothing }),
    [place, browserNotes, savedNotes, account])
  const visits = useMemo<VisitState>(() => (place === 'browser' ? { ...browserVisits, available: true } : {
    saved: savedVisits, problem: '', startOver: nothing, available: keepsVisits,
    update: keepsVisits ? account.updateVisits : () => { setNotice({ text: 'Your account does not keep visits yet, so they were not saved.' }); return false },
  }), [place, browserVisits, savedVisits, keepsVisits, account])
  const planState = useMemo<PlanState>(() => ({ place, account, state, leftover, take, leave }), [place, account, state, leftover, take, leave])
  return (
    <PlanContext.Provider value={planState}>
      <TripContext.Provider value={trips}>
        <NoteContext.Provider value={notes}>
          <VisitContext.Provider value={visits}>{children}</VisitContext.Provider>
        </NoteContext.Provider>
      </TripContext.Provider>
    </PlanContext.Provider>
  )
}
