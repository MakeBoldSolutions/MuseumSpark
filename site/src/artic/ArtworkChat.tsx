import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { memberApi, MemberError, type ChatMessage } from '../members/api'
import { signInPath, useMembers } from '../members/context'

const GUIDES = [['curator', 'A curator'], ['artist', 'An artist'], ['historian', 'A historian'], ['artwork', 'The artwork itself']]
const STARTERS = ['What should I look at first?', 'How was it made?', 'Why does it matter?']
/** The server takes a question and at most five earlier ones with their answers. */
const REMEMBERED = 10

/** Ask AI about one artwork. The conversation is only kept while the page is open. */
export default function ArtworkChat({ artwork }: { artwork: { id: number; title: string } }) {
  const { open, status, artworks, forget } = useMembers()
  const [guide, setGuide] = useState('curator')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!open) return null

  async function ask(text: string) {
    const content = text.trim()
    if (!content || busy) return
    const next: ChatMessage[] = [...messages, { role: 'user', content }]
    setBusy(true)
    setError(null)
    setMessages(next)
    try {
      const { reply } = await memberApi.askAboutArtwork(artwork.id, guide, next.slice(-REMEMBERED - 1))
      setMessages([...next, { role: 'assistant', content: reply }])
      setQuestion('')
    } catch (reason) {
      setMessages(messages)
      setQuestion(content)
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Please try again.')
      if (reason instanceof MemberError && reason.status === 401) forget()
    } finally {
      setBusy(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    void ask(question)
  }

  return (
    <section aria-labelledby="chat" className="max-w-3xl space-y-4 rounded-lg border border-line bg-panel p-4 shadow-sm md:p-6">
      <h2 id="chat" className="text-xl font-semibold text-ink">Ask about this work</h2>
      {status === 'signed-out' ? (
        <p className="text-ink"><Link to={signInPath(`/art-institute/${artwork.id}`)} className="text-brand underline">Sign in</Link> to ask AI about it, as a curator, an artist, a historian or the artwork itself.</p>
      ) : status === 'checking' ? (
        <p className="text-muted">Loading…</p>
      ) : status === 'unavailable' || !artworks ? (
        <p className="text-ink">The chat is not available right now.</p>
      ) : (
        <>
          <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
            Who should answer?
            {/* Another guide starts over, because it should not continue what someone else said. */}
            <select value={guide} disabled={busy} onChange={(event) => { setGuide(event.target.value); setMessages([]); setError(null) }} className="rounded-md border border-line bg-panel px-3 py-2">
              {GUIDES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <ol aria-live="polite" className="space-y-3">
            {messages.map(({ role, content }, index) => (
              <li key={index} className={`whitespace-pre-line rounded-lg px-4 py-3 text-ink ${role === 'user' ? 'ml-8 bg-tint' : 'mr-8 bg-soft'}`}>
                <span className="sr-only">{role === 'user' ? 'You: ' : 'Answer: '}</span>{content}
              </li>
            ))}
            {busy && <li className="text-sm text-muted">Thinking…</li>}
          </ol>
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((starter) => (
                <button key={starter} type="button" onClick={() => void ask(starter)} className="rounded-full border border-brand/30 px-3 py-1.5 text-sm text-brand hover:bg-tint">{starter}</button>
              ))}
            </div>
          )}
          {error && <p role="alert" className="rounded-md bg-danger-tint p-3 text-sm text-danger">{error}</p>}
          <form onSubmit={submit} className="flex gap-2">
            <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} aria-label="Your question" className="w-full rounded-md border border-line px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
            <button type="submit" disabled={busy || !question.trim()} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-deep disabled:opacity-50">Ask</button>
          </form>
          <p className="text-xs text-muted">AI writes the answers and can be wrong. Questions go to OpenAI, so leave out anything personal. We do not keep them.</p>
        </>
      )}
    </section>
  )
}
