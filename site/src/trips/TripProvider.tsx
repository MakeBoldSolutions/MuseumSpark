import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { TripContext, type TripNotice, type TripState } from './context'
import { NOTHING, readSaved, Refused, type Saved } from './trips'

const KEY = 'museumspark.trips'
type Stored = Pick<TripState, 'saved' | 'problem'>

function readStored(): Stored {
  try {
    const saved = readSaved(localStorage.getItem(KEY))
    return saved ? { saved, problem: '' } : { saved: NOTHING, problem: 'unreadable' }
  } catch {
    return { saved: NOTHING, problem: 'blocked' }
  }
}

const REFUSALS = {
  blocked: 'Your browser does not let this site keep trips, so nothing was saved.',
  unreadable: 'Your saved trips cannot be read, so nothing was changed. Open Trips to see what you can do.',
}

/** Keeps the trips in this browser. Several tabs can change them: every change starts from what is stored at that moment. */
export default function TripProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Stored>(readStored)
  const [notice, setNotice] = useState<TripNotice | null>(null)

  useEffect(() => {
    // A null key means that everything was cleared.
    const follow = ({ key }: StorageEvent) => { if (key === KEY || key === null) setStored(readStored()) }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])

  const update = useCallback((change: (saved: Saved) => Saved, done?: TripNotice | ((saved: Saved) => TripNotice | null)) => {
    const now = readStored()
    if (now.problem) {
      setStored(now)
      setNotice({ text: REFUSALS[now.problem] })
      return false
    }
    try {
      const saved = change(now.saved)
      if (saved !== now.saved) localStorage.setItem(KEY, JSON.stringify(saved))
      setStored({ saved, problem: '' })
      const notice = typeof done === 'function' ? done(saved) : done
      if (notice) setNotice(notice)
      return true
    } catch (error) {
      setStored(now)
      setNotice({ text: error instanceof Refused ? error.message : 'Your browser could not save this change. Its storage may be full.' })
      return false
    }
  }, [])

  const startOver = useCallback(() => {
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Reading again says what is wrong.
    }
    setStored(readStored())
  }, [])

  const value = useMemo<TripState>(() => ({ ...stored, update, startOver, notice, setNotice }), [stored, update, startOver, notice])
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>
}
