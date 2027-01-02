/**
 * The trips, notes, visits and membership cards of a signed-in member. A change shows at once and is then sent. Changes are functions, so they can be made
 * again on a newer version that another device saved. What was not saved stays on the page until it is saved or the member drops it.
 */
import { memberApi, MemberError, type Plan, type PlanNote, type PlanTrip, type PlanVisit } from '../members/api'
import type { Stored, TripNotice } from './context'
import { forgetDrafts } from './drafts'
import { NO_NOTES, readNotes, type Note, type Notes } from './notes'
import { forgetToday } from './running'
import { NOTHING, readSaved, readTrip, Refused, type Saved, type Trip } from './trips'
import { NO_VISITS, readVisits, visitOf, type Visit, type Visits } from './visits'

/** The only format of trips that this version can save. */
const FORMAT = 1
const COPY = 'museumspark.account-copy'
const CHOICES = 'museumspark.account-choices'
const WAIT = 400
const TRIES = 5

type Data = {
  saved: Saved; notes: Notes; visits: Visits
  /** By key. Without one, it is not in the account yet. */
  versions: Record<string, number>
}
type Change = (data: Data) => Data
type Item = { trip: Trip; done: string[]; note?: undefined } | { note: Note; trip?: undefined }

const FIELDS = { name: 'name', note: 'note', start: 'first day', town: 'starting point', text: 'text' }
type Field = keyof typeof FIELDS
/** Something that was changed in two places, where only the member can say which one is right. */
export type Choice = {
  id: string; key: string
  /** The trip, or the museum of the note. */
  name: string
  mine: string
} & ({ why: 'changed'; field: Field; label: string; theirs: string } | { why: 'deleted'; item: Item })

export type AccountState = Pick<Data, 'saved' | 'notes' | 'visits'> & {
  /** "copy": what was loaded before, to read while the account cannot be reached. "none": there is nothing of an account to show. */
  mode: 'none' | 'copy' | 'live'
  /** Why the last changes are not saved, or ''. */
  unsaved: string
  busy: boolean
  choices: Choice[]
  /** Trips that only a newer version of this site can read. */
  unknown: number
  /** False for a server that does not keep visits. */
  keepsVisits: boolean
}

const NONE: Data = { saved: NOTHING, notes: NO_NOTES, visits: NO_VISITS, versions: {} }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const tripKey = (id: string) => `trip/${id}`
const noteKey = (id: string) => `note/${id}`
const CARDS = 'cards'

// --- The form on the server ---

export const tripBody = ({ name, start, town, nights, note, stops }: Trip, done: string[], version = 0) => ({
  version, format: FORMAT, name, start_date: start || null, start_town: town, days: nights.map((night_town) => ({ night_town })), note, done,
  stops: stops.map(({ museum_id, museum_name, day, minutes }) => ({ type: 'museum', museum_id, museum_name, day, minutes })),
})
export const noteBody = ({ museum_id, museum_name, kind, text }: Note, version = 0) => ({ version, museum_id, museum_name, kind, text })

function readPlanTrip(value: PlanTrip): { trip: Trip; done: string[] } | null {
  if (value.format !== FORMAT || value.stops.some(({ type }) => type !== 'museum')) return null
  const { id, name, start_date, start_town: town, days, note, stops, done } = value
  const trip = readTrip({ id, name, start: start_date ?? '', days: days.length, town, nights: days.map(({ night_town }) => night_town), note, stops })
  return trip && { trip, done }
}
const readPlanNote = ({ id, museum_id, museum_name, kind, text }: PlanNote): Note => ({ id, museum_id, museum_name, kind, text })
const readPlanVisit = ({ museum_id, museum_name, visited_on, saved_at }: PlanVisit): Visit => ({ museum_id, museum_name, date: visited_on ?? '', saved_at })

