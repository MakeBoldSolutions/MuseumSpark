import type { MuseumArt } from '../lib/types'

const wikidata = (id: string) => `https://www.wikidata.org/wiki/${id}`

export default function MuseumArtists({ art }: { art: MuseumArt }) {
  const more = art.artist_count - art.artists.length
  return (
    <>
      <ul className="divide-y divide-line">
        {art.artists.map((artist) => (
          <li key={artist.id} className="py-3 first:pt-0">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-medium text-ink">{artist.name}</span>
              <span className="shrink-0 text-sm text-muted">
                {artist.paintings} {artist.paintings === 1 ? 'painting' : 'paintings'}
              </span>
            </div>
            {artist.notable.length > 0 && (
              <p className="mt-1 text-sm text-muted">
                {artist.notable.slice(0, 3).map((work, index) => (
                  <span key={work.id}>
                    {index > 0 && ' · '}
                    <a href={wikidata(work.id)} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                      {work.title}
                    </a>
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
        {more > 0 && `And ${more} more ${more === 1 ? 'artist' : 'artists'}. `}
        {art.shared && 'Some of these works belong to a collection shown at more than one museum. '}
        Paintings the museum owns, according to{' '}
        <a href="https://www.wikidata.org/" target="_blank" rel="noreferrer" className="text-brand hover:underline">
          {art.source}
        </a>{' '}
        on {art.retrieved_on}. The list may be incomplete, and a work may not be on display.
      </p>
    </>
  )
}
