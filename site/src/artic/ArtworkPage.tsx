import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { External } from '../components/PageParts'
import { ArtworkFavoriteButton } from '../members/FavoriteButton'
import { imageUrl, loadArtwork, paragraphs } from './api'
import ArtworkChat from './ArtworkChat'
import { Source } from './CollectionPages'
import { useLoaded } from './useLoaded'

const filtered = (name: string, value: string) => (
  <Link to={`/art-institute?${new URLSearchParams({ [name]: value })}`} className="text-brand hover:underline">{value}</Link>
)

export default function ArtworkPage() {
  const id = useParams().artworkId ?? ''
  const { value: artwork, failed, loading, retry } = useLoaded(id, () => loadArtwork(id))

  if (loading) return <p role="status" className="text-muted">Loading…</p>
  if (!artwork) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-line bg-panel p-6 text-center">
        <h1 className="mb-2 text-xl font-semibold text-ink">{failed ? 'This artwork could not be loaded' : 'Artwork not found'}</h1>
        <p className="text-sm text-muted">{failed ? 'The Art Institute cannot be reached right now.' : 'The museum does not list it, or the link is mistyped.'}</p>
        <div className="mt-6 flex justify-center gap-3">
          {failed && <button type="button" onClick={retry} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Try again</button>}
          <Link to="/art-institute" className="rounded-md px-4 py-2 text-sm font-medium text-ink ring-1 ring-line hover:bg-page">See the collection</Link>
        </div>
      </div>
    )
  }

  const text = paragraphs(artwork.description ?? artwork.short_description ?? '')
  const facts: [string, ReactNode][] = [
    ['Date', artwork.date_display],
    ['Where', artwork.is_on_view ? `On view${artwork.gallery_title ? `, ${artwork.gallery_title}` : ''}` : 'Not on view now'],
    ['Kind', artwork.artwork_type_title && filtered('type', artwork.artwork_type_title)],
    ['Style', artwork.style_title && filtered('style', artwork.style_title)],
    ['Made in', artwork.place_of_origin],
    ['Material', artwork.medium_display],
    ['Size', artwork.dimensions],
    ['Credit', artwork.credit_line],
  ]

  return (
    <div className="space-y-8">
      <Link to="/art-institute" className="block text-sm text-brand hover:underline">← The collection</Link>
      <div className="grid gap-8 lg:grid-cols-5">
        <figure className="lg:col-span-3">
          {artwork.image_id
            ? <img src={imageUrl(artwork.image_id, 843)} alt={artwork.thumbnail?.alt_text || artwork.title} className="mx-auto max-h-[80vh] rounded-lg bg-soft shadow-sm" />
            : <div className="flex h-64 items-center justify-center rounded-lg bg-soft text-muted">No picture</div>}
          {artwork.copyright_notice && <figcaption className="mt-2 text-xs text-muted">{artwork.copyright_notice}</figcaption>}
        </figure>
        <div className="space-y-5 lg:col-span-2">
          <div>
            <h1 className="text-3xl font-bold text-ink">{artwork.title}</h1>
            {artwork.artist_display && <p className="mt-2 whitespace-pre-line text-muted">{artwork.artist_display}</p>}
            {artwork.artist_title && <Link to={`/art-institute?${new URLSearchParams({ artist: artwork.artist_title })}`} className="mt-1 inline-block text-sm text-brand hover:underline">More by {artwork.artist_title}</Link>}
          </div>
          <ArtworkFavoriteButton artwork={artwork} />
          <dl className="space-y-2 text-sm">
            {facts.map(([name, value]) => value && (
              <div key={name} className="grid grid-cols-[5rem_1fr] gap-2">
                <dt className="text-muted">{name}</dt>
                <dd className="text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm"><External href={`https://www.artic.edu/artworks/${artwork.id}`}>See it on the museum’s site</External></p>
        </div>
      </div>
      {text.length > 0 && (
        <section aria-labelledby="about-work" className="max-w-3xl space-y-3 leading-relaxed text-ink">
          <h2 id="about-work" className="text-xl font-semibold">About this work</h2>
          {text.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          <p className="text-xs text-muted">Text: Art Institute of Chicago, <External href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</External>.</p>
        </section>
      )}
      <ArtworkChat key={artwork.id} artwork={artwork} />
      <Source />
    </div>
  )
}
