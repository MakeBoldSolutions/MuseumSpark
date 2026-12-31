import { useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { memberApi } from './api'
import { signInPath, useMembers } from './context'
import FavoriteButton, { ArtworkFavoriteButton } from './FavoriteButton'
import AddToTrip from '../trips/AddToTrip'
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

export function FavoritesPage() {
  const { favorites, artworks } = useMembers()
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-ink">Favorites</h1>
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
    </div>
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
        <p className="mb-4 text-sm text-muted">This deletes your account and all your favorites. It cannot be undone.</p>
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
