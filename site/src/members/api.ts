// Accounts and favorites live in ApiSpark. Its contract is .knowledge/system/contracts/museumspark-members.yaml there.
const SERVER = import.meta.env.VITE_API_BASE_URL ?? 'https://makeboldspark.com'
const ROOT = '/api/members/museumspark'

export type Member = { id: string; email: string; firstName: string; lastName: string | null; createdAt: string }

/** `listed` is false when MuseumSpark no longer has the museum; the name is then the one it had when it was saved. */
export type Favorite = { museum_id: string; museum_name: string; listed: boolean; saved_at: string }

/** An artwork of the Art Institute of Chicago, with its title and artist when it was saved. */
export type FavoriteArtwork = { artwork_id: number; title: string; artist: string | null; saved_at: string }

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

async function send(path: string, method = 'GET', body?: object): Promise<Response> {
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
  if (response.ok) return response
  const refusal = (await response.json().catch(() => null)) as { message?: unknown } | null
  const fallback = response.status === 401 ? 'Please sign in again.' : 'Something went wrong. Please try again.'
  throw new MemberError(response.status, typeof refusal?.message === 'string' ? refusal.message : fallback)
}

async function read<T>(path: string, method?: string, body?: object): Promise<T> {
  return (await (await send(path, method, body)).json()) as T
}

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
  artworks: () => read<FavoriteArtwork[]>('/art/favorites'),
  addArtwork: (id: number) => send(`/art/favorites/${id}`, 'PUT'),
  removeArtwork: (id: number) => send(`/art/favorites/${id}`, 'DELETE'),
  askAboutArtwork: (id: number, guide: string, messages: ChatMessage[]) => read<{ reply: string }>(`/art/${id}/chat`, 'POST', { guide, messages }),
}
