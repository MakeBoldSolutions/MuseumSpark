import type { Note } from './notes'

/** A note that is not saved yet. It is kept for this tab only, so leaving the page does not lose it. */
export type Draft = Pick<Note, 'kind' | 'text'>
const keyOf = (id: string) => `museumspark.draft.${id}`

export function readDraft(id: string): Draft | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(keyOf(id)) ?? 'null') as Draft | null
    return value && typeof value.text === 'string' && value.text.trim() && typeof value.kind === 'string' ? value : null
  } catch {
    return null
  }
}

/** Removes every draft of this tab. */
export function forgetDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(keyOf(''))) sessionStorage.removeItem(key)
  } catch {
    // The browser keeps nothing.
  }
}

/** An empty draft is removed. */
export function keepDraft(id: string, draft: Draft | null) {
  try {
    if (draft?.text.trim()) sessionStorage.setItem(keyOf(id), JSON.stringify(draft))
    else sessionStorage.removeItem(keyOf(id))
  } catch {
    // The browser keeps nothing. The text is still in its field.
  }
}
