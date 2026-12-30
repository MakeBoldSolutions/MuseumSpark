// The public API of the Art Institute of Chicago (https://api.artic.edu/docs), read from the visitor's browser.
const API = 'https://api.artic.edu/api/v1/artworks'
const IMAGES = 'https://www.artic.edu/iiif/2'

export const ART_INSTITUTE = 'usa-il-unknown-art-institute-of-chicago'
export const PAGE_SIZE = 24
/** The API gives no results past this one. */
const LAST_RESULT = 10_000

export type ArtworkSummary = {
  id: number
  title: string
  artist_title: string | null
  date_display: string | null
  image_id: string | null
  is_on_view: boolean
  thumbnail: { alt_text: string | null } | null
}

export type Artwork = ArtworkSummary & {
  artist_display: string | null
  medium_display: string | null
  dimensions: string | null
  credit_line: string | null
  description: string | null
  short_description: string | null
  gallery_title: string | null
  style_title: string | null
  artwork_type_title: string | null
  place_of_origin: string | null
  copyright_notice: string | null
}

export type ArtFilters = { q?: string; type?: string; style?: string; artist?: string; onView?: boolean; page?: number }

const SUMMARY = ['id', 'title', 'artist_title', 'date_display', 'image_id', 'is_on_view', 'thumbnail']
const DETAILS = [...SUMMARY, 'artist_display', 'medium_display', 'dimensions', 'credit_line', 'description', 'short_description',
  'gallery_title', 'style_title', 'artwork_type_title', 'place_of_origin', 'copyright_notice']

async function read<T>(url: string): Promise<T | null> {
  const response = await fetch(url)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`The Art Institute answered ${response.status}`)
  return (await response.json()) as T
}

/** One page of artworks that have a picture. Without words the museum's best-known works come first. */
export async function searchArtworks({ q, type, style, artist, onView, page = 1 }: ArtFilters): Promise<{ artworks: ArtworkSummary[]; total: number; pages: number }> {
  const filter: object[] = [{ exists: { field: 'image_id' } }]
  if (type) filter.push({ term: { 'artwork_type_title.keyword': type } })
  if (style) filter.push({ term: { 'style_title.keyword': style } })
  if (artist) filter.push({ term: { 'artist_title.keyword': artist } })
  if (onView) filter.push({ term: { is_on_view: true } })
  const params = { ...(q && { q }), page, limit: PAGE_SIZE, fields: SUMMARY, query: { bool: { filter } } }
  const answer = await read<{ data: ArtworkSummary[]; pagination: { total: number } }>(`${API}/search?params=${encodeURIComponent(JSON.stringify(params))}`)
  const total = answer?.pagination.total ?? 0
  return { artworks: answer?.data ?? [], total, pages: Math.floor(Math.min(total + PAGE_SIZE - 1, LAST_RESULT) / PAGE_SIZE) }
}

/** Artworks by ID, in the order asked for. One that the museum no longer lists is left out. */
export async function loadArtworks(ids: number[]): Promise<ArtworkSummary[]> {
  const answer = await read<{ data: ArtworkSummary[] }>(`${API}?ids=${ids.join(',')}&limit=${ids.length}&fields=${SUMMARY.join(',')}`)
  const found = new Map(answer?.data.map((artwork) => [artwork.id, artwork]))
  return ids.flatMap((id) => found.get(id) ?? [])
}

/** One artwork, or null if the museum does not list it. */
export async function loadArtwork(id: string): Promise<Artwork | null> {
  if (!/^[1-9]\d{0,8}$/.test(id)) return null
  return (await read<{ data: Artwork }>(`${API}/${id}?fields=${DETAILS.join(',')}`))?.data ?? null
}

/** The museum asks for these widths, which it keeps ready. */
export const imageUrl = (imageId: string, width: 400 | 843) => `${IMAGES}/${encodeURIComponent(imageId)}/full/${width},/0/default.jpg`

/** The museum writes descriptions in HTML. Only their text is used, so nothing in them can run here. */
export function paragraphs(html: string): string[] {
  const body = new DOMParser().parseFromString(html, 'text/html').body
  const blocks = [...body.querySelectorAll('p, li')]
  return (blocks.length ? blocks : [body]).map((block) => block.textContent?.trim() ?? '').filter(Boolean)
}