function dataOf({ trips, notes, cards, visits = [] }: Plan): { data: Data; unknown: number } {
  const read = trips.flatMap((trip) => { const known = readPlanTrip(trip); return known ? [{ ...known, version: trip.version }] : [] })
  return {
    unknown: trips.length - read.length,
    data: {
      saved: { version: 2, cards, trips: read.map(({ trip }) => trip) },
      notes: { version: 1, notes: notes.map(readPlanNote), done: Object.fromEntries(read.filter(({ done }) => done.length).map(({ trip, done }) => [trip.id, done])) },
      visits: { version: 1, visits: visits.map(readPlanVisit) },
      versions: Object.fromEntries([...read.map(({ trip, version }) => [tripKey(trip.id), version]), ...notes.map(({ id, version }) => [noteKey(id), version])]),
    },
  }
}

// --- Items ---

function itemOf({ saved, notes }: Data, key: string): Item | null {
  const id = key.slice(5)
  if (key.startsWith('note/')) {
    const note = notes.notes.find((other) => other.id === id)
    return note ? { note } : null
  }
  const trip = saved.trips.find((other) => other.id === id)
  return trip ? { trip, done: notes.done[id] ?? [] } : null
}

const put = <T extends { id: string }>(list: T[], item: T, first: boolean) =>
  (list.some(({ id }) => id === item.id) ? list.map((other) => (other.id === item.id ? item : other)) : first ? [item, ...list] : [...list, item])

/** The same data with one item as given. What is done in a deleted trip stays, for when the deletion is taken back. */
function withItem(data: Data, key: string, item: Item | null, version?: number): Data {
  const id = key.slice(5)
  const versions = { ...data.versions }
  if (version) versions[key] = version
  else if (!item) delete versions[key]
  const { saved, notes, visits } = data
  if (!item) {
    return { visits, versions, saved: { ...saved, trips: saved.trips.filter((trip) => tripKey(trip.id) !== key) }, notes: { ...notes, notes: notes.notes.filter((note) => noteKey(note.id) !== key) } }
  }
  if (item.note) return { visits, versions, saved, notes: { ...notes, notes: put(notes.notes, item.note, false) } }
  return { visits, versions, saved: { ...saved, trips: put(saved.trips, item.trip, true) }, notes: { ...notes, done: { ...notes.done, [id]: item.done } } }
}

const keysOf = ({ saved, notes }: Data) => [...notes.notes.map(({ id }) => noteKey(id)), ...saved.trips.map(({ id }) => tripKey(id)).reverse()]

/** What is different, in the order to send it: notes before the trips that tick them, and new trips from the last to the first, because the server puts the newest first. */
function differences(from: Data, to: Data): string[] {
  const [before, after] = [new Set(keysOf(from)), new Set(keysOf(to))]
  const [was, is] = [index(from), index(to)]
  return [
    ...[...after].filter((key) => !before.has(key) || !same(was(key), is(key))),
    ...[...before].filter((key) => !after.has(key)),
    ...(same(from.saved.cards, to.saved.cards) ? [] : [CARDS]),
  ]
}
function index({ saved, notes }: Data) {
  const items = new Map<string, Item>([
    ...notes.notes.map((note): [string, Item] => [noteKey(note.id), { note }]),
    ...saved.trips.map((trip): [string, Item] => [tripKey(trip.id), { trip, done: notes.done[trip.id] ?? [] }]),
  ])
  return (key: string) => items.get(key)
}

/** The museums whose visit is different. */
function visitDifferences({ visits: from }: Data, { visits: to }: Data): string[] {
  const dates = ({ visits }: Visits) => new Map(visits.map(({ museum_id, date }) => [museum_id, date]))
  const [was, is] = [dates(from), dates(to)]
  return [...new Set([...was.keys(), ...is.keys()])].filter((id) => was.get(id) !== is.get(id))
}
function withVisit(data: Data, id: string, visit?: Visit): Data {
  const others = data.visits.visits.filter(({ museum_id }) => museum_id !== id)
  return { ...data, visits: { version: 1, visits: visit ? [visit, ...others] : others } }
}

