import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { memberApi, MemberError, type Favorite, type Member } from './api'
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
  const [notice, setNotice] = useState<string | null>(null)
  const [left, setLeft] = useState(false)
  // Raised whenever the session changes, so an answer to an older request is dropped.
  const session = useRef(0)

  const forget = useCallback(() => {
    session.current++
    setHint(false)
    setMember(null)
    setFavorites([])
    setStatus('signed-out')
  }, [])

  const reload = useCallback(async () => {
    const current = ++session.current
    try {
      const [nextMember, nextFavorites] = await Promise.all([memberApi.currentMember(), memberApi.favorites()])
      if (current !== session.current) return
      setMember(nextMember)
      setFavorites(nextFavorites)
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

  const value = useMemo<MemberState>(() => ({
    open, status, member, favorites, notice, left, setNotice, forget, reload,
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
    async setFavorite(museum, saved) {
      const current = session.current
      const before = favorites.find((f) => f.museum_id === museum.museum_id)
      const without = (list: Favorite[]) => list.filter((f) => f.museum_id !== museum.museum_id)
      const show = (entry?: Favorite) => setFavorites((list) =>
        entry ? [entry, ...without(list)].sort((a, b) => b.saved_at.localeCompare(a.saved_at)) : without(list))

      setNotice(null)
      show(saved ? before ?? { museum_id: museum.museum_id, museum_name: museum.museum_name, listed: true, saved_at: new Date().toISOString() } : undefined)
      try {
        await (saved ? memberApi.addFavorite(museum.museum_id) : memberApi.removeFavorite(museum.museum_id))
      } catch (error) {
        if (current !== session.current) return
        if (error instanceof MemberError && error.status === 401) {
          forget()
          setNotice('You were signed out, so that change was not saved. Please sign in again.')
          return
        }
        show(before)
        setNotice(`${museum.museum_name} was not ${saved ? 'saved' : 'removed'}. ${error instanceof Error ? error.message : ''}`.trim())
      }
    },
  }), [open, status, member, favorites, notice, left, forget, reload])

  return <MemberContext.Provider value={value}>{children}</MemberContext.Provider>
}
