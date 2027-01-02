import { useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useMembers } from '../members/context'
import type { Choice } from './account'
import { usePlan } from './context'
import { noteCount } from './notes'
import { tripCount } from './trips'
import { visitCount } from './visits'

const main = 'rounded-md bg-brand px-4 py-2 font-medium text-white hover:bg-brand-deep disabled:opacity-50'
const other = 'rounded-md border border-line bg-panel px-4 py-2 font-medium text-ink hover:bg-soft disabled:opacity-50'

function Box({ label, warn, children }: { label: string; warn?: boolean; children: ReactNode }) {
  return (
    <section aria-label={label} className={`mb-6 flex flex-wrap items-center gap-3 rounded-lg border p-4 text-sm shadow-sm print:hidden ${warn ? 'border-warning/40 bg-warning-tint text-warning' : 'border-line bg-panel text-ink'}`}>
      {children}
    </section>
  )
}

/** What a member must know or decide about the trips, notes and visits in the account. */
export default function PlanSign() {
  const { status, plan, reload } = useMembers()
  const { place, account, state: { choices, unknown }, leftover, take, leave } = usePlan()
  const { pathname } = useLocation()
  const onTrips = pathname.startsWith('/trips') || pathname === '/visited'
  const [moving, setMoving] = useState(false)
  const unreachable = status === 'unavailable' || plan === 'unreachable'
  const move = async () => {
    setMoving(true)
    await take()
    setMoving(false)
  }
  const these = leftover && [leftover.trips > 0 && tripCount(leftover.trips), leftover.notes > 0 && noteCount(leftover.notes), leftover.visits > 0 && visitCount(leftover.visits), leftover.cards > 0 && 'the membership cards you chose'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')

  return (
    <>
      {/* It is there from the start, so that screen readers read what appears in it. */}
      <div role="status">
        {onTrips && unreachable && (
          <Box label="Account" warn>
            <p className="mr-auto">{place === 'copy' ? 'Your account cannot be reached right now. These are your trips, notes and visits from the last time. You can read them, but not change them.'
              : 'Your account cannot be reached right now. You see what is in this browser.'}</p>
            <button type="button" onClick={() => void reload()} className={other}>Try again</button>
          </Box>
        )}
        {onTrips && unknown > 0 && <Box label="Newer trips" warn><p>{tripCount(unknown)} {unknown === 1 ? 'was' : 'were'} changed with a newer version of this site. Reload the page to see {unknown === 1 ? 'it' : 'them'}.</p></Box>}
      </div>
      {place === 'account' && (
        <div id="plan-choices" tabIndex={-1} className="focus:outline-none">
          {choices.map((choice) => <Ask key={choice.id} choice={choice} onChoose={(mine) => account.choose(choice, mine)} />)}
        </div>
      )}
      {leftover && (leftover.ask || onTrips) && (
        <Box label="Trips, notes and visits in this browser">
          <p className="mr-auto max-w-3xl">
            This browser also has {these}, apart from your account.{' '}
            {leftover.ask && 'Move them to your account? Then you see them on every device. Without a signal you can read them there, but not change them. If someone else uses this browser, they may not be yours.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={moving} onClick={() => void move()} className={main}>{moving ? 'Moving…' : 'Move to my account'}</button>
            {leftover.ask && <button type="button" disabled={moving} onClick={leave} className={other}>No, leave them here</button>}
          </div>
        </Box>
      )}
    </>
  )
}

/** At the bottom of the window, where it is seen wherever the page is scrolled to. It goes in a live region. */
export function PlanBar() {
  const { place, account, state: { unsaved, choices } } = usePlan()
  if (place !== 'account' || (!unsaved && !choices.length)) return null
  const show = () => {
    const list = document.getElementById('plan-choices')
    list?.focus()
    list?.scrollIntoView?.({ block: 'center' })
  }
  return (
    <section aria-label={unsaved ? 'Not saved' : 'To choose'} className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 rounded-t-lg border border-warning/40 bg-warning-tint px-4 py-3 text-sm text-warning shadow-lg">
      {unsaved ? (
        <>
          <p className="mr-auto">Your last changes are not saved yet. {unsaved} They are still on this page, so keep it open.</p>
          <button type="button" onClick={() => void account.save()} className={main}>Save again</button>
          <button type="button" onClick={() => account.drop()} className={other}>Undo my last changes</button>
        </>
      ) : (
        <>
          <p className="mr-auto">{choices[0].name} was {choices[0].why === 'deleted' ? 'deleted' : 'changed'} somewhere else too. Please choose what to keep.</p>
          <button type="button" onClick={show} className={main}>Show</button>
        </>
      )}
    </section>
  )
}

function Ask({ choice, onChoose }: { choice: Choice; onChoose: (mine: boolean) => void }) {
  const show = (text: string) => (choice.why === 'changed' && choice.field === 'start' && text
    ? new Date(`${text}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' }) : text || 'Nothing')
  const text = (label: string, value: string) => (
    <div className="min-w-0 flex-1 basis-60">
      <p className="font-medium">{label}</p>
      <p className="max-h-60 overflow-y-auto whitespace-pre-wrap wrap-anywhere rounded-md border border-line bg-panel p-2 text-ink">{show(value)}</p>
    </div>
  )
  if (choice.why === 'deleted') {
    return (
      <Box label={`Deleted somewhere else: ${choice.name}`} warn>
        <p className="w-full">{choice.item.trip ? `The trip ${choice.name}` : `A note on ${choice.name}`} was deleted on another device or in another tab while you changed it here.</p>
        {choice.mine && text('What you have here', choice.mine)}
        <button type="button" onClick={() => onChoose(true)} className={other}>Put it back</button>
        <button type="button" onClick={() => onChoose(false)} className={other}>Leave it deleted</button>
      </Box>
    )
  }
  return (
    <Box label={`Two versions: ${choice.name}`} warn>
      <p className="w-full">{choice.name}: the {choice.label} was changed in two places. Which one do you want to keep?</p>
      {text('In your account now', choice.theirs)}
      {text('What you have here', choice.mine)}
      <div className="flex w-full flex-wrap gap-3">
        <button type="button" onClick={() => onChoose(false)} className={other}>Keep the one in my account</button>
        <button type="button" onClick={() => onChoose(true)} className={other}>Use what I have here</button>
      </div>
    </Box>
  )
}
