import { Link } from 'react-router-dom'
import { ArtworkFavoriteButton } from '../members/FavoriteButton'
import { imageUrl, type ArtworkSummary } from './api'

export default function ArtworkGrid({ artworks }: { artworks: ArtworkSummary[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {artworks.map((artwork) => (
        <li key={artwork.id} className="flex flex-col overflow-hidden rounded-lg border border-line bg-panel shadow-sm">
          <Link to={`/art-institute/${artwork.id}`} className="block" tabIndex={-1} aria-hidden="true">
            {artwork.image_id
              ? <img src={imageUrl(artwork.image_id, 400)} alt="" loading="lazy" className="aspect-square w-full bg-soft object-cover" />
              : <span className="flex aspect-square w-full items-center justify-center bg-soft text-sm text-muted">No picture</span>}
          </Link>
          <div className="flex flex-1 items-start justify-between gap-1 p-3">
            <div className="min-w-0 text-sm">
              <Link to={`/art-institute/${artwork.id}`} className="line-clamp-2 font-medium text-brand hover:underline">{artwork.title}</Link>
              <span className="line-clamp-2 text-muted">{[artwork.artist_title, artwork.date_display].filter(Boolean).join(', ')}</span>
              {artwork.is_on_view && <span className="mt-1 inline-block rounded-full bg-success-tint px-2 py-0.5 text-xs font-medium text-success">On view</span>}
            </div>
            <ArtworkFavoriteButton artwork={artwork} compact />
          </div>
        </li>
      ))}
    </ul>
  )
}
