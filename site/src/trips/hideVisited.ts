import { useMemo } from 'react'
import { useTrips, useVisits } from './context'
import { useStored } from './useStored'

const SHOWN = { hide: false }
const HIDE = {
  key: 'museumspark.hide-visited', nothing: SHOWN,
  read: (text: string | null) => (text === '{"hide":true}' ? { hide: true } : SHOWN),
  refusals: { blocked: 'Your browser does not let this site keep that choice.', unreadable: '' },
}

export type Hiding = { /** IDs. */ visited: Set<string>; /** Whether lists leave them out. */ hide: boolean; setHide: (hide: boolean) => void }

/** The choice to leave visited museums out of lists. It is the same on every page, and kept in this browser. */
export function useHideVisited(): Hiding {
  const { saved: { visits } } = useVisits()
  const { setNotice } = useTrips()
  const { saved, update } = useStored(HIDE, setNotice)
  const visited = useMemo(() => new Set(visits.map(({ museum_id }) => museum_id)), [visits])
  return { visited, hide: saved.hide && visited.size > 0, setHide: (hide) => { update(() => ({ hide })) } }
}