/** Makes the changes one after the other. One that cannot be made any more is left out. */
function make(data: Data, changes: Change[], refused: (message: string) => void = () => undefined): Data {
  return changes.reduce((now, change) => {
    try {
      return change(now)
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      refused(error.message)
      return now
    }
  }, data)
}

const valueOf = (item: Item | null | undefined, field: Field): string | undefined =>
  (item?.trip ? (field === 'text' ? undefined : item.trip[field]) : field === 'text' ? item?.note?.text : undefined)
const withValue = (item: Item, field: Field, value: string): Item =>
  (item.trip ? { ...item, trip: { ...item.trip, [field]: value } } : { note: { ...item.note, text: value } })
const nameOf = (item: Item) => (item.trip ? item.trip.name : item.note.museum_name)

// --- The copy for reading without a signal ---

function readCopy(): Omit<Data, 'versions'> | null {
  try {
    const value = JSON.parse(localStorage.getItem(COPY) ?? 'null') as { saved?: unknown; notes?: unknown; visits?: unknown } | null
    if (!value) return null
    const [saved, notes] = [readSaved(JSON.stringify(value.saved ?? 0)), readNotes(JSON.stringify(value.notes ?? 0))]
    return saved && notes ? { saved, notes, visits: readVisits(value.visits) ?? NO_VISITS } : null
  } catch {
    return null
  }
}

function keepCopy({ saved, notes, visits }: Data) {
  try {
    if (saved.trips.length || notes.notes.length || visits.visits.length) localStorage.setItem(COPY, JSON.stringify({ saved, notes, visits }))
    else localStorage.removeItem(COPY)
  } catch {
    // Full or blocked. An older copy would be wrong.
    forgetCopy()
  }
}

function forgetCopy() {
  try { localStorage.removeItem(COPY) } catch { /* Then nothing was kept either */ }
}

function readChoices(member: string): Choice[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(CHOICES) ?? 'null') as { member: string; choices: Choice[] } | null
    return value?.member === member && Array.isArray(value.choices) ? value.choices : []
  } catch {
    return []
  }
}

// --- The account ---

export class Account {
  private member = ''
  private base = NONE
  /** Changes that are being saved, and what they make of `base`. */
  private batch: Change[] = []
  private goal: Data | null = null
  /** Changes that come after those. */
  private queue: Change[] = []
  private running = false
  private timer = 0
  private loaded = 0
  /** Raised when the account is closed, so an answer to an older request is dropped. */
  private session = 0
  private readonly listeners = new Set<() => void>()
  private state: AccountState = { mode: 'none', saved: NOTHING, notes: NO_NOTES, visits: NO_VISITS, unsaved: '', busy: false, choices: [], unknown: 0, keepsVisits: true }
  /** A refresh was asked for while something was being saved. */
  private stale = false
  private say: (notice: TripNotice) => void = () => undefined
  private signedOut: () => void = () => undefined

