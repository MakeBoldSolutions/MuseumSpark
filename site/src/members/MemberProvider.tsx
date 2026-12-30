import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { memberApi, MemberError, type Favorite, type FavoriteArtwork, type Member } from './api'
import { ACCOUNTS_OPEN, MemberContext, type MemberState } from './context'

// Says only that this browser signed in, so visitors who never did cause no request to ApiSpark. The session itself is
// in a cookie that scripts cannot read.
const HINT = 'museumspark.signed-in'

function hasHint(): boolean {
  try { return localStorage.getItem(HINT) !== null } catch { return false }
}

function setHint(on: boolean) {
  try {
    if (on) localStorage.setItem(HINT, '1')
    else localStorage.removeItem(HINT)
  } catch {
    // Storage is blocked: the visitor signs in again next time.
  }
}

export default function MemberProvider({ children, open = ACCOUNTS_OPEN }: { children: ReactNode; open?: boolean }) {
  const [status, setStatus] = useState<MemberState['status']>(() => (open && hasHint() ? 'checking' : 'signed-out'))
  const [member, setMember] = useState<Member | null>(null)
  const [favorites, setFavorites] = useState<Favorite[]>([])
  const [artworks, setArtworks] = useState<FavoriteArtwork[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [left, setLeft] = useState(false)
  // Raised whenever the session changes, so an answer to an older request is dropped.
  const session = useRef(0)

  const forget = useCallback(() => {
    session.current++
    setHint(false)
    setMember(null)
    setFavorites([])
    setArtworks(null)
    setStatus('signed-out')
  }, [])

  const reload = useCallback(async () => {
    const current = ++session.current
    try {
      const [nextMember, nextFavorites, nextArtworks] = await Promise.all([
        memberApi.currentMember(), memberApi.favorites(),
        // Without artworks the rest of the account still works.
        memberApi.artworks().catch(() => null),
      ])
      if (current !== session.current) return
      setMember(nextMember)
      setFavorites(nextFavorites)
      setArtworks(nextArtworks)
      setStatus('signed-in')
    } catch (error) {
      if (current !== session.current) return
      if (error instanceof MemberError && error.status === 401) forget()
      else setStatus('unavailable')
    }
  }, [forget])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload() only sets state after its requests finish
    if (open && hasHint()) void reload()
  }, [open, reload])

  /** Shows a change at once, and takes it back if the server refuses it. */
  const save = useCallback(async <T extends { saved_at: string }>(set: Dispatch<SetStateAction<T[]>>, list: T[], saved: boolean, name: string,
    same: (entry: T) => boolean, entry: T, send: () => Promise<unknown>) => {
    const current = session.current
    const before = list.find(same)
    const show = (shown?: T) => set((now) => {
      const others = now.filter((other) => !same(other))
      return shown ? [shown, ...others].sort((a, b) => b.saved_at.localeCompare(a.saved_at)) : others
    })
    setNotice(null)
    show(saved ? before ?? entry : undefined)
    try {
      await send()
    } catch (error) {
      if (current !== session.current) return
      if (error instanceof MemberError && error.status === 401) {
        forget()
        setNotice('You were signed out, so that change was not saved. Please sign in again.')
        return
      }
      show(before)
      setNotice(`${name} was not ${saved ? 'saved' : 'removed'}. ${error instanceof Error ? error.message : ''}`.trim())
    }
  }, [forget])

  const value = useMemo<MemberState>(() => ({
    open, status, member, favorites, artworks, notice, left, setNotice, forget, reload,
    async signIn(email, password) {
      await memberApi.signIn(email, password)
      setHint(true)
      setLeft(false)
      setNotice(null)
      await reload()
    },
    async signOut() {
      await memberApi.signOut()
      setLeft(true)
      forget()
    },
    async deleteAccount(password) {
      await memberApi.deleteAccount(password)
      setLeft(true)
      forget()
      setNotice('Your account was deleted.')
    },
    setFavorite: (museum, saved) => save(setFavorites, favorites, saved, museum.museum_name,
      (f) => f.museum_id === museum.museum_id,
      { museum_id: museum.museum_id, museum_name: museum.museum_name, listed: true, saved_at: new Date().toISOString() },
      () => (saved ? memberApi.addFavorite(museum.museum_id) : memberApi.removeFavorite(museum.museum_id))),
    setArtwork: (artwork, saved) => save(setArtworks as Dispatch<SetStateAction<FavoriteArtwork[]>>, artworks ?? [], saved, artwork.title,
      (f) => f.artwork_id === artwork.id,
      { artwork_id: artwork.id, title: artwork.title, artist: artwork.artist_title, saved_at: new Date().toISOString() },
      () => (saved ? memberApi.addArtwork(artwork.id) : memberApi.removeArtwork(artwork.id))),
  }), [open, status, member, favorites, artworks, notice, left, forget, reload, save])

  return <MemberContext.Provider value={value}>{children}</MemberContext.Provider>
}
