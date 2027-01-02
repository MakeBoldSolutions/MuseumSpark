import type { ReactNode } from 'react'

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 leading-relaxed text-ink">
      <header>
        <h1 className="text-3xl font-bold">Privacy</h1>
        <p className="mt-3 text-lg text-muted">You can browse every museum without an account. This page says what happens if you have one.</p>
      </header>
      <Section title="What we keep">
        <ul className="list-disc space-y-2 pl-6">
          <li>Your name, your email address and a scrambled form of your password.</li>
          <li>The museums and artworks you save while you are signed in, and when you saved them.</li>
          <li>While you are signed in: your trips, with their dates, towns and notes, your notes on museums, the museums you marked as visited, with the date if you gave one, and the membership cards you choose. The dates of a trip can show when you are away from home.</li>
          <li>We do not keep what you ask about an artwork, or the answers.</li>
          <li>One cookie that keeps you signed in for up to 30 days, and a note in your browser that you signed in. Neither is used to follow you.</li>
          <li>If you save a ranking, it stays in your browser. We do not receive it.</li>
          <li>Without an account, trips, notes on museums, visits and membership cards stay in your browser too. We do not receive them. If you sign in later, we ask before moving them to your account.</li>
          <li>While you are signed in, your browser keeps a copy of the trips, notes and visits of your account, to read without a signal. Signing out deletes it.</li>
          <li>A link to a trip holds a copy of it, in a part that browsers do not send to us. Anyone with the link can read that copy.</li>
          <li>Once you have a trip, your browser keeps a copy of this site’s pages and lists of museums and towns, so that trips open without a signal. Everyone gets the same copy, so it does not tell us what is in your trips. It also keeps which stops you marked as done today. “Done” marks the museum as visited too.</li>
          <li>Your notes on museums and your visits are never in the link of a trip.</li>
          <li>If you send us scores for museums, or rules for a score, they are public, with your reasons and your sources. Your name is not: we use a label such as “user-1”. We never use your notes for scores.</li>
          <li>Without an account, the museums and artworks you save stay in your browser too. We do not receive them. If you sign in later, we ask before adding them to your account.</li>
          <li>Technical logs of requests. They leave out who you are and what you save or ask about.</li>
        </ul>
      </Section>
      <Section title="Who can see it">
        <p>
          Only you can see your favorites, trips, notes and visits on this site. Anyone you give the link of a trip can see the copy in it. Administrators see your name, your email address and whether your
          account is approved. The site gives them no way to look at what you saved, but the people who run the server could
          read its database. We do not sell your data, show ads or use it for marketing.
        </p>
      </Section>
      <Section title="Other companies involved">
        <p>
          GitHub and Cloudflare deliver this site and Google provides its fonts. They see your internet address. Accounts are
          kept on a server hosted on Microsoft Azure.
        </p>
        <p className="mt-3">Directions in a trip open Google Maps, which then sees the places you asked about.</p>
        <p className="mt-3">
          The Art Institute of Chicago provides the pictures and facts on its collection pages, so it sees your internet
          address and what you look at there. If you ask about an artwork, OpenAI receives your questions to write the
          answers. We do not tell it who you are.
        </p>
      </Section>
      <Section title="Deleting">
        <p>
          You can delete a favorite, trip, note or visit at any time. Deleting your account, on the Account page, deletes all of them with
          it. Our backup copies keep deleted data for about 14 days.
        </p>
      </Section>
      <Section title="Questions">
        <p>Contact us through <a href="https://makeboldsolutions.com" className="text-brand underline">Make Bold Solutions</a>.</p>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  )
}