  /** `say` tells the visitor something. `signedOut` is for when the server no longer knows who this is. */
  listen(say: (notice: TripNotice) => void, signedOut: () => void) {
    this.say = say
    this.signedOut = signedOut
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  readonly getState = () => this.state

  private show(change: Partial<AccountState> = {}) {
    const { saved, notes, visits } = make(this.goal ?? this.base, this.queue)
    this.state = { ...this.state, saved, notes, visits, busy: this.waiting, ...change }
    this.listeners.forEach((listener) => listener())
  }

  /** Whether something is not saved yet. */
  get waiting() { return Boolean(this.goal || this.queue.length) }

  /** Shows what was loaded before. Nothing can be changed. */
  openCopy() {
    if (this.state.mode === 'copy' || this.waiting) return
    const copy = readCopy()
    if (!copy) { this.hide(); return }
    this.base = { ...copy, versions: {} }
    this.show({ mode: 'copy', keepsVisits: true })
  }

  open(member: string, plan: Plan) {
    if (this.member === member && this.waiting) {
      // The member signed in again. What was not saved goes first.
      this.show({ mode: 'live' })
      void this.save()
      return
    }
    if (this.member !== member) this.reset()
    this.member = member
    this.show({ choices: readChoices(member) })
    this.take(plan)
  }

  private take(plan: Plan) {
    const { data, unknown } = dataOf(plan)
    this.base = data
    this.loaded = Date.now()
    keepCopy(data)
    this.show({ mode: 'live', unknown, keepsVisits: Boolean(plan.visits) })
  }

  /** Shows nothing of the account. What is not saved stays in memory, for when the same member signs in again. */
  hide() {
    if (this.waiting) forgetCopy()
    if (this.state.mode !== 'none') this.show({ mode: 'none' })
  }

  /** Forgets everything of the account in this browser. */
  close() {
    // Someone who never signed in keeps their drafts.
    if (!this.member && !readCopy()) return
    forgetToday((readCopy() ?? this.base).saved.trips.map(({ id }) => id))
    this.reset()
    forgetCopy()
    forgetDrafts()
    try { sessionStorage.removeItem(CHOICES) } catch { /* Nothing was kept */ }
    this.show({ mode: 'none', choices: [], unknown: 0, unsaved: '' })
  }

  private reset() {
    this.session++
    clearTimeout(this.timer)
    this.member = ''
    this.base = NONE
    this.batch = []
    this.goal = null
    this.queue = []
    this.running = false
    this.state = { ...this.state, unsaved: '', choices: [] }
  }

  /** Looks for changes from other devices. */
  async refresh(after = 0) {
    if (this.waiting && !after) this.stale = true
    if (this.state.mode !== 'live' || this.waiting || Date.now() - this.loaded < after) return
    const { session } = this
    this.loaded = Date.now()
    try {
      const plan = await memberApi.plan()
      if (session === this.session && !this.waiting) this.take(plan)
    } catch (error) {
      if (session === this.session && error instanceof MemberError && error.status === 401) this.signedOut()
      // Otherwise the page stays as it is, and the next change says that the account cannot be reached.
    }
  }

  private change(change: Change): Data | null {
    if (this.state.mode !== 'live' || this.state.unsaved) {
      this.say({ text: this.state.mode === 'copy' ? 'Trips, notes and visits in your account can only be read while it cannot be reached. Nothing was changed.'
        : 'Your last changes are not saved yet, so nothing more was changed. Try saving them again first.' })
      return null
    }
    const now: Data = { ...(this.goal ?? this.base), saved: this.state.saved, notes: this.state.notes, visits: this.state.visits }
    try {
      const next = change(now)
      if (next.saved === now.saved && next.notes === now.notes && next.visits === now.visits) return now
      this.queue.push(change)
      this.show()
      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => void this.save(), WAIT)
      return next
    } catch (error) {
      this.say({ text: error instanceof Refused ? error.message : 'This change could not be made.' })
      return null
    }
  }

  private updater<T>(part: (data: Data) => T, set: (data: Data, part: T) => Data): Stored<T>['update'] {
    const change = (edit: (part: T) => T) => this.change((data) => {
      const [now, next] = [part(data), edit(part(data))]
      return next === now ? data : set(data, next)
    })
    return (edit, done) => {
      const data = change(edit)
      if (!data) return false
      const notice = typeof done === 'function' ? done(part(data)) : done
      if (notice) {
        const { undo, ...rest } = notice
        this.say({ ...rest, ...(undo && { undo: () => change(undo) !== null }) })
      }
      return true
    }
  }
  readonly updateTrips = this.updater((data) => data.saved, (data, saved) => ({ ...data, saved }))
  readonly updateNotes = this.updater((data) => data.notes, (data, notes) => ({ ...data, notes }))
  readonly updateVisits = this.updater((data) => data.visits, (data, visits) => ({ ...data, visits }))

