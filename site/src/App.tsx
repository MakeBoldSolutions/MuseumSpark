import { Link, Navigate, Route, Routes } from 'react-router-dom'
import BrowsePage from './pages/BrowsePageNew'
import SearchPage from './search/SearchPage'
import RankingPage from './ranking/RankingPage'
import MuseumDetailPage from './pages/MuseumDetailPage'
import AboutPage from './pages/AboutPage'
import ListMethodPage from './pages/ListMethodPage'
import HomePage from './pages/HomePage'
import RoadmapPage from './pages/RoadmapPage'
import ScoringMethodologyPage from './pages/ScoringMethodologyPage'
import DataModelPage from './pages/DataModelPage'
import DataPipelinePage from './pages/DataPipelinePage'
import BuildInfo from './components/BuildInfo'
import Navigation from './components/Navigation'
import MemberProvider from './members/MemberProvider'
import { AccountPage, FavoritesPage, MembersOnly } from './members/MemberPages'
import { RequestAccountPage, ResetPasswordPage, SignInPage } from './members/SignInPages'
import MembershipsPage from './pages/MembershipsPage'
import DirectoryPage from './pages/DirectoryPage'
import OfferFavorites from './members/OfferFavorites'
import PrivacyPage from './members/PrivacyPage'
import { useMembers } from './members/context'
import { CollectionPage, PicksPage } from './artic/CollectionPages'
import ArtworkPage from './artic/ArtworkPage'
import TripProvider from './trips/TripProvider'
import OfflineSign from './offline/OfflineSign'
import PlanSign, { PlanBar } from './trips/PlanSign'
import TripNotice from './trips/TripNotice'
import TripsPage from './trips/TripsPage'
import NewTripPage from './trips/NewTripPage'
import TripPage from './trips/TripPage'
import VisitedPage from './trips/VisitedPage'
import SharedTripPage from './trips/SharedTripPage'

/** What happened to something the visitor did, wherever they are on the site. */
function Notice() {
  const { notice, setNotice } = useMembers()
  return (
    <div role="status" className="sticky bottom-0 z-40 print:hidden">
      <PlanBar />
      <TripNotice />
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
      <TripProvider>
        <Site />
      </TripProvider>
    </MemberProvider>
  )
}

function Site() {
  const { open } = useMembers()
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      <Navigation />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10">
        <OfflineSign />
        <PlanSign />
        <OfferFavorites />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/rank" element={<RankingPage />} />
          <Route path="/trips" element={<TripsPage />} />
          <Route path="/trips/shared" element={<SharedTripPage />} />
          <Route path="/trips/new" element={<NewTripPage />} />
          <Route path="/trips/:tripId" element={<TripPage />} />
          <Route path="/visited" element={<VisitedPage />} />
          <Route path="/memberships" element={<MembershipsPage />} />
          <Route path="/memberships/directory" element={<DirectoryPage />} />
          <Route path="/memberships/how-the-list-is-made" element={<ListMethodPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/roadmap" element={<RoadmapPage />} />
          <Route path="/roadmap/scoring" element={<ScoringMethodologyPage />} />
          <Route path="/roadmap/data-model" element={<DataModelPage />} />
          <Route path="/roadmap/pipeline" element={<DataPipelinePage />} />
          <Route path="/progress" element={<Navigate to="/roadmap" replace />} />
          <Route path="/museums/:museumId" element={<MuseumDetailPage />} />
          <Route path="/art-institute" element={<CollectionPage />} />
          <Route path="/art-institute/picks/:slug" element={<PicksPage />} />
          <Route path="/art-institute/:artworkId" element={<ArtworkPage />} />
          {open && (
            <>
              <Route path="/sign-in" element={<SignInPage />} />
              <Route path="/request-account" element={<RequestAccountPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/favorites" element={<FavoritesPage />} />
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
      <footer className="bg-footer px-4 py-6 text-center text-sm text-on-footer print:hidden">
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
