import type { Kind, Note } from '../trips/notes'
import type { Visit } from '../trips/visits'

// Accounts, favorites, trips, notes and visits live in ApiSpark. Its contract is .knowledge/system/contracts/museumspark-members.yaml there.
const SERVER = import.meta.env.VITE_API_BASE_URL ?? 'https://makeboldspark.com'
const ROOT = '/api/members/museumspark'

export type Member = { id: string; email: string; firstName: string; lastName: string | null; createdAt: string }

/** `listed` is false when MuseumSpark no longer has the museum; the name is then the one it had when it was saved. */
export type Favorite = { museum_id: string; museum_name: string; listed: boolean; saved_at: string }

/** An artwork of the Art Institute of Chicago, with its title and artist when it was saved. */
export type FavoriteArtwork = { artwork_id: number; title: string; artist: string | null; saved_at: string }

/** A trip in an account. `format` says how to read it. */
export type PlanTrip = {
  id: string; version: number; format: number; name: string; start_date: string | null; start_town: string; days: { night_town: string }[]; note: string
  stops: { type: string; museum_id: string; museum_name: string; day: number; minutes: number | null }[]; done: string[]; updated_at: string
}
export type PlanNote = { id: string; version: number; museum_id: string; museum_name: string; kind: Kind; text: string }
export type PlanVisit = { museum_id: string; museum_name: string; visited_on: string | null; saved_at: string }
/** An older server has no visits. */
export type Plan = { trips: PlanTrip[]; notes: PlanNote[]; cards: string[]; visits?: PlanVisit[] }
/** `saved` is false when the version was old. `now` is how it is in the account. */
export type PlanAnswer<T> = { saved: boolean; now: T }

export type ChatMessage = { role: 'user' | 'assistant'; content: string }

export type AccountRequest = { email: string; password: string; firstName: string; lastName: string; acceptPrivacy: boolean }

/** A refusal or failure. The message can be shown to the visitor. */
export class MemberError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function send(path: string, method = 'GET', body?: object, also?: number): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`${SERVER}${ROOT}${path}`, {
      method,
      credentials: 'include', // the session cookie
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new MemberError(0, 'Accounts cannot be reached right now. Please try again later.')
  }
  if (response.ok || response.status === also) return response
  const refusal = (await response.json().catch(() => null)) as { message?: unknown } | null
  const fallback = response.status === 401 ? 'Please sign in again.' : 'Something went wrong. Please try again.'
  throw new MemberError(response.status, typeof refusal?.message === 'string' ? refusal.message : fallback)
}

async function read<T>(path: string, method?: string, body?: object): Promise<T> {
  return (await (await send(path, method, body)).json()) as T
}

/** Saves a new version of something. The answer 409 has the newest one. */
async function saveVersion<T>(path: string, body: object): Promise<PlanAnswer<T>> {
  const response = await send(path, 'PUT', body, 409)
  return { saved: response.ok, now: (await response.json()) as T }
}

const visited = ({ museum_name, date }: Visit) => ({ museum_name, visited_on: date || null })
const visit = (museumId: string) => `/plan/visits/${encodeURIComponent(museumId)}`
const favorite = (museumId: string) => `/favorites/${encodeURIComponent(museumId)}`

export const memberApi = {
  requestAccount: (request: AccountRequest) => send('/auth/register', 'POST', request),
  signIn: (email: string, password: string) => read<Member>('/auth/login', 'POST', { email, password }),
  signOut: () => send('/auth/logout', 'POST'),
  resetPassword: (email: string, code: string, newPassword: string) => send('/auth/reset', 'POST', { email, code, newPassword }),
  currentMember: () => read<Member>('/auth/user'),
  changePassword: (currentPassword: string, newPassword: string) => send('/account/password', 'POST', { currentPassword, newPassword }),
  deleteAccount: (password: string) => send('/account/delete', 'POST', { password }),
  favorites: () => read<Favorite[]>('/favorites'),
  addFavorite: (museumId: string) => send(favorite(museumId), 'PUT'),
  removeFavorite: (museumId: string) => send(favorite(museumId), 'DELETE'),
  plan: () => read<Plan>('/plan'),
  saveTrip: (id: string, trip: object) => saveVersion<PlanTrip>(`/plan/trips/${id}`, trip),
  removeTrip: (id: string) => send(`/plan/trips/${id}`, 'DELETE'),
  addNotes: (notes: Note[]) => read<PlanNote[]>('/plan/notes', 'POST', { notes }),
  saveNote: (id: string, note: object) => saveVersion<PlanNote>(`/plan/notes/${id}`, note),
  removeNote: (id: string) => send(`/plan/notes/${id}`, 'DELETE'),
  saveCards: (cards: string[]) => send('/plan/cards', 'PUT', { cards }),
  addVisits: (visits: Visit[]) => read<PlanVisit[]>('/plan/visits', 'POST', { visits: visits.map((visit) => ({ ...visited(visit), museum_id: visit.museum_id, saved_at: visit.saved_at })) }),
  saveVisit: (saved: Visit) => read<PlanVisit>(visit(saved.museum_id), 'PUT', visited(saved)),
  removeVisit: (museumId: string) => send(visit(museumId), 'DELETE'),
  artworks: () => read<FavoriteArtwork[]>('/art/favorites'),
  addArtwork: (id: number) => send(`/art/favorites/${id}`, 'PUT'),
  removeArtwork: (id: number) => send(`/art/favorites/${id}`, 'DELETE'),
  askAboutArtwork: (id: number, guide: string, messages: ChatMessage[]) => read<{ reply: string }>(`/art/${id}/chat`, 'POST', { guide, messages }),
}
