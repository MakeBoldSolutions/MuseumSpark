import { useEffect, useState, useSyncExternalStore } from 'react'

declare const __BUILD_INFO__: { builtAt: string }

const POSSIBLE = import.meta.env.PROD && 'serviceWorker' in navigator
const OFF = import.meta.env.VITE_OFFLINE === 'off'

/** Deletes the saved copy. The browser would also do it by itself, but only when it no longer gets the old sw.js from a cache. */
async function forget() {
  const saved = await navigator.serviceWorker.getRegistration()
  if (!saved) return
  await saved.unregister()
  await caches.delete('museumspark-site')
}

/** When the saved copy of the site was built, or undefined when this page came from the server. See scripts/offline.mjs. */
export const savedCopy = () => document.documentElement.dataset.saved

/** Lets the browser keep the site, once someone has a trip. True when that worked. See scripts/service-worker.js. */
export function useSavedSite(wanted: boolean): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!wanted || !POSSIBLE) return
    if (OFF) {
      forget().catch(() => undefined)
      return
    }
    let here = true
    // Cloudflare keeps sw.js for hours. Each build asks for its own, so that the saved copy is never older than the page.
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js?v=${encodeURIComponent(__BUILD_INFO__.builtAt)}`)
      // It is ready only when every file is there. Without it the site works as before.
      .then(() => navigator.serviceWorker.ready).then(() => { if (here) setReady(true) }).catch(() => undefined)
    return () => { here = false }
  }, [wanted])
  return ready
}

function follow(change: () => void) {
  window.addEventListener('online', change)
  window.addEventListener('offline', change)
  return () => {
    window.removeEventListener('online', change)
    window.removeEventListener('offline', change)
  }
}
/** False when the device knows that it has no connection. With a very weak one it is still true. */
export const useOnline = () => useSyncExternalStore(follow, () => navigator.onLine)
