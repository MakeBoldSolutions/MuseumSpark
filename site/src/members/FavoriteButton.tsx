import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInPath, useMembers } from './context'

/** Saves or removes a museum. A visitor who is not signed in goes to sign in, then to this museum's page. */
export default function FavoriteButton({ museum, compact = false }: { museum: { museum_id: string; museum_name: string }; compact?: boolean }) {
  const { open, status, favorites, setFavorite, reload, setNotice } = useMembers()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  if (!open) return null
  const saved = favorites.some((f) => f.museum_id === museum.museum_id)

  async function click() {
    if (status === 'signed-out') {
      navigate(signInPath(`/museums/${museum.museum_id}`))
      return
    }
    setBusy(true)
    if (status === 'unavailable') {
      setNotice('Saving is unavailable right now. Please try again later.')
      await reload()
    } else {
      await setFavorite(museum, !saved)
    }
    setBusy(false)
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Favorite: ${museum.museum_name}`}
      disabled={busy || status === 'checking'}
      onClick={() => void click()}
      className={compact
        ? 'inline-flex h-9 w-9 items-center justify-center rounded-md text-xl text-brand hover:bg-tint disabled:opacity-50'
        : 'inline-flex items-center gap-2 rounded-md border border-brand/30 bg-panel px-4 py-2 text-sm font-medium text-brand hover:bg-tint disabled:opacity-50'}
    >
      <span aria-hidden="true">{saved ? '♥' : '♡'}</span>
      {!compact && (saved ? 'Saved' : 'Save to favorites')}
    </button>
  )
}
