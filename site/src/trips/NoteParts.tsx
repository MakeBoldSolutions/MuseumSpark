import { useId, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useNotes } from './context'
import { keepDraft, readDraft } from './drafts'
import { addNote, changeNote, KINDS, MAX_TEXT, removeNote, setDone, type Kind, type Note } from './notes'

type Museum = { museum_id: string; museum_name: string }
/** Told when a note is saved, so that a list which leaves out its category can show it. */
type OnSaved = (kind: Kind) => void

const link = 'text-sm font-medium text-brand hover:underline'
const addId = (museumId: string) => `add-note-${museumId}`
const focus = (id: string) => document.getElementById(id)?.focus()
const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text)
const labelOf = (kind: Kind) => KINDS.find(({ id }) => id === kind)!.label

/** Write first, then choose the category. */
function NoteForm({ name, first, draftId, focused, onSave, onCancel }: {
  name: string; first?: Note
  /** Under this name the text is kept until it is saved or cancelled. */
  draftId: string
  /** Not when it opens by itself with an earlier draft. */
  focused: boolean
  onSave: (note: Pick<Note, 'kind' | 'text'>) => void; onCancel: () => void
}) {
  const [draft] = useState(() => readDraft(draftId))
  const [text, setText] = useState(draft?.text ?? first?.text ?? '')
  const [kind, setKind] = useState<Kind>(() => KINDS.find(({ id }) => id === draft?.kind)?.id ?? first?.kind ?? 'see')
  const change = (next: Pick<Note, 'kind' | 'text'>) => {
    setText(next.text)
    setKind(next.kind)
    keepDraft(draftId, next.text === first?.text && next.kind === first.kind ? null : next)
  }
  const group = useId()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim()) onSave({ kind, text: text.trim() })
  }
  return (
    <form onSubmit={submit} className="my-2 space-y-3 rounded-md border border-line bg-page p-3 print:hidden">
      {draft && <p className="text-sm text-muted">You did not save this note yet.</p>}
      <textarea autoFocus={focused} aria-label={`Note on ${name}`} value={text} maxLength={MAX_TEXT} rows={3} onChange={(event) => change({ kind, text: event.target.value })}
        className="w-full rounded-md border border-line bg-panel px-3 py-2 text-base text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-ink">What is it about?</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {KINDS.map(({ id, label, hint }) => (
            <label key={id} className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${kind === id ? 'border-brand bg-tint' : 'border-line bg-panel'}`}>
              <input type="radio" name={group} value={id} checked={kind === id} onChange={() => change({ kind: id, text })} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
              <span><span className="font-medium text-ink">{label}</span> <span className="text-muted">{hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={!text.trim()} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep disabled:opacity-50">Save note</button>
        <button type="button" onClick={onCancel} className="rounded-md border border-line bg-panel px-4 py-2 text-sm font-medium text-ink hover:bg-soft">Cancel</button>
      </div>
    </form>
  )
}

/** The button that opens an empty note. */
export function AddNote({ museum: { museum_id, museum_name }, onSaved }: { museum: Museum; onSaved?: OnSaved }) {
  const { update } = useNotes()
  const draftId = `new.${museum_id}`
  const [open, setOpen] = useState<'' | 'draft' | 'asked'>(() => (readDraft(draftId) ? 'draft' : ''))
  // The button must be back before it can have the focus.
  const close = () => { keepDraft(draftId, null); flushSync(() => setOpen('')); focus(addId(museum_id)) }
  if (!open) return <button type="button" id={addId(museum_id)} aria-label={`Add a note: ${museum_name}`} onClick={() => setOpen('asked')} className={`print:hidden ${link}`}>Add a note</button>
  return (
    <NoteForm name={museum_name} draftId={draftId} focused={open === 'asked'} onCancel={close} onSave={({ kind, text }) => {
      const note = { id: crypto.randomUUID(), museum_id, museum_name, kind, text }
      // The form stays open with the text when it could not be saved.
      if (!update((now) => addNote(now, note), { text: `Note saved under “${labelOf(kind)}”.${onSaved && kind === 'memory' ? ' It shows on the museum’s page and when you choose museums.' : ''}` })) return
      onSaved?.(kind)
      close()
    }} />
  )
}

/** A trip where to-dos can be ticked. */
export type Ticks = { tripId: string; done: string[] }

function NoteItem({ note, ticks, fixed, withMuseum, onSaved }: { note: Note; ticks?: Ticks; fixed?: boolean; withMuseum?: boolean; onSaved?: OnSaved }) {
  const { saved, update } = useNotes()
  const { id, text, museum_id, museum_name } = note
  const [editing, setEditing] = useState<'' | 'draft' | 'asked'>(() => (!fixed && readDraft(id) ? 'draft' : ''))
  const editId = `edit-note-${id}`
  const done = Boolean(ticks?.done.includes(id))
  if (editing) {
    const close = () => { keepDraft(id, null); flushSync(() => setEditing('')); focus(editId) }
    return (
      <li>
        <NoteForm name={museum_name} first={note} draftId={id} focused={editing === 'asked'} onCancel={close} onSave={(change) => {
          // A note that goes to another category is drawn again there, and must not open with this draft.
          if (!update((now) => { const next = changeNote(now, id, change); keepDraft(id, null); return next })) { keepDraft(id, change); return }
          onSaved?.(change.kind)
          close()
        }} />
      </li>
    )
  }
  const remove = () => {
    const at = saved.notes.findIndex((other) => other.id === id)
    let gone = false
    flushSync(() => { gone = update((now) => removeNote(now, id), { text: `The note on ${museum_name} was deleted.`, undo: (now) => addNote(now, note, at) }) })
    if (gone) focus(addId(museum_id))
  }
  const words = <span className={`min-w-0 whitespace-pre-wrap wrap-anywhere ${done ? 'text-muted line-through' : 'text-ink'}`}>{withMuseum && <span className="font-medium">{museum_name}: </span>}{text}</span>
  return (
    <li className="flex flex-wrap items-start gap-x-3">
      {ticks ? (
        <label className="flex min-w-0 items-start gap-2">
          <input type="checkbox" checked={done} onChange={(event) => { const { checked } = event.target; update((now) => setDone(now, ticks.tripId, id, checked)) }} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
          {words}
        </label>
      ) : words}
      {!fixed && (
        <span className="flex shrink-0 gap-3 print:hidden">
          <button type="button" id={editId} aria-label={`Change note: ${short(text)}`} onClick={() => setEditing('asked')} className={link}>Change</button>
          <button type="button" aria-label={`Delete note: ${short(text)}`} onClick={remove} className={link}>Delete</button>
        </span>
      )}
    </li>
  )
}

/** The notes of one category, or nothing when there are none. */
export function NoteGroup({ kind, notes, ticks, fixed, onSaved, className = '' }: {
  kind: Kind; notes: Note[]; ticks?: Ticks
  /** They can only be read. */
  fixed?: boolean
  onSaved?: OnSaved; className?: string
}) {
  const mine = notes.filter((note) => note.kind === kind)
  if (!mine.length) return null
  return (
    <div className={`border-l-2 border-brand/40 pl-3 text-sm ${className}`}>
      <p className="font-medium text-muted">{labelOf(kind)}</p>
      <ul aria-label={`${labelOf(kind)}: ${mine[0].museum_name}`} className="space-y-1">{mine.map((note) => <NoteItem key={note.id} note={note} ticks={ticks} fixed={fixed} onSaved={onSaved} />)}</ul>
    </div>
  )
}

/** Every to-do of a trip in one list, in the order of the visits. */
export function Checklist({ notes, ticks, className = '' }: { notes: Note[]; ticks: Ticks; className?: string }) {
  if (!notes.length) return null
  return (
    <section aria-labelledby="todo-title" className={`rounded-lg border border-line bg-panel p-4 shadow-sm ${className}`}>
      <h3 id="todo-title" className="text-lg font-semibold text-ink">To do</h3>
      <p className="mb-2 text-sm text-muted">{notes.filter(({ id }) => ticks.done.includes(id)).length} of {notes.length} done for this trip</p>
      <ul className="space-y-2 text-sm">{notes.map((note) => <NoteItem key={note.id} note={note} ticks={ticks} fixed withMuseum />)}</ul>
    </section>
  )
}

/** All notes on one museum, by category. */
export function MuseumNotes({ museum }: { museum: Museum }) {
  const { saved: { notes }, problem } = useNotes()
  const mine = notes.filter(({ museum_id }) => museum_id === museum.museum_id)
  if (problem === 'unreadable') return <p className="text-warning">Your notes in this browser cannot be read. We have not changed them. Reload the page, or open Trips to see what you can do.</p>
  return (
    <div className="space-y-3">
      {KINDS.map(({ id }) => <NoteGroup key={id} kind={id} notes={mine} />)}
      <AddNote museum={museum} />
    </div>
  )
}
