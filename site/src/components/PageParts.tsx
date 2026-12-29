import type { ReactNode } from 'react'

/** A part of a page that a link can point to. */
export function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-32">
      <h2 id={`${id}-title`} className="mb-4 text-2xl font-semibold text-ink">{title}</h2>
      <div className="space-y-4 text-ink">{children}</div>
    </section>
  )
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="text-brand hover:underline">{children}</a>
}
