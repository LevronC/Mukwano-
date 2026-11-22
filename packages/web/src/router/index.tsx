import { Navigate, Outlet, createBrowserRouter, useLocation } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { RootLayout } from '@/components/theme/RootLayout'
import { useAuth } from '@/features/auth/AuthContext'
import { LoginPage } from '@/features/auth/LoginPage'
import { SignupPage } from '@/features/auth/SignupPage'
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage'
import { VerifyEmailRequiredPage } from '@/features/auth/VerifyEmailRequiredPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { SplashPage } from '@/features/landing/SplashPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { CirclesListPage } from '@/features/circles/CirclesListPage'
import { NewCirclePage } from '@/features/circles/NewCirclePage'
import { CircleDetailPage } from '@/features/circles/CircleDetailPage'
import { NewContributionPage } from '@/features/contributions/NewContributionPage'
import { NewProposalPage } from '@/features/proposals/NewProposalPage'
import { ProposalDetailPage } from '@/features/proposals/ProposalDetailPage'
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage'
import { PortfolioPage } from '@/features/portfolio/PortfolioPage'
import { ExplorePage } from '@/features/explore/ExplorePage'
import { AdminPage } from '@/features/admin/AdminPage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { OnboardingSectorPage } from '@/features/onboarding/OnboardingSectorPage'
import { OnboardingCountryPage } from '@/features/onboarding/OnboardingCountryPage'
import { OnboardingCompletePage } from '@/features/onboarding/OnboardingCompletePage'
import { OnboardingUsaStatePage } from '@/features/onboarding/OnboardingUsaStatePage'
import { OnboardingExploreSoloPage } from '@/features/onboarding/OnboardingExploreSoloPage'
import { isOnboardingComplete } from '@/features/onboarding/onboarding-gate'
import { TermsPage } from '@/features/legal/TermsPage'
import { PrivacyPage } from '@/features/legal/PrivacyPage'
import { JoinByCodePage } from '@/features/circles/JoinByCodePage'

function ProtectedLayout() {
  const { user, loading } = useAuth()
  if (loading) return <div className="p-4 text-[var(--mk-muted)]">Loading...</div>
  if (!user) return <Navigate replace to="/login" />
  return <AppLayout />
}

function VerifiedLayout() {
  const { user } = useAuth()
  // Phone verification can be added to this gate when OTP flows are implemented.
  if (!user?.emailVerified) return <Navigate replace to="/verify-email-required" />
  return <Outlet />
}

function OnboardingOnlyLayout() {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  const onWelcome = pathname === '/onboarding/complete' || pathname.endsWith('/onboarding/complete')
  const onSoloExplore =
    pathname === '/onboarding/explore-circles' || pathname.endsWith('/onboarding/explore-circles')
  /** Welcome screen + optional U.S. “explore other circles” step — all other onboarding steps hide once setup is done */
  const inPostSetupOnboarding = onWelcome || onSoloExplore

  if (loading) return <div className="p-4 text-[var(--mk-muted)]">Loading...</div>

  if (isOnboardingComplete(user) && !inPostSetupOnboarding) {
    return <Navigate replace to="/dashboard" />
  }
  if (!isOnboardingComplete(user) && onWelcome) {
    return <Navigate replace to="/onboarding/sector" />
  }
  return <Outlet />
}

function OnboardingRequiredLayout() {
  const { user } = useAuth()
  if (!isOnboardingComplete(user)) return <Navigate replace to="/onboarding/sector" />
  return <Outlet />
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <SplashPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'signup', element: <SignupPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'explore', element: <ExplorePage /> },
      { path: 'join/:code', element: <JoinByCodePage /> },
      { path: 'terms', element: <TermsPage /> },
      { path: 'privacy', element: <PrivacyPage /> },
      {
        element: <ProtectedLayout />,
        children: [
          { path: 'verify-email-required', element: <VerifyEmailRequiredPage /> },
          {
            element: <VerifiedLayout />,
            children: [
              {
                element: <OnboardingOnlyLayout />,
                children: [
                  { path: 'onboarding', element: <Navigate replace to="/onboarding/sector" /> },
                  { path: 'onboarding/sector', element: <OnboardingSectorPage /> },
                  { path: 'onboarding/country', element: <OnboardingCountryPage /> },
                  { path: 'onboarding/usa-state', element: <OnboardingUsaStatePage /> },
                  { path: 'onboarding/explore-circles', element: <OnboardingExploreSoloPage /> },
                  { path: 'onboarding/complete', element: <OnboardingCompletePage /> }
                ]
              },
              {
                element: <OnboardingRequiredLayout />,
                children: [
                  { path: 'dashboard', element: <DashboardPage /> },
                  { path: 'circles', element: <CirclesListPage /> },
                  { path: 'circles/new', element: <NewCirclePage /> },
                  { path: 'circles/:id', element: <CircleDetailPage /> },
                  { path: 'circles/:id/contributions/new', element: <NewContributionPage /> },
                  { path: 'circles/:id/proposals/new', element: <NewProposalPage /> },
                  { path: 'circles/:id/proposals/:pid', element: <ProposalDetailPage /> },
                  { path: 'circles/:id/projects/:projId', element: <ProjectDetailPage /> },
                  { path: 'portfolio', element: <PortfolioPage /> },
                  { path: 'admin', element: <AdminPage /> },
                  { path: 'profile', element: <ProfilePage /> }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
])
