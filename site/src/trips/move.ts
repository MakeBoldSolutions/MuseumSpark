import { memberApi, MemberError } from '../members/api'
import { noteBody, tripBody, type Account } from './account'
import type { Stored } from './context'
import { doneIn, noteCount, type Note, type Notes } from './notes'
import { tripCount, type Saved, type Trip } from './trips'

type Browser = { trips: Stored<Saved>; notes: Stored<Notes> }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Moves what is in the browser to the account. Each part leaves the browser only after the account has it, and only as it was sent. What is in the
 * account already with the same ID stays there as it is. Gives the message for the visitor, and the IDs that must stay in the browser.
 */
export async function moveToAccount({ trips, notes }: Browser, account: Account): Promise<{ text: string; stay: string[]; signedOut: boolean }> {
  const { saved } = trips
  const stay: string[] = []
  const moved = { trips: 0, notes: 0 }
  let problem = ''
  let signedOut = false
  const settle = (kept: Note[]) => {
    const sent = new Map(kept.map((note) => [note.id, note]))
    notes.update((now) => ({ ...now, notes: now.notes.filter((other) => !same(other, sent.get(other.id))) }))
  }
  const settleTrip = (trip: Trip, done: string[]) => {
    let gone = false
    trips.update((now) => { gone = now.trips.some((other) => same(other, trip)); return gone ? { ...now, trips: now.trips.filter((other) => other.id !== trip.id) } : now })
    if (gone && done.length) notes.update((now) => { const rest = { ...now.done }; delete rest[trip.id]; return { ...now, done: rest } })
  }
  try {
    for (let at = 0; at < notes.saved.notes.length; at += 100) {
      const batch = notes.saved.notes.slice(at, at + 100)
      const answer = await memberApi.addNotes(batch)
      const kept = batch.filter((note) => { const now = answer.find(({ id }) => id === note.id); return now && same(noteBody(now), noteBody(note)) })
      settle(kept)
      moved.notes += kept.length
      stay.push(...batch.filter((note) => !kept.includes(note)).map(({ id }) => id))
    }
    // The last one first, because the account shows the newest first.
    for (const trip of [...saved.trips].reverse()) {
      const done = doneIn(notes.saved, trip.id)
      try {
        const { saved: kept } = await memberApi.saveTrip(trip.id, tripBody(trip, done))
        if (kept) { settleTrip(trip, done); moved.trips++ } else stay.push(trip.id)
      } catch (error) {
        // One trip that is refused does not stop the others.
        if (!(error instanceof MemberError) || error.status !== 400) throw error
        problem = error.message
      }
    }
    if (saved.cards.length) {
      const { cards } = await memberApi.plan()
      await memberApi.saveCards([...new Set([...cards, ...saved.cards])])
      trips.update((now) => ({ ...now, cards: now.cards.filter((card) => !saved.cards.includes(card)) }))
    }
  } catch (error) {
    signedOut = error instanceof MemberError && error.status === 401
    problem = signedOut ? 'You were signed out.' : error instanceof Error ? error.message : 'Something went wrong.'
  }
  if (!signedOut) await account.refresh()
  const count = [moved.trips && tripCount(moved.trips), moved.notes && noteCount(moved.notes)].filter(Boolean).join(' and ')
  return {
    stay, signedOut,
    text: [
      count ? `${count} moved to your account.` : problem || stay.length ? 'Nothing was moved.' : 'Your membership cards are in your account.',
      stay.length > 0 && `${stay.length} ${stay.length === 1 ? 'is' : 'are'} in your account already with other content, so the version in this browser stays here.`,
      problem && `${problem} The rest is still in this browser.`,
    ].filter(Boolean).join(' '),
  }
}
