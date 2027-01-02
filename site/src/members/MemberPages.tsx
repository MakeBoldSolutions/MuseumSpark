import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { memberApi } from './api'
import { signInPath, useMembers } from './context'
import FavoriteButton, { ArtworkFavoriteButton } from './FavoriteButton'
import { loadMuseumList } from '../lib/api'
import AddToTrip from '../trips/AddToTrip'
import Backup from '../trips/Backup'
import { Card, MemberForm, PASSWORD_RULE, TextField } from './forms'

/** Shows a page only to a signed-in member. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const { status, left, reload } = useMembers()
  const { pathname } = useLocation()
  if (status === 'signed-out') return <Navigate to={left ? '/' : signInPath(pathname)} replace />
  if (status === 'checking') return <p role="status" className="text-muted">Loading…</p>
  if (status === 'unavailable') {
    return (
      <Card title="Accounts are unavailable">
        <p className="mb-4 text-ink">Your account cannot be reached right now. Nothing you saved is lost, and you can still browse museums.</p>
        <button type="button" onClick={() => void reload()} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Try again</button>
      </Card>
    )
  }
  return children
}

/** The favorites of the account, or those in this browser when nobody is signed in. */
export function FavoritesPage() {
  return useMembers().status === 'signed-out' ? <BrowserFavorites /> : <MembersOnly><FavoriteList /></MembersOnly>
}

function BrowserFavorites() {
  const { browser: { problem, startOver, saved: { museums } } } = useMembers()
  const [listed, setListed] = useState<Set<string> | null>(null)
  const some = museums.length > 0
  useEffect(() => {
    // The list of all museums is the same for everyone, so it says nothing about what is saved. Without it every museum gets a link.
    if (some) loadMuseumList().then((list) => setListed(new Set(list.museums.map(({ museum_id }) => museum_id)))).catch(() => undefined)
  }, [some])
  if (problem === 'blocked') return <Page><p role="alert" className="rounded-md bg-warning-tint p-4 text-warning">Your browser does not let this site keep anything, so favorites cannot be saved. Allow site data for this site, or use another browser.</p></Page>
  if (problem) {
    return (
      <Page>
        <div role="alert" className="space-y-3 rounded-md bg-warning-tint p-4 text-warning">
          <p>The favorites in this browser cannot be read. They may come from a newer version of this site, so reload the page first. We have not changed them.</p>
          <button type="button" onClick={startOver} className="rounded-md border border-warning px-3 py-1.5 text-sm font-medium">Delete them and start again</button>
        </div>
      </Page>
    )
  }
  return (
    <div className="space-y-6">
      <FavoriteList listed={listed} />
      <p className="max-w-3xl text-muted">Favorites are kept in this browser only. If you clear its data, they are gone. Museums you saved come first when you choose museums for a <Link to="/trips" className="text-brand underline">trip</Link>.</p>
      <Backup />
    </div>
  )
}

const Page = ({ children }: { children: ReactNode }) => <div className="space-y-6"><h1 className="text-3xl font-bold text-ink">Favorites</h1>{children}</div>

function FavoriteList({ listed }: { /** The museums that the site has, when that is not known from the favorites themselves. */ listed?: Set<string> | null }) {
  const { favorites: saved, artworks } = useMembers()
  const favorites = listed ? saved.map((favorite) => ({ ...favorite, listed: listed.has(favorite.museum_id) })) : saved
  return (
    <Page>
      {artworks && artworks.length > 0 && <h2 className="text-xl font-semibold text-ink">Museums</h2>}
      {favorites.length === 0 ? (
        <p className="text-ink">Nothing saved yet. <Link to="/browse" className="text-brand underline">Browse museums</Link> and choose ♡ to save one.</p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
          {favorites.map((favorite) => (
            <li key={favorite.museum_id} className="flex items-center justify-between gap-4 px-4 py-3">
              {favorite.listed ? (
                <Link to={`/museums/${favorite.museum_id}`} className="min-w-0 font-medium text-brand hover:underline">{favorite.museum_name}</Link>
              ) : (
                <span className="min-w-0 text-ink">{favorite.museum_name} <span className="text-sm text-muted">(no longer listed)</span></span>
              )}
              <div className="flex shrink-0 items-center gap-1">
                {favorite.listed && <AddToTrip museum={favorite} compact />}
                <FavoriteButton museum={favorite} compact />
              </div>
            </li>
          ))}
        </ul>
      )}
      {artworks && artworks.length > 0 && (
        <>
          <h2 className="text-xl font-semibold text-ink">Artworks at the Art Institute of Chicago</h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-panel shadow-sm">
            {artworks.map(({ artwork_id: id, title, artist }) => (
              <li key={id} className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="min-w-0">
                  <Link to={`/art-institute/${id}`} className="font-medium text-brand hover:underline">{title}</Link>
                  {artist && <span className="block text-sm text-muted">{artist}</span>}
                </span>
                <ArtworkFavoriteButton artwork={{ id, title, artist_title: artist }} compact />
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  )
}

export function AccountPage() {
  const { member, signOut, deleteAccount } = useMembers()
  const [changed, setChanged] = useState(0)

  return (
    <div className="space-y-6">
      <Card title="Account">
        <p className="mb-4 text-ink">
          {[member?.firstName, member?.lastName].filter(Boolean).join(' ')}
          <br />
          <span className="break-all text-muted">{member?.email}</span>
        </p>
        <MemberForm submit="Sign out" action={signOut}>{null}</MemberForm>
      </Card>

      <section className="mx-auto max-w-lg rounded-lg border border-line bg-panel p-6 shadow-sm md:p-8">
        <h2 className="mb-4 text-lg font-semibold text-ink">Change password</h2>
        {changed > 0 && <p role="status" className="mb-4 rounded-md bg-success-tint p-3 text-sm text-success">Your password was changed. Other devices are signed out.</p>}
        {/* A new key empties the fields after a change. */}
        <MemberForm
          key={changed}
          submit="Change password"
          action={async (field) => {
            await memberApi.changePassword(field('currentPassword'), field('newPassword'))
            setChanged((n) => n + 1)
          }}
        >
          <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
          <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} hint={PASSWORD_RULE} required />
        </MemberForm>
      </section>

      <section className="mx-auto max-w-lg rounded-lg border border-danger/30 bg-panel p-6 shadow-sm md:p-8">
        <h2 className="mb-2 text-lg font-semibold text-ink">Delete account</h2>
        <p className="mb-4 text-sm text-muted">This deletes your account with all your favorites, trips, notes and visits. It cannot be undone.</p>
        <MemberForm
          submit="Delete my account"
          danger
          action={(field) => deleteAccount(field('password'))}
        >
          <TextField label="Your password" name="password" type="password" autoComplete="current-password" required />
        </MemberForm>
      </section>
    </div>
  )
}