  /** Sends what is not saved yet, now. */
  readonly save = async (): Promise<void> => {
    if (this.running || !this.waiting || this.state.mode !== 'live') return
    clearTimeout(this.timer)
    const { session } = this
    this.running = true
    if (this.state.unsaved) this.show({ unsaved: '' })
    try {
      while (this.waiting) {
        if (!this.goal) {
          this.batch = this.queue
          this.queue = []
          this.goal = make(this.base, this.batch)
        }
        await this.send(session)
        if (session !== this.session) return
        // In the order of the page
        this.base = this.goal
        this.goal = null
        this.batch = []
        keepCopy(this.base)
        this.show()
      }
      if (this.stale) { this.stale = false; void this.refresh() }
    } catch (error) {
      if (session !== this.session) return
      if (error instanceof MemberError && error.status === 401) {
        this.signedOut()
        this.say({ text: 'You were signed out, so your last changes are not saved yet. Sign in again in this tab to save them.' })
      } else {
        this.show({ unsaved: error instanceof MemberError ? error.message : 'Something went wrong.' })
      }
    } finally {
      if (session === this.session) this.running = false
    }
  }

  /** Gives up what is not saved. */
  drop() {
    this.goal = null
    this.batch = []
    this.queue = []
    this.show({ unsaved: '' })
  }

  /** What the server has of one item now. */
  private confirm(key: string, item: Item | null, version?: number) {
    this.base = withItem(this.base, key, item, version)
    this.goal = withItem(this.goal!, key, item, version)
  }

  /** Brings the account from `base` to `goal`. */
  private async send(session: number) {
    const keys = differences(this.base, this.goal!)
    const fresh = keys.filter((key) => key.startsWith('note/') && !this.base.versions[key] && itemOf(this.goal!, key))
    if (fresh.length > 1) {
      for (let at = 0; at < fresh.length; at += 100) {
        const notes = fresh.slice(at, at + 100).map((key) => itemOf(this.goal!, key)!.note!)
        const answer = await memberApi.addNotes(notes)
        if (session !== this.session) return
        for (const note of answer) this.confirm(noteKey(note.id), { note: readPlanNote(note) }, note.version)
      }
    }
    for (const key of differences(this.base, this.goal!)) {
      if (key === CARDS) await this.sendCards(session)
      else await this.sendItem(key, session)
      if (session !== this.session) return
    }
    await this.sendVisits(session)
  }

  /** A visit has no version: the last date counts. Many new ones, as from a backup, go together and then change none that is there. */
  private async sendVisits(session: number) {
    const confirm = (id: string, visit?: Visit) => {
      this.base = withVisit(this.base, id, visit)
      this.goal = withVisit(this.goal!, id, visit)
    }
    const fresh = visitDifferences(this.base, this.goal!).filter((id) => !visitOf(this.base.visits, id))
    for (let at = 0; fresh.length > 1 && at < fresh.length; at += 100) {
      const answer = await memberApi.addVisits(fresh.slice(at, at + 100).map((id) => visitOf(this.goal!.visits, id)!))
      if (session !== this.session) return
      for (const visit of answer) confirm(visit.museum_id, readPlanVisit(visit))
    }
    for (const id of visitDifferences(this.base, this.goal!)) {
      const visit = visitOf(this.goal!.visits, id)
      const now = visit ? readPlanVisit(await memberApi.saveVisit(visit)) : void await memberApi.removeVisit(id)
      if (session !== this.session) return
      confirm(id, now)
    }
  }

