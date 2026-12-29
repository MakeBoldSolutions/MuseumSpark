import { Link, NavLink, Route, Routes } from 'react-router-dom'
import BrowsePage from './pages/BrowsePageNew'
import SearchPage from './search/SearchPage'
import MuseumDetailPage from './pages/MuseumDetailPage'
import ProgressPage from './pages/ProgressPage'
import HomePage from './pages/HomePage'
import RoadmapPage from './pages/RoadmapPage'
import ScoringMethodologyPage from './pages/ScoringMethodologyPage'
import DataModelPage from './pages/DataModelPage'
import DataPipelinePage from './pages/DataPipelinePage'
import BuildInfo from './components/BuildInfo'
import MemberProvider from './members/MemberProvider'
import { AccountPage, FavoritesPage, MembersOnly } from './members/MemberPages'
import { RequestAccountPage, ResetPasswordPage, SignInPage } from './members/SignInPages'
import MembershipsPage from './pages/MembershipsPage'
import DirectoryPage from './pages/DirectoryPage'
import PrivacyPage from './members/PrivacyPage'
import { useMembers } from './members/context'

function Nav() {
  const { open, status } = useMembers()
  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    [
      'rounded-lg px-3 py-2 text-sm',
      isActive ? 'bg-tint font-semibold text-brand' : 'font-medium text-muted hover:bg-soft hover:text-ink',
    ].join(' ')

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-panel">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <Link to="/" className="flex items-center gap-3 text-ink" aria-label="MuseumSpark by MakeBoldSpark home">
          <svg className="h-[19px] w-9 shrink-0" viewBox="0 0 412 208" aria-hidden="true">
            <path fill="#982407" d="M287.64 207.95H0L236.35 24.05z" />
            <path fill="currentColor" d="M412 207.95H103.29L368.03 0z" />
          </svg>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-lg leading-none font-extrabold tracking-tight">MuseumSpark</span>
            <span className="mt-1 text-[0.625rem] leading-none font-bold tracking-[0.12em] text-brand uppercase">by MakeBoldSpark</span>
          </span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1 md:gap-2" aria-label="Primary navigation">
          <NavLink to="/" className={navLinkClass} end>
            Home
          </NavLink>
          <NavLink to="/search" className={navLinkClass}>
            Find art
          </NavLink>
          <NavLink to="/browse" className={navLinkClass}>
            Browse
          </NavLink>
          <NavLink to="/memberships" className={navLinkClass}>
            Memberships
          </NavLink>
          <NavLink to="/roadmap" className={navLinkClass}>
            Roadmap
          </NavLink>
          <NavLink to="/progress" className={navLinkClass}>
            Progress
          </NavLink>
          {open && status === 'signed-out' && (
            <NavLink to="/sign-in" className={navLinkClass}>
              Sign in
            </NavLink>
          )}
          {open && status !== 'signed-out' && (
            <>
              <NavLink to="/favorites" className={navLinkClass}>
                Favorites
              </NavLink>
              <NavLink to="/account" className={navLinkClass}>
                Account
              </NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

/** What happened to something the visitor did, wherever they are on the site. */
function Notice() {
  const { notice, setNotice } = useMembers()
  return (
    <div role="status" className="sticky bottom-0 z-40">
      {notice && (
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-t-lg border border-line bg-panel px-4 py-3 text-sm text-ink shadow-lg">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-medium text-brand hover:underline">Close</button>
        </div>
      )}
    </div>
  )
}

export default function App({ accounts }: { accounts?: boolean }) {
  return (
    <MemberProvider open={accounts}>
      <Site />
    </MemberProvider>
  )
}

function Site() {
  const { open } = useMembers()
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      <Nav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/memberships" element={<MembershipsPage />} />
          <Route path="/memberships/directory" element={<DirectoryPage />} />
          <Route path="/roadmap" element={<RoadmapPage />} />
          <Route path="/roadmap/scoring" element={<ScoringMethodologyPage />} />
          <Route path="/roadmap/data-model" element={<DataModelPage />} />
          <Route path="/roadmap/pipeline" element={<DataPipelinePage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/museums/:museumId" element={<MuseumDetailPage />} />
          {open && (
            <>
              <Route path="/sign-in" element={<SignInPage />} />
              <Route path="/request-account" element={<RequestAccountPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/favorites" element={<MembersOnly><FavoritesPage /></MembersOnly>} />
              <Route path="/account" element={<MembersOnly><AccountPage /></MembersOnly>} />
              <Route path="/privacy" element={<PrivacyPage />} />
            </>
          )}
          <Route
            path="*"
            element={
              <div className="rounded-lg border border-line bg-panel p-6 text-center">
                <h1 className="text-xl font-semibold">404 - Not found</h1>
                <p className="mt-2 text-ink">The page you are looking for doesn't exist.</p>
                <div className="mt-4">
                  <Link to="/" className="text-brand hover:underline">Return Home</Link>
                </div>
              </div>
            }
          />
        </Routes>
      </main>
      <Notice />
      <footer className="bg-footer px-4 py-6 text-center text-sm text-on-footer">
        <p>
          <a href="https://museum.makeboldspark.com/" className="hover:underline">MuseumSpark</a> —
          built by <a href="https://markhazleton.com" className="hover:underline">Mark Hazleton</a> ·{' '}
          <a href="https://makeboldsolutions.com" className="hover:underline">Make Bold Solutions</a> ·
          part of <a href="https://makeboldspark.com" className="hover:underline">MakeBoldSpark</a>
          {open && <> · <Link to="/privacy" className="hover:underline">Privacy</Link></>}
        </p>
        <BuildInfo />
      </footer>
    </div>
  )
}
