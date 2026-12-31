import { expect, test } from 'vitest'
import { NO_FAVORITES } from '../members/browserFavorites'
import { newTrip } from './trips'
import { addNote, changeNote, doneIn, MAX_NOTES, NO_NOTES, readBackup, readNotes, removeNote, restore, setDone, writeBackup, type Note, type Notes } from './notes'

const note = (id: string, more: Partial<Note> = {}): Note => ({ id, museum_id: 'a', museum_name: 'Old House', kind: 'see', text: `Text ${id}`, ...more })
const some: Notes = { version: 1, notes: [note('1'), note('2', { kind: 'todo' })], done: { ohio: ['2'] } }

test('notes that make no sense are refused as a whole', () => {
  expect(readNotes(null)).toEqual(NO_NOTES)
  expect(readNotes(JSON.stringify(some))).toEqual(some)
  for (const bad of ['', '{', '[]', '{"version":2,"notes":[],"done":{}}', '{"version":1,"notes":[]}', '{"version":2,"cards":[],"trips":[]}']) expect(readNotes(bad)).toBeNull()
  for (const change of [{ kind: 'other' }, { text: ' ' }, { text: 'x'.repeat(2001) }, { museum_id: '../a' }, { id: 1 }, { museum_name: '' }]) {
    expect(readNotes(JSON.stringify({ ...some, notes: [some.notes[0], { ...some.notes[1], ...change }] }))).toBeNull()
  }
  expect(readNotes(JSON.stringify({ ...some, notes: [note('1'), note('1')] }))).toBeNull()
  expect(readNotes(JSON.stringify({ ...some, done: { ohio: [1] } }))).toBeNull()
})

test('a note can be changed, deleted and put back in its place, with what was done', () => {
  expect(changeNote(some, '1', { kind: 'memory', text: 'New' }).notes[0]).toEqual(note('1', { kind: 'memory', text: 'New' }))
  expect(() => changeNote(some, 'gone', { kind: 'see', text: 'New' })).toThrow('was deleted')
  const without = removeNote(some, '1')
  expect(without.notes).toEqual([some.notes[1]])
  expect(addNote(without, some.notes[0], 0)).toEqual(some)
  expect(addNote(removeNote(some, '2'), some.notes[1])).toEqual(some)
  expect(addNote(some, some.notes[0])).toBe(some)
})

test('a to-do is done for one trip only', () => {
  expect(doneIn(some, 'texas')).toEqual([])
  const both = setDone(some, 'texas', '2', true)
  expect(doneIn(setDone(both, 'ohio', '2', false), 'texas')).toEqual(['2'])
  expect(doneIn(setDone(both, 'texas', '2', true), 'texas')).toEqual(['2'])
})

test('a backup restores every note, and loses and repeats none', () => {
  const backup = readNotes(writeBackup(some))!
  expect(backup).toEqual(some)
  expect(restore(NO_NOTES, backup).notes).toEqual(some.notes)
  const now = { ...some, notes: [note('1', { text: 'Changed since' }), note('3')] }
  const once = restore(now, backup)
  expect(once.notes.map(({ text }) => text)).toEqual(['Changed since', 'Text 3', 'Text 1', 'Text 2'])
  expect(new Set(once.notes.map(({ id }) => id)).size).toBe(4)
  expect(once.done).toEqual(some.done)
  expect(restore(once, backup)).toBe(once)
})

test('there is a most, and nothing is dropped to keep to it', () => {
  const full = { ...NO_NOTES, notes: Array.from({ length: MAX_NOTES }, (_, index) => note(`n${index}`)) }
  expect(() => addNote(full, note('more'))).toThrow('the most this site keeps')
  expect(() => restore(full, some)).toThrow('was not restored')
})

test('a restored trip gets its ticks back, also when a note has another ID here', () => {
  const now = { ...NO_NOTES, notes: [note('9', { kind: 'todo', text: 'Text 2' }), note('1', { text: 'Other' })] }
  const next = restore(now, some, ['ohio'])
  expect(doneIn(next, 'ohio')).toEqual(['9'])
  expect(restore(next, some, ['ohio'])).toBe(next)
  expect(doneIn(restore(NO_NOTES, some), 'ohio')).toEqual([])
  expect(doneIn(restore({ ...some, done: { ohio: ['1'] } }, some, ['ohio']), 'ohio')).toEqual(['1'])
})

test('a backup has the trips, and a damaged trip refuses all of it', () => {
  const trip = { ...newTrip('Ohio'), id: 'ohio' }
  const text = writeBackup(some, NO_FAVORITES, [trip])
  expect(readBackup(text)?.trips).toEqual([trip])
  expect(readBackup(text.replace('"days": 0', '"days": -1'))).toBeNull()
  expect(readBackup(writeBackup(some, NO_FAVORITES, [trip, trip]))).toBeNull()
})
