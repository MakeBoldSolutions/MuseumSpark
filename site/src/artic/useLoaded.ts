import { useEffect, useState } from 'react'

/** Loads again whenever the key changes. An answer to an older key is never shown. */
export function useLoaded<T>(key: string, load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ key: string; value?: T; failed?: boolean }>()
  const current = `${attempt} ${key}`

  useEffect(() => {
    let cancelled = false
    load()
      .then((value) => { if (!cancelled) setAnswer({ key: current, value }) })
      .catch(() => { if (!cancelled) setAnswer({ key: current, failed: true }) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key says what load() reads
  }, [current])

  const latest = answer?.key === current ? answer : undefined
  return { value: latest?.value, failed: latest?.failed ?? false, loading: !latest, retry: () => setAttempt((n) => n + 1) }
}
