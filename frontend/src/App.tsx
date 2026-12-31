import { FeedbackButton } from '@/components/feedback/FeedbackButton';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { LoadingSpinner } from '@/components/utility/LoadingSpinner';
import { AuthProvider } from '@/context/AuthContext';
import { ErrorBoundary } from '@/components/utility/ErrorBoundary';
import { ProtectedRoute } from '@/components/utility/ProtectedRoute';
import { Header } from '@/components/nav/Header';
import { Footer } from '@/components/nav/Footer';
import { CookieBanner } from '@/components/consent/CookieBanner';
import { LandingPage } from '@/pages/LandingPage';

// Every page but the homepage loads on its own (10 Dec: one 1.5 MB bundle made phones wait).
const SearchFormPage = lazy(() => import('@/pages/SearchFormPage').then((m) => ({ default: m.SearchFormPage })));
import { AdLandingPage } from '@/pages/AdLandingPage';
import { TripPageRoute } from '@/pages/tripPageRoute';
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('@/pages/SignupPage').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() => import('@/pages/PasswordResetPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('@/pages/PasswordResetPages').then((m) => ({ default: m.ResetPasswordPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const PrivacyPage = lazy(() => import('@/pages/legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('@/pages/legal/TermsPage').then((m) => ({ default: m.TermsPage })));
const PricingPage = lazy(() => import('@/pages/PricingPage').then((m) => ({ default: m.PricingPage })));
const DestinationsPage = lazy(() => import('@/pages/DestinationsPage').then((m) => ({ default: m.DestinationsPage })));
const DestinationDetailPage = lazy(() => import('@/pages/DestinationDetailPage').then((m) => ({ default: m.DestinationDetailPage })));
const CommunityPage = lazy(() => import('@/pages/community/CommunityPage').then((m) => ({ default: m.CommunityPage })));
const PostPhotoPage = lazy(() => import('@/pages/community/PostPhotoPage').then((m) => ({ default: m.PostPhotoPage })));
const SuggestGemPage = lazy(() => import('@/pages/community/SuggestGemPage').then((m) => ({ default: m.SuggestGemPage })));
const ModeratePage = lazy(() => import('@/pages/community/ModeratePage').then((m) => ({ default: m.ModeratePage })));
const ExplorersPage = lazy(() => import('@/pages/community/ExplorersPage').then((m) => ({ default: m.ExplorersPage })));
const GiftPage = lazy(() => import('@/pages/gift/GiftPage').then((m) => ({ default: m.GiftPage })));
const GiftVoucherPage = lazy(() => import('@/pages/gift/GiftVoucherPage').then((m) => ({ default: m.GiftVoucherPage })));
const RoadTripsPage = lazy(() => import('@/pages/roads/RoadTripsPage').then((m) => ({ default: m.RoadTripsPage })));
const RoadTripPage = lazy(() => import('@/pages/roads/RoadTripPage').then((m) => ({ default: m.RoadTripPage })));
const CostRoutePage = lazy(() => import('@/pages/roads/CostRoutePage').then((m) => ({ default: m.CostRoutePage })));
const TrainsPage = lazy(() => import('@/pages/trains/TrainsPage').then((m) => ({ default: m.TrainsPage })));
const TrainRoutePage = lazy(() => import('@/pages/trains/TrainRoutePage').then((m) => ({ default: m.TrainRoutePage })));
const CalculatorPage = lazy(() => import('@/pages/roads/CalculatorPage').then((m) => ({ default: m.CalculatorPage })));
const CostCountryPage = lazy(() => import('@/pages/roads/CostCountryPage').then((m) => ({ default: m.CostCountryPage })));

// Pages change without a transition: Ribbon keeps motion for state, not navigation.
function AnimatedRoutes() {
  const location = useLocation();
  return (
        <Suspense fallback={<div className="flex justify-center py-64"><LoadingSpinner /></div>}>
        <Routes location={location}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/plan" element={<SearchFormPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route path="/destinations" element={<DestinationsPage />} />
          <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
          <Route path="/road-trips" element={<RoadTripsPage list="trips" />} />
          <Route path="/road-trips/:slug" element={<RoadTripPage />} />
          <Route path="/costs" element={<RoadTripsPage list="costs" />} />
          <Route path="/costs/calculator" element={<CalculatorPage />} />
          <Route path="/costs/country/:country" element={<CostCountryPage />} />
          <Route path="/costs/:slug" element={<CostRoutePage />} />
          <Route path="/costs/:slug/:vehicle" element={<CostRoutePage />} />
          <Route path="/trains" element={<TrainsPage />} />
          <Route path="/trains/:slug" element={<TrainRoutePage />} />
          <Route path="/gift" element={<GiftPage />} />
          <Route path="/gift/:code" element={<GiftVoucherPage />} />

          <Route path="/community" element={<CommunityPage />} />
          <Route path="/community/explorers" element={<ExplorersPage />} />

          <Route path="/trips/:tripId" element={<TripPageRoute />} />
          {/* An ad's short landing: its ready trip at once (24 Dec). */}
          <Route path="/go/:slug" element={<AdLandingPage />} />

          <Route element={<ProtectedRoute adminOnly />}>
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/community/post" element={<PostPhotoPage />} />
            <Route path="/community/suggest" element={<SuggestGemPage />} />
            <Route path="/community/moderate" element={<ModeratePage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
  );
}

function AppShell() {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink-2">
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <AnimatedRoutes />
      </main>
      <Footer />
      <FeedbackButton />
      <CookieBanner />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
