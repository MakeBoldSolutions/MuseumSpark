import { createContext, useContext } from 'react'
import type { Favorite, FavoriteArtwork, Member } from './api'

/**
 * Whether this build has accounts. .github/workflows/pages.yml opens them with VITE_ACCOUNTS=on. Without it the site
 * has no sign-in, no save buttons and sends ApiSpark nothing.
 */
export const ACCOUNTS_OPEN = import.meta.env.VITE_ACCOUNTS === 'on'

export type MemberState = {
  open: boolean
  /** "unavailable": this browser was signed in, but ApiSpark cannot be reached to check. */
  status: 'signed-out' | 'checking' | 'signed-in' | 'unavailable'
  member: Member | null
  favorites: Favorite[]
  /** Saved artworks. Null when the server cannot give them: then they cannot be saved or asked about either. */
  artworks: FavoriteArtwork[] | null
  notice: string | null
  setNotice: (notice: string | null) => void
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  deleteAccount: (password: string) => Promise<void>
  /** The member chose to leave, so a member page goes to the home page instead of asking to sign in. */
  left: boolean
  /** Forgets the session here, after the server has already ended it. */
  forget: () => void
  reload: () => Promise<void>
  setFavorite: (museum: { museum_id: string; museum_name: string }, saved: boolean) => Promise<void>
  setArtwork: (artwork: { id: number; title: string; artist_title: string | null }, saved: boolean) => Promise<void>
}

export const MemberContext = createContext<MemberState | null>(null)

export function useMembers(): MemberState {
  const members = useContext(MemberContext)
  if (!members) throw new Error('useMembers needs a MemberProvider')
  return members
}

/** The sign-in page, returning to a page of this site afterwards. */
export const signInPath = (next: string) => `/sign-in?next=${encodeURIComponent(next)}`

/** Where to go after sign-in. Only an address on this site is followed. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/favorites')