  private async sendCards(session: number) {
    // Cards have no version, so a card that another device chose is looked up first.
    const { cards } = await memberApi.plan()
    if (session !== this.session) return
    const wanted = make({ ...this.base, saved: { ...this.base.saved, cards } }, this.batch).saved.cards
    await memberApi.saveCards(wanted)
    if (session !== this.session) return
    this.base = { ...this.base, saved: { ...this.base.saved, cards: wanted } }
    this.goal = { ...this.goal!, saved: { ...this.goal!.saved, cards: wanted } }
  }

  private async sendItem(key: string, session: number) {
    const id = key.slice(5)
    let merged = false
    for (let tries = 0; tries < TRIES; tries++) {
      const [before, item, version] = [itemOf(this.base, key), itemOf(this.goal!, key), this.base.versions[key] ?? 0]
      if (!item) {
        if (version) await (key.startsWith('trip/') ? memberApi.removeTrip(id) : memberApi.removeNote(id))
        if (session === this.session) this.confirm(key, null)
        return
      }
      let answer
      try {
        answer = item.trip ? await memberApi.saveTrip(id, tripBody(item.trip, item.done, version)) : await memberApi.saveNote(id, noteBody(item.note, version))
      } catch (error) {
        if (session !== this.session) return
        if (!(error instanceof MemberError) || error.status !== 404 || !version) throw error
        // Another device deleted it.
        this.confirm(key, null)
        this.ask({ id: crypto.randomUUID(), key, why: 'deleted', name: nameOf(item), mine: item.note?.text ?? '', item })
        return
      }
      if (session !== this.session) return
      const now = 'stops' in answer.now ? readPlanTrip(answer.now) : { note: readPlanNote(answer.now) }
      if (!now) throw new MemberError(409, `${nameOf(item)} was changed with a newer version of this site. Reload the page to go on.`)
      if (answer.saved) {
        this.confirm(key, now, answer.now.version)
        if (merged) this.say({ text: `${nameOf(now)} was also changed somewhere else. Both changes are in it now.` })
        return
      }
      // The same changes again, on the newest version
      this.base = withItem(this.base, key, now, answer.now.version)
      let next = itemOf(make(this.base, this.batch), key)
      for (const field of Object.keys(FIELDS) as Field[]) {
        const [was, mine, theirs] = [valueOf(before, field), valueOf(item, field), valueOf(now, field)]
        if (!before || !next || mine === undefined || theirs === undefined || mine === was || theirs === was || mine === theirs || valueOf(next, field) !== mine) continue
        next = withValue(next, field, theirs)
        this.ask({ id: crypto.randomUUID(), key, why: 'changed', name: nameOf(now), field, label: FIELDS[field], mine, theirs })
      }
      this.goal = withItem(this.goal!, key, next, next ? answer.now.version : undefined)
      if (next && same(next, now)) return
      merged = true
    }
    throw new MemberError(409, 'Another device keeps changing this at the same time.')
  }

  private ask(choice: Choice) {
    // A newer choice about the same text takes the place of an older one.
    this.setChoices([...this.state.choices.filter((other) => other.key !== choice.key || other.why !== choice.why || (other.why === 'changed' && choice.why === 'changed' && other.field !== choice.field)), choice])
  }

  private setChoices(choices: Choice[]) {
    try {
      if (choices.length) sessionStorage.setItem(CHOICES, JSON.stringify({ member: this.member, choices }))
      else sessionStorage.removeItem(CHOICES)
    } catch {
      // It is still on the page.
    }
    this.show({ choices })
  }

  /** Takes what this device had, or leaves the account as it is. */
  choose(choice: Choice, mine: boolean) {
    const edit = ({ key }: Choice): Change => (data) => {
      const item = itemOf(data, key)
      if (choice.why === 'deleted') return item ? data : withItem(data, key, choice.item)
      if (!item) throw new Refused('This was deleted, so the change was not saved.')
      return withItem(data, key, withValue(item, choice.field, choice.mine))
    }
    if (mine && !this.change(edit(choice))) return
    this.setChoices(this.state.choices.filter(({ id }) => id !== choice.id))
  }
}
