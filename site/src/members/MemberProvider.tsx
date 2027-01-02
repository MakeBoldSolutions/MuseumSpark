import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { memberApi, MemberError, type Favorite, type FavoriteArtwork, type Member } from './api'
import { useStored } from '../trips/useStored'
import { addFavorites, favoriteCount, NO_FAVORITES, readStoredFavorites, removeArtwork, removeMuseum } from './browserFavorites'
import { ACCOUNTS_OPEN, MemberContext, type MemberState } from './context'

// Says only that this browser signed in, so visitors who never did cause no request to ApiSpark. The session itself is
// in a cookie that scripts cannot read.
const HINT = 'museumspark.signed-in'

const BROWSER = {
  key: 'museumspark.favorites', read: readStoredFavorites, nothing: NO_FAVORITES,
  refusals: {
    blocked: 'Your browser does not let this site keep favorites, so nothing was saved.',
    unreadable: 'The favorites in this browser cannot be read, so nothing was changed. Open Favorites to see what you can do.',
  },
}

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
  const [plan, setPlan] = useState<MemberState['plan']>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [left, setLeft] = useState(false)
  const say = useCallback((notice: { text: string } | null) => setNotice(notice?.text ?? null), [])
  const browser = useStored(BROWSER, say)
  // Raised whenever the session changes, so an answer to an older request is dropped.
  const session = useRef(0)

  const forget = useCallback(() => {
    session.current++
    setHint(false)
    setMember(null)
    setFavorites([])
    setArtworks(null)
    setPlan(null)
    setStatus('signed-out')
  }, [])

  const reload = useCallback(async () => {
    const current = ++session.current
    try {
      const [nextMember, nextFavorites, nextArtworks, nextPlan] = await Promise.all([
        memberApi.currentMember(), memberApi.favorites(),
        // Without artworks the rest of the account still works.
        memberApi.artworks().catch(() => null),
        memberApi.plan().catch((error: unknown) => (error instanceof MemberError && (error.status === 404 || error.status === 503) ? 'missing' as const : 'unreachable' as const)),
      ])
      if (current !== session.current) return
      setMember(nextMember)
      setFavorites(nextFavorites)
      setArtworks(nextArtworks)
      setPlan(nextPlan)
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

  const signedOut = status === 'signed-out'
  const { saved: here, update } = browser
  const offer = useMemo(() => {
    if (status !== 'signed-in' || here.stay) return null
    const museums = here.museums.filter(({ museum_id }) => !favorites.some((other) => other.museum_id === museum_id))
    // Without the account's artworks, nobody knows which are missing there.
    const missing = artworks ? here.artworks.filter(({ artwork_id }) => !artworks.some((other) => other.artwork_id === artwork_id)) : []
    return museums.length + missing.length ? { museums, artworks: missing } : null
  }, [status, here, favorites, artworks])

  /** Moves the offered favorites to the account, the oldest first so that they keep their order. What the server refuses stays here. */
  const takeFavorites = useCallback(async () => {
    if (!offer) return
    const current = session.current
    setNotice(null)
    let added = 0
    const moves = [
      ...offer.museums.map(({ museum_id: id }) => ({ send: () => memberApi.addFavorite(id), done: () => update((now) => removeMuseum(now, id)) })).reverse(),
      ...offer.artworks.map(({ artwork_id: id }) => ({ send: () => memberApi.addArtwork(id), done: () => update((now) => removeArtwork(now, id)) })).reverse(),
    ]
    for (const { send, done } of moves) {
      try {
        await send()
      } catch (error) {
        if (current !== session.current) return
        if (error instanceof MemberError && error.status === 401) {
          forget()
          setNotice('You were signed out. The favorites that are not in your account yet are still in this browser.')
          return
        }
        continue
      }
      done()
      added++
      if (current !== session.current) return
    }
    const failed = moves.length - added
    if (failed) update((now) => ({ ...now, stay: true }))
    await reload()
    setNotice(`${favoriteCount(added)} added to your account.${failed ? ` ${failed} could not be added and ${failed === 1 ? 'stays' : 'stay'} in this browser.` : ''}`)
  }, [offer, update, forget, reload])

  const value = useMemo<MemberState>(() => ({
    open, status, member, plan, notice, left, setNotice, forget, reload, browser, offer, takeFavorites,
    favorites: signedOut ? here.museums.map((museum) => ({ ...museum, listed: true })) : favorites,
    artworks: signedOut ? here.artworks : artworks,
    leaveFavorites: () => { update((now) => ({ ...now, stay: true })) },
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
    setFavorite: async ({ museum_id, museum_name }, saved) => {
      if (signedOut) {
        setNotice(null)
        update((now) => (saved ? addFavorites(now, { museums: [{ museum_id, museum_name, saved_at: new Date().toISOString() }], artworks: [] }) : removeMuseum(now, museum_id)))
        return
      }
      await save(setFavorites, favorites, saved, museum_name, (f) => f.museum_id === museum_id,
        { museum_id, museum_name, listed: true, saved_at: new Date().toISOString() },
        () => (saved ? memberApi.addFavorite(museum_id) : memberApi.removeFavorite(museum_id)))
    },
    setArtwork: async (artwork, saved) => {
      if (signedOut) {
        setNotice(null)
        const { id, title, artist_title } = artwork
        update((now) => (saved ? addFavorites(now, { museums: [], artworks: [{ artwork_id: id, title, artist: artist_title, saved_at: new Date().toISOString() }] }) : removeArtwork(now, id)))
        return
      }
      await save(setArtworks as Dispatch<SetStateAction<FavoriteArtwork[]>>, artworks ?? [], saved, artwork.title,
        (f) => f.artwork_id === artwork.id,
        { artwork_id: artwork.id, title: artwork.title, artist: artwork.artist_title, saved_at: new Date().toISOString() },
        () => (saved ? memberApi.addArtwork(artwork.id) : memberApi.removeArtwork(artwork.id)))
    },
  }), [open, status, member, plan, favorites, artworks, notice, left, forget, reload, save, signedOut, here, update, browser, offer, takeFavorites])

  return <MemberContext.Provider value={value}>{children}</MemberContext.Provider>
}
