import type { ReactNode } from 'react'

// Bold, or italic that may contain bold.
const MARKS = /\*\*([^*]+)\*\*|\*((?:[^*]|\*\*[^*]+\*\*)+)\*/g

function format(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  let end = 0
  for (const match of text.matchAll(MARKS)) {
    parts.push(text.slice(end, match.index))
    parts.push(
      match[1] !== undefined
        ? <strong key={match.index}>{match[1]}</strong>
        : <em key={match.index}>{format(match[2])}</em>,
    )
    end = match.index + match[0].length
  }
  parts.push(text.slice(end))
  return parts
}

/**
 * Text written by a language model from other websites, so it must never be inserted as HTML.
 * Only bold, italic and breaks are formatted; any other tag is shown as text.
 */
export default function MuseumText({ text }: { text: string }) {
  const paragraphs = text
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/<\/?blockquote>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim())
  return paragraphs.map((paragraph, index) => <p key={index}>{format(paragraph)}</p>)
}
