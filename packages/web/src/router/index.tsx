import { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { Navigate, Outlet, createBrowserRouter, useLocation, type RouteObject } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { RootLayout } from '@/components/theme/RootLayout'
import { useAuth } from '@/features/auth/AuthContext'
import { isOnboardingComplete } from '@/features/onboarding/onboarding-gate'

/**
 * Route-level code splitting: each page (and heavy libraries such as recharts or
 * framer-motion) is downloaded the first time its route renders. Navigation still
 * commits immediately; the page area shows the loading state until its chunk arrives.
 */
type LazyPage = LazyExoticComponent<ComponentType> & { preload: () => Promise<ComponentType> }

function lazyPage<M>(load: () => Promise<M>, pick: (module: M) => ComponentType) {
  const preload = () => load().then(pick)
  const Page: LazyPage = Object.assign(
    lazy(() => preload().then((Component) => ({ default: Component }))),
    { preload }
  )
  return (
    <Suspense fallback={<RouteLoading />}>
      <Page />
    </Suspense>
  )
}

function RouteLoading() {
  return <div className="p-4 text-[var(--mk-muted)]">Loading...</div>
}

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

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: lazyPage(() => import('@/features/landing/SplashPage'), (m) => m.SplashPage) },
      { path: 'login', element: lazyPage(() => import('@/features/auth/LoginPage'), (m) => m.LoginPage) },
      { path: 'signup', element: lazyPage(() => import('@/features/auth/SignupPage'), (m) => m.SignupPage) },
      { path: 'verify-email', element: lazyPage(() => import('@/features/auth/VerifyEmailPage'), (m) => m.VerifyEmailPage) },
      { path: 'forgot-password', element: lazyPage(() => import('@/features/auth/ForgotPasswordPage'), (m) => m.ForgotPasswordPage) },
      { path: 'reset-password', element: lazyPage(() => import('@/features/auth/ResetPasswordPage'), (m) => m.ResetPasswordPage) },
      { path: 'explore', element: lazyPage(() => import('@/features/explore/ExplorePage'), (m) => m.ExplorePage) },
      { path: 'join/:code', element: lazyPage(() => import('@/features/circles/JoinByCodePage'), (m) => m.JoinByCodePage) },
      { path: 'terms', element: lazyPage(() => import('@/features/legal/TermsPage'), (m) => m.TermsPage) },
      { path: 'privacy', element: lazyPage(() => import('@/features/legal/PrivacyPage'), (m) => m.PrivacyPage) },
      {
        element: <ProtectedLayout />,
        children: [
          { path: 'verify-email-required', element: lazyPage(() => import('@/features/auth/VerifyEmailRequiredPage'), (m) => m.VerifyEmailRequiredPage) },
          {
            element: <VerifiedLayout />,
            children: [
              {
                element: <OnboardingOnlyLayout />,
                children: [
                  { path: 'onboarding', element: <Navigate replace to="/onboarding/sector" /> },
                  { path: 'onboarding/sector', element: lazyPage(() => import('@/features/onboarding/OnboardingSectorPage'), (m) => m.OnboardingSectorPage) },
                  { path: 'onboarding/country', element: lazyPage(() => import('@/features/onboarding/OnboardingCountryPage'), (m) => m.OnboardingCountryPage) },
                  { path: 'onboarding/usa-state', element: lazyPage(() => import('@/features/onboarding/OnboardingUsaStatePage'), (m) => m.OnboardingUsaStatePage) },
                  { path: 'onboarding/explore-circles', element: lazyPage(() => import('@/features/onboarding/OnboardingExploreSoloPage'), (m) => m.OnboardingExploreSoloPage) },
                  { path: 'onboarding/complete', element: lazyPage(() => import('@/features/onboarding/OnboardingCompletePage'), (m) => m.OnboardingCompletePage) }
                ]
              },
              {
                element: <OnboardingRequiredLayout />,
                children: [
                  { path: 'dashboard', element: lazyPage(() => import('@/features/dashboard/DashboardPage'), (m) => m.DashboardPage) },
                  { path: 'circles', element: lazyPage(() => import('@/features/circles/CirclesListPage'), (m) => m.CirclesListPage) },
                  { path: 'circles/new', element: lazyPage(() => import('@/features/circles/NewCirclePage'), (m) => m.NewCirclePage) },
                  { path: 'circles/:id', element: lazyPage(() => import('@/features/circles/CircleDetailPage'), (m) => m.CircleDetailPage) },
                  { path: 'circles/:id/contributions/new', element: lazyPage(() => import('@/features/contributions/NewContributionPage'), (m) => m.NewContributionPage) },
                  { path: 'circles/:id/proposals/new', element: lazyPage(() => import('@/features/proposals/NewProposalPage'), (m) => m.NewProposalPage) },
                  { path: 'circles/:id/proposals/:pid', element: lazyPage(() => import('@/features/proposals/ProposalDetailPage'), (m) => m.ProposalDetailPage) },
                  { path: 'circles/:id/projects/:projId', element: lazyPage(() => import('@/features/projects/ProjectDetailPage'), (m) => m.ProjectDetailPage) },
                  { path: 'portfolio', element: lazyPage(() => import('@/features/portfolio/PortfolioPage'), (m) => m.PortfolioPage) },
                  { path: 'admin', element: lazyPage(() => import('@/features/admin/AdminPage'), (m) => m.AdminPage) },
                  { path: 'profile', element: lazyPage(() => import('@/features/profile/ProfilePage'), (m) => m.ProfilePage) }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
]

export const router = createBrowserRouter(routes)
