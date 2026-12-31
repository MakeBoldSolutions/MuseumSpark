import { useCallback, useEffect, useState } from 'react'
import { loadPlaces } from '../lib/api'
import type { Place } from '../lib/search'

/** The list of towns, loaded once it is needed. */
export function useTowns(needed: boolean) {
  const [asked, setAsked] = useState(false)
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failed, setFailed] = useState(false)
  const open = useCallback(() => setAsked(true), [])
  const load = needed || asked
  useEffect(() => {
    if (load) loadPlaces().then(setPlaces).catch(() => setFailed(true))
  }, [load])
  return { towns: { places, open }, failed }
}
