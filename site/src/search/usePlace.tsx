import { useEffect, useRef, useState } from 'react'
import { loadPlaces } from '../lib/api'
import { findPlaces, type Place, type Point } from '../lib/search'
import Combobox from './Combobox'

/**
 * A field to choose where to start from: a town, or the visitor's own position.
 * The position is only in this component's memory: never in the address, in storage or in a request.
 */
export function usePlace(near: string, onNear: (town: string) => void) {
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [here, setHere] = useState<Point | null>(null)
  const [locating, setLocating] = useState<'' | 'asking' | 'refused' | 'failed'>('')
  const [opened, setOpened] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // Counts location requests, so that a late answer does not replace a town chosen in the meantime.
  const asked = useRef(0)

  // The towns are the largest file, so they are loaded when the field is used or the address names a town.
  const needed = opened || Boolean(near)
  useEffect(() => {
    if (needed) loadPlaces().then(setPlaces).catch(() => setFailed(true))
  }, [needed])

  const town = near ? places?.find((place) => place.label.toLowerCase() === near.toLowerCase()) ?? null : null

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setLocating('failed')
      return
    }
    const request = ++asked.current
    setLocating('asking')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== asked.current) return
        setHere({ lat: coords.latitude, lon: coords.longitude })
        setLocating('')
        onNear('')
      },
      (error) => {
        if (request !== asked.current) return
        setLocating(error.code === 1 ? 'refused' : 'failed')
        input.current?.focus()
      },
      { maximumAge: 600_000, timeout: 15_000 },
    )
  }
  const choose = (place: Place | null) => {
    asked.current++
    setHere(null)
    setLocating((before) => (before === 'refused' ? before : ''))
    onNear(place?.label ?? '')
  }

  const field = (
    <div>
      <Combobox
        label="Near"
        placeholder="City or town"
        inputRef={input}
        chosen={here ? 'Your location' : town?.label ?? ''}
        loading={!places}
        onOpen={() => setOpened(true)}
        find={(text) => findPlaces(places ?? [], text)}
        show={(place) => ({ key: place.label, label: place.label })}
        onChoose={choose}
        nothing={(text) => `We found no town called "${text}" in the US or Canada. Try a larger one nearby.`}
      />
      {locating !== 'refused' && (
        <button type="button" onClick={locate} disabled={locating === 'asking'} className="mt-2 text-sm font-medium text-brand hover:underline disabled:opacity-60">
          {locating === 'asking' ? 'Finding your location…' : 'Use my location'}
        </button>
      )}
      <p role="status" className="mt-1 text-xs text-muted">
        {locating === 'refused' ? 'Your browser did not share your location. Type a town instead.'
          : locating === 'failed' ? 'Your location could not be found. Type a town instead.'
          : 'Your location stays in your browser. We do not receive or store it.'}
      </p>
    </div>
  )

  return {
    field,
    failed,
    /** The visitor's own position is used, which no address can hold. */
    isHere: Boolean(here),
    from: (here ?? town) as Point | null,
    name: here ? 'your location' : town?.label,
    loading: Boolean(near && !here && !places),
    unknown: near && places && !town ? `We do not know the place "${near}". Choose another one.` : '',
    forget: () => choose(null),
  }
}
