import { MOST, wordsFor } from '../lib/ranking'

// A two-ended slider has no filled part: in the middle, that would look like a choice for the first end.
const PLAIN = 'mt-1 h-6 w-full accent-brand'
const TWO_ENDED = [
  'my-2.5 h-1.5 w-full appearance-none rounded-full bg-line',
  '[&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
  '[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0',
].join(' ')
const CHOSEN = '[&::-webkit-slider-thumb]:bg-brand [&::-moz-range-thumb]:bg-brand'
const NEUTRAL = '[&::-webkit-slider-thumb]:bg-muted [&::-moz-range-thumb]:bg-muted'

type Props = {
  label: string
  hint: string
  value: number
  onChange: (value: number) => void
  /** Names of both ends. The middle then means that it does not matter. */
  ends?: [low: string, high: string]
  disabled?: boolean
}

export default function PreferenceSlider({ label, hint, value, onChange, ends, disabled }: Props) {
  const words = wordsFor(value, ends)
  return (
    <label className={`block ${disabled ? 'opacity-60' : ''}`}>
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span aria-hidden="true" className={`text-right text-xs ${value ? 'font-semibold text-brand' : 'text-muted'}`}>{words}</span>
      </span>
      <input type="range" min={ends ? -MOST : 0} max={MOST} step={1} value={value} disabled={disabled} aria-label={label} aria-valuetext={words}
        onChange={(event) => onChange(Number(event.target.value))} className={`${ends ? `${TWO_ENDED} ${value ? CHOSEN : NEUTRAL}` : PLAIN} cursor-pointer disabled:cursor-not-allowed`} />
      {ends && <span aria-hidden="true" className="flex justify-between text-xs text-ink"><span>{ends[0]}</span><span>{ends[1]}</span></span>}
      <span className="block text-xs text-muted">{hint}</span>
    </label>
  )
}
