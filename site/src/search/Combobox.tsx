import { useId, useRef, useState, type RefObject } from 'react'

type Option = { key: string; label: string; detail?: string }

type Props<T> = {
  label: string
  placeholder: string
  /** The text of the current choice, or '' for none. */
  chosen: string
  find: (text: string) => T[]
  show: (item: T) => Option
  onChoose: (item: T | null) => void
  onOpen?: () => void
  /** Shown when nothing matches the typed text. */
  nothing: (text: string) => string
  /** Shown while the list of names is not there yet. */
  loading?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
}

/** A text field that suggests names while typing. Only a suggested name can be chosen. */
export default function Combobox<T>({ label, placeholder, chosen, find, show, onChoose, onOpen, nothing, loading, inputRef }: Props<T>) {
  const id = useId()
  const ownRef = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? ownRef
  const [typed, setTyped] = useState<string | null>(null) // null: not typing, so the current choice is shown
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)

  const text = (typed ?? '').trim()
  const items = text && !loading ? find(text) : []
  const listed = open && items.length > 0
  const problem = !text || loading || listed ? '' : items.length ? 'Choose one from the list.' : nothing(text)

  const close = () => {
    setOpen(false)
    setActive(-1)
  }
  const choose = (item: T) => {
    onChoose(item)
    setTyped(null)
    close()
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!items.length) return
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive(listed ? (active + step + items.length) % items.length : step > 0 ? 0 : items.length - 1)
      setOpen(true)
    } else if (event.key === 'Enter' && text) {
      event.preventDefault()
      // Several towns can have the typed name, so without a pick only a single suggestion is taken.
      if (listed && active >= 0) choose(items[active])
      else if (items.length === 1) choose(items[0])
      else setOpen(true)
    } else if (event.key === 'Escape') {
      if (listed) close()
      else setTyped(null)
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink">{label}</label>
      <input
        ref={ref}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls={`${id}-list`}
        aria-activedescendant={listed && active >= 0 ? `${id}-${active}` : undefined}
        aria-describedby={`${id}-problem`}
        placeholder={placeholder}
        value={typed ?? chosen}
        onFocus={(event) => {
          onOpen?.()
          event.target.select()
        }}
        onChange={(event) => {
          onOpen?.()
          setTyped(event.target.value)
          setActive(-1)
          setOpen(true)
          // The old choice no longer matches what the field says.
          if (chosen) onChoose(null)
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
        className="w-full rounded-md border border-line bg-panel px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
      />
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        hidden={!listed}
        className="absolute inset-x-0 z-10 mt-1 max-h-80 overflow-y-auto rounded-md border border-line bg-panel py-1 shadow-lg"
      >
        {listed && items.map((item, index) => {
          const option = show(item)
          return (
            <li
              key={option.key}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps the focus in the field, so that it does not close the list before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
              className={`flex cursor-pointer items-baseline justify-between gap-4 px-4 py-2 text-ink hover:bg-soft ${index === active ? 'bg-tint' : ''}`}
            >
              <span>{option.label}</span>
              {option.detail && <span className="shrink-0 text-xs text-muted">{option.detail}</span>}
            </li>
          )
        })}
      </ul>
      <p id={`${id}-problem`} role="status" className={problem ? 'mt-2 text-sm text-warning' : ''}>{problem}</p>
    </div>
  )
}
