import { useState } from 'react'
import { useMembers } from './context'
import { countOf, favoriteCount } from './browserFavorites'

/** Asks someone who signed in what to do with the favorites that are in this browser. A shared browser can hold someone else's. */
export default function OfferFavorites() {
  const { offer, takeFavorites, leaveFavorites } = useMembers()
  const [busy, setBusy] = useState(false)
  if (!offer) return null
  const count = countOf(offer)
  const take = async () => {
    setBusy(true)
    await takeFavorites()
    setBusy(false)
  }
  return (
    <section aria-label="Favorites in this browser" className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-panel p-4 text-sm text-ink shadow-sm print:hidden">
      <p className="mr-auto">This browser has {favoriteCount(count)} that {count === 1 ? 'is' : 'are'} not in your account. Add {count === 1 ? 'it' : 'them'}?</p>
      <button type="button" disabled={busy} onClick={() => void take()} className="rounded-md bg-brand px-4 py-2 font-medium text-white hover:bg-brand-deep disabled:opacity-50">{busy ? 'Adding…' : 'Add to my account'}</button>
      <button type="button" disabled={busy} onClick={leaveFavorites} className="rounded-md border border-line bg-panel px-4 py-2 font-medium text-ink hover:bg-soft disabled:opacity-50">No, leave {count === 1 ? 'it' : 'them'} here</button>
    </section>
  )
}
