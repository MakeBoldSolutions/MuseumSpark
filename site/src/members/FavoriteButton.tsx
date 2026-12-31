import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInPath, useMembers } from './context'

type Props = { name: string; path: string; saved: boolean; compact: boolean; save: (saved: boolean) => Promise<void> }

/** Saves or removes something. A visitor who is not signed in goes to sign in, then to its page. */
function Heart({ name, path, saved, compact, save }: Props) {
  const { status, reload, setNotice } = useMembers()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function click() {
    if (status === 'signed-out') {
      navigate(signInPath(path))
      return
    }
    setBusy(true)
    if (status === 'unavailable') {
      setNotice('Saving is unavailable right now. Please try again later.')
      await reload()
    } else {
      await save(!saved)
    }
    setBusy(false)
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Favorite: ${name}`}
      title={saved ? 'Saved for later' : 'Save for later'}
      disabled={busy || status === 'checking'}
      onClick={() => void click()}
      className={compact
        ? 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-xl text-brand hover:bg-tint disabled:opacity-50'
        : 'inline-flex items-center gap-2 rounded-md border border-brand/30 bg-panel px-4 py-2 text-sm font-medium text-brand hover:bg-tint disabled:opacity-50'}
    >
      <span aria-hidden="true">{saved ? '♥' : '♡'}</span>
      {!compact && (saved ? 'Saved for later' : 'Save for later')}
    </button>
  )
}

export default function FavoriteButton({ museum, compact = false }: { museum: { museum_id: string; museum_name: string }; compact?: boolean }) {
  const { open, favorites, setFavorite } = useMembers()
  if (!open) return null
  return (
    <Heart name={museum.museum_name} path={`/museums/${museum.museum_id}`} compact={compact}
      saved={favorites.some((f) => f.museum_id === museum.museum_id)} save={(saved) => setFavorite(museum, saved)} />
  )
}

/** For an artwork of the Art Institute of Chicago. */
export function ArtworkFavoriteButton({ artwork, compact = false }: { artwork: { id: number; title: string; artist_title: string | null }; compact?: boolean }) {
  const { open, status, artworks, setArtwork } = useMembers()
  if (!open || (status === 'signed-in' && !artworks)) return null
  return (
    <Heart name={artwork.title} path={`/art-institute/${artwork.id}`} compact={compact}
      saved={artworks?.some((f) => f.artwork_id === artwork.id) ?? false} save={(saved) => setArtwork(artwork, saved)} />
  )
}
