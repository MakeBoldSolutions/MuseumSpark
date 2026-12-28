import { useId, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'

export const PASSWORD_RULE = 'Use 12 to 72 characters.'

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg rounded-lg border border-line bg-panel p-6 shadow-sm md:p-8">
      <h1 className="mb-4 text-2xl font-bold text-ink">{title}</h1>
      {children}
    </div>
  )
}

export function TextField({ label, hint, ...input }: { label: string; hint?: string; name: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink">{label}</label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="w-full rounded-md border border-line px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        {...input}
      />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

/** Sends its fields once at a time. A refusal is shown and what was typed stays. */
export function MemberForm({ submit, action, danger = false, children }: {
  submit: string
  action: (field: (name: string) => string) => Promise<void>
  danger?: boolean
  children: ReactNode
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      await action((name) => String(data.get(name) ?? ''))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(event) => void send(event)}>
      {children}
      {error && <p role="alert" className="mb-4 rounded-md bg-danger-tint p-3 text-sm text-danger">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${danger ? 'bg-danger' : 'bg-brand hover:bg-brand-deep'}`}
      >
        {submit}
      </button>
    </form>
  )
}
