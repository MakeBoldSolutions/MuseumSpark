import { Link, NavLink, useLocation } from 'react-router-dom'
import { useMembers } from '../members/context'

type Section = { label: string; pages: [to: string, label: string][]; also?: string[] }

/** The site in four parts. The first page of a section is where its link goes. */
const SECTIONS: Section[] = [
  { label: 'Explore', pages: [['/search', 'Find art'], ['/rank', 'My ranking'], ['/browse', 'All museums'], ['/art-institute', 'Art Institute']], also: ['/museums/', '/art-institute/'] },
  { label: 'Trips', pages: [['/trips', 'My trips']], also: ['/trips/'] },
  {
    label: 'Memberships',
    pages: [['/memberships', 'How it works'], ['/memberships/directory', 'Directory'], ['/memberships/how-the-list-is-made', 'About the list']],
  },
  {
    label: 'About',
    pages: [
      ['/about', 'Overview'], ['/roadmap', 'Progress and plans'], ['/roadmap/scoring', 'Scoring'],
      ['/roadmap/pipeline', 'Data sources'], ['/roadmap/data-model', 'Data fields'],
    ],
  },
]

const linkClass = (active: boolean) => [
  'inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm',
  active ? 'bg-tint font-semibold text-brand' : 'font-medium text-muted hover:bg-soft hover:text-ink',
].join(' ')
const accountLink = ({ isActive }: { isActive: boolean }) => linkClass(isActive)

/** The top bar, and under it the pages of the section that the visitor is in. */
export default function Navigation() {
  const { open, status } = useMembers()
  const pathname = useLocation().pathname.replace(/(.)\/+$/, '$1')
  const current = SECTIONS.find(({ pages, also }) => pages.some(([to]) => to === pathname) || also?.some((start) => pathname.startsWith(start)))

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-line bg-panel print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3">
          <Link to="/" className="mr-auto flex items-center gap-3 text-ink" aria-label="MuseumSpark by MakeBoldSpark home">
            <svg className="h-[19px] w-9 shrink-0" viewBox="0 0 412 208" aria-hidden="true">
              <path fill="#982407" d="M287.64 207.95H0L236.35 24.05z" />
              <path fill="currentColor" d="M412 207.95H103.29L368.03 0z" />
            </svg>
            <span className="flex flex-col leading-tight">
              <span className="font-display text-lg leading-none font-extrabold tracking-tight">MuseumSpark</span>
              <span className="mt-1 text-[0.625rem] leading-none font-bold tracking-[0.12em] text-brand uppercase">by MakeBoldSpark</span>
            </span>
          </Link>
          {/* One navigation in two groups: on a phone the account stays beside the logo and the sections go below. */}
          <nav className="contents" aria-label="Primary navigation">
            <div className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
              {SECTIONS.map((section) => (
                <Link key={section.label} to={section.pages[0][0]} className={linkClass(section === current)}
                  aria-current={section !== current ? undefined : pathname === section.pages[0][0] ? 'page' : 'true'}>
                  {section.label}
                </Link>
              ))}
            </div>
            {open && (
              <div className="flex gap-1 sm:ml-2 sm:border-l sm:border-line sm:pl-3">
                {status === 'signed-out' ? <NavLink to="/sign-in" className={accountLink}>Sign in</NavLink> : (
                  <>
                    <NavLink to="/favorites" className={accountLink}>
                      <span aria-hidden="true">♥</span><span className="sr-only sm:not-sr-only">Favorites</span>
                    </NavLink>
                    <NavLink to="/account" className={accountLink}>Account</NavLink>
                  </>
                )}
              </div>
            )}
          </nav>
        </div>
      </header>
      {current && current.pages.length > 1 && (
        <nav className="border-b border-line bg-panel print:hidden" aria-label={`${current.label} pages`}>
          <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 px-4">
            {current.pages.map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => [
                '-mb-px border-b-2 py-2.5 text-sm',
                isActive ? 'border-brand font-semibold text-brand' : 'border-transparent font-medium text-muted hover:border-line hover:text-ink',
              ].join(' ')}>
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </>
  )
}
