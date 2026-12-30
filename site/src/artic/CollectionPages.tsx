import type { FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { External } from '../components/PageParts'
import { ART_INSTITUTE, loadArtworks, searchArtworks } from './api'
import ArtworkGrid from './ArtworkGrid'
import { PICKS } from './picks'
import { useLoaded } from './useLoaded'

const TYPES = ['Painting', 'Drawing and Watercolor', 'Print', 'Photograph', 'Sculpture', 'Textile', 'Ceramics', 'Glass', 'Metalwork',
  'Furniture', 'Architectural Drawing', 'Costume and Accessories', 'Miniature Painting', 'Arms', 'Armor']
const STYLES = ['Impressionism', 'Post-Impressionism', 'Modernism', 'Cubism', 'Surrealism', 'Pop Art', 'Renaissance', 'Baroque', 'Rococo', 'Realism',
  'Art Nouveau', 'Art Deco', 'Arts and Crafts Movement', 'Folk Art', 'Japanese (culture or style)', 'Chinese (culture or style)']

const field = 'w-full rounded-md border border-line bg-panel px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

function Trouble({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-line bg-panel p-6 text-center text-ink">
      <p>The Art Institute cannot be reached right now.</p>
      <button type="button" onClick={retry} className="mt-4 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Try again</button>
    </div>
  )
}

/** Browse and search the collection. The address holds the search, so it can be shared and Back works. */
export function CollectionPage() {
  const [params, setParams] = useSearchParams()
  const [q, type, style, artist] = ['q', 'type', 'style', 'artist'].map((name) => params.get(name) ?? '')
  const onView = params.get('onview') === '1'
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)
  const { value, failed, loading, retry } = useLoaded(params.toString(), () => searchArtworks({ q, type, style, artist, onView, page }))
  const started = [q, type, style, artist].some(Boolean) || onView || page > 1

  function change(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    next.delete('page')
    for (const [name, to] of Object.entries(changes)) {
      if (to) next.set(name, to)
      else next.delete(name)
    }
    setParams(next)
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    change({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim() })
  }
  const goTo = (to: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(to))
    return `?${next}`
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold text-ink">Explore the Art Institute of Chicago</h1>
        <p className="mt-2 max-w-3xl text-muted">
          Search the museum’s online collection, see what is on view now, and save what you like before you go.{' '}
          <Link to={`/museums/${ART_INSTITUTE}`} className="text-brand hover:underline">About the museum</Link>
        </p>
      </header>

      <section aria-label="Search the collection" className="space-y-4 rounded-lg border border-line bg-panel p-4 shadow-sm">
        <form onSubmit={search} className="flex gap-2" role="search">
          <input key={q} name="q" type="search" defaultValue={q} maxLength={200} aria-label="Search for a title, artist or subject" placeholder="Title, artist or subject" className={field} />
          <button type="submit" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep">Search</button>
        </form>
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <Choice label="Kind of art" all="All kinds" value={type} options={TYPES} choose={(to) => change({ type: to })} />
          <Choice label="Style" all="All styles" value={style} options={STYLES} choose={(to) => change({ style: to })} />
          <label className="flex items-center gap-2 py-2 text-sm font-medium text-ink">
            <input type="checkbox" checked={onView} onChange={(event) => change({ onview: event.target.checked ? '1' : '' })} className="h-4 w-4 accent-brand" />
            On view now
          </label>
        </div>
        {artist && (
          <button type="button" onClick={() => change({ artist: '' })} aria-label={`Remove artist: ${artist}`} className="rounded-full bg-tint px-3 py-1 text-sm font-medium text-brand">
            Artist: {artist} ×
          </button>
        )}
      </section>

      {!started && (
        <section aria-labelledby="picks">
          <h2 id="picks" className="mb-3 text-xl font-semibold text-ink">Our picks</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {PICKS.map(({ slug, name, about, artworks }) => (
              <li key={slug} className="rounded-lg border border-line bg-panel p-4 shadow-sm">
                <Link to={`/art-institute/picks/${slug}`} className="font-semibold text-brand hover:underline">{name}</Link>
                <p className="mt-1 text-sm text-muted">{about} {artworks.length} works.</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="works" className="space-y-4">
        <h2 id="works" className="text-xl font-semibold text-ink">{started ? 'Results' : 'Best-known works'}</h2>
        <p role="status" className="text-sm text-muted">
          {loading ? 'Loading…' : value && (value.total === 0 ? 'Nothing found. Try fewer words or filters.' : `${value.total.toLocaleString('en-US')} works with a picture`)}
        </p>
        {failed && <Trouble retry={retry} />}
        {value && <ArtworkGrid artworks={value.artworks} />}
        {value && value.pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-between text-sm font-medium text-brand">
            {page > 1 ? <Link to={goTo(page - 1)} className="hover:underline">← Previous</Link> : <span />}
            <span className="text-muted">Page {page.toLocaleString('en-US')} of {value.pages.toLocaleString('en-US')}</span>
            {page < value.pages ? <Link to={goTo(page + 1)} className="hover:underline">Next →</Link> : <span />}
          </nav>
        )}
      </section>
      <Source />
    </div>
  )
}

function Choice({ label, all, value, options, choose }: { label: string; all: string; value: string; options: string[]; choose: (to: string) => void }) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <select value={value} onChange={(event) => choose(event.target.value)} className={`${field} mt-1`}>
        <option value="">{all}</option>
        {(value && !options.includes(value) ? [value, ...options] : options).map((option) => <option key={option} value={option}>{option.replace(' (culture or style)', '')}</option>)}
      </select>
    </label>
  )
}

export function PicksPage() {
  const { slug } = useParams()
  const pick = PICKS.find((p) => p.slug === slug)
  const { value, failed, loading, retry } = useLoaded(slug ?? '', async () => (pick ? loadArtworks(pick.artworks) : []))
  return (
    <div className="space-y-6">
      <Link to="/art-institute" className="block text-sm text-brand hover:underline">← The collection</Link>
      <h1 className="text-3xl font-bold text-ink">{pick?.name ?? 'Collection not found'}</h1>
      {pick && <p className="text-muted">{pick.about}</p>}
      {pick && loading && <p role="status" className="text-muted">Loading…</p>}
      {failed && <Trouble retry={retry} />}
      {value && <ArtworkGrid artworks={value} />}
      {pick && <Source />}
    </div>
  )
}

export function Source() {
  return (
    <p className="text-xs text-muted">
      Facts and pictures come from the <External href="https://www.artic.edu/collection">Art Institute of Chicago</External>. This site is not part of the museum.
    </p>
  )
}
