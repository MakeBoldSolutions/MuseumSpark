import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Stored, TripNotice } from './context'
import { Refused } from './trips'

type Kept<T> = Pick<Stored<T>, 'saved' | 'problem'>
type Options<T> = {
  key: string
  /** Null when the text cannot be read. Null as text means that nothing is stored. */
  read: (text: string | null) => T | null
  nothing: T
  /** What the visitor is told when nothing can be saved. */
  refusals: Record<'blocked' | 'unreadable', string>
}

function readStored<T>({ key, read, nothing }: Options<T>): Kept<T> {
  try {
    const saved = read(localStorage.getItem(key))
    return saved ? { saved, problem: '' } : { saved: nothing, problem: 'unreadable' }
  } catch {
    return { saved: nothing, problem: 'blocked' }
  }
}

/**
 * Keeps something in this browser. Several tabs can change it: every change starts from what is stored at that moment.
 * `options` must be the same object each time.
 */
export function useStored<T>(options: Options<T>, setNotice: (notice: TripNotice | null) => void): Stored<T> {
  const [stored, setStored] = useState<Kept<T>>(() => readStored(options))

  useEffect(() => {
    // A null key means that everything was cleared.
    const follow = ({ key }: StorageEvent) => { if (key === options.key || key === null) setStored(readStored(options)) }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [options])

  const update = useCallback<Stored<T>['update']>((change, done) => {
    const save = (change: (saved: T) => T): T | null => {
      const now = readStored(options)
      if (now.problem) {
        setStored(now)
        setNotice({ text: options.refusals[now.problem] })
        return null
      }
      try {
        const saved = change(now.saved)
        if (saved !== now.saved) localStorage.setItem(options.key, JSON.stringify(saved))
        setStored({ saved, problem: '' })
        return saved
      } catch (error) {
        setStored(now)
        setNotice({ text: error instanceof Refused ? error.message : 'Your browser could not save this change. Its storage may be full.' })
        return null
      }
    }
    const saved = save(change)
    if (!saved) return false
    const notice = typeof done === 'function' ? done(saved) : done
    if (notice) {
      const { undo, ...rest } = notice
      setNotice({ ...rest, ...(undo && { undo: () => save(undo) !== null }) })
    }
    return true
  }, [options, setNotice])

  const startOver = useCallback(() => {
    try {
      localStorage.removeItem(options.key)
    } catch {
      // Reading again says what is wrong.
    }
    setStored(readStored(options))
  }, [options])

  return useMemo(() => ({ ...stored, update, startOver }), [stored, update, startOver])
}
