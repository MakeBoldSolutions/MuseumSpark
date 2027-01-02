import { memberApi, MemberError } from '../members/api'
import { noteBody, tripBody, type Account } from './account'
import type { Stored } from './context'
import { doneIn, noteCount, type Note, type Notes } from './notes'
import { tripCount, type Saved, type Trip } from './trips'
import { visitCount, type Visits } from './visits'

type Browser = { trips: Stored<Saved>; notes: Stored<Notes>; /** Null when the account does not keep them. */ visits: Stored<Visits> | null }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Names a visit in the list of what stays in the browser. */
export const visitKey = (museumId: string) => `visit/${museumId}`

/**
 * Moves what is in the browser to the account. Each part leaves the browser only after the account has it, and only as it was sent. What is in the
 * account already with the same ID stays there as it is. Gives the message for the visitor, and the IDs that must stay in the browser.
 */
export async function moveToAccount({ trips, notes, visits }: Browser, account: Account): Promise<{ text: string; stay: string[]; signedOut: boolean }> {
  const { saved } = trips
  const stay: string[] = []
  const moved = { trips: 0, notes: 0, visits: 0 }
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
    // The first one saved goes first, because the account shows the newest first.
    const mine = [...(visits?.saved.visits ?? [])].reverse()
    for (let at = 0; at < mine.length; at += 100) {
      const batch = mine.slice(at, at + 100)
      const answer = await memberApi.addVisits(batch)
      // A visit without a date says nothing more than the one in the account.
      const kept = batch.filter(({ museum_id, date }) => answer.some((now) => now.museum_id === museum_id && (!date || now.visited_on === date)))
      visits?.update((now) => ({ ...now, visits: now.visits.filter((other) => !kept.some((visit) => same(visit, other))) }))
      moved.visits += kept.length
      stay.push(...batch.filter((visit) => !kept.includes(visit)).map(({ museum_id }) => visitKey(museum_id)))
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
  const count = [moved.trips && tripCount(moved.trips), moved.notes && noteCount(moved.notes), moved.visits && visitCount(moved.visits)].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')
  return {
    stay, signedOut,
    text: [
      count ? `${count} moved to your account.` : problem || stay.length ? 'Nothing was moved.' : 'Your membership cards are in your account.',
      stay.length > 0 && `${stay.length} ${stay.length === 1 ? 'is' : 'are'} in your account already with other content, so the version in this browser stays here.`,
      problem && `${problem} The rest is still in this browser.`,
    ].filter(Boolean).join(' '),
  }
}
