import type { RouteObject } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

// jsdom has no matchMedia; the eager theme shell (CustomCursor) reads it at import time.
vi.hoisted(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false
  })) as typeof window.matchMedia
})

const { routes } = await import('@/router')

/** URL → page component, exactly as routed before route-level code splitting. */
const EXPECTED_PAGES: Record<string, string> = {
  '/': 'SplashPage',
  '/login': 'LoginPage',
  '/signup': 'SignupPage',
  '/verify-email': 'VerifyEmailPage',
  '/forgot-password': 'ForgotPasswordPage',
  '/reset-password': 'ResetPasswordPage',
  '/explore': 'ExplorePage',
  '/join/:code': 'JoinByCodePage',
  '/terms': 'TermsPage',
  '/privacy': 'PrivacyPage',
  '/verify-email-required': 'VerifyEmailRequiredPage',
  '/onboarding/sector': 'OnboardingSectorPage',
  '/onboarding/country': 'OnboardingCountryPage',
  '/onboarding/usa-state': 'OnboardingUsaStatePage',
  '/onboarding/explore-circles': 'OnboardingExploreSoloPage',
  '/onboarding/complete': 'OnboardingCompletePage',
  '/dashboard': 'DashboardPage',
  '/circles': 'CirclesListPage',
  '/circles/new': 'NewCirclePage',
  '/circles/:id': 'CircleDetailPage',
  '/circles/:id/contributions/new': 'NewContributionPage',
  '/circles/:id/proposals/new': 'NewProposalPage',
  '/circles/:id/proposals/:pid': 'ProposalDetailPage',
  '/circles/:id/projects/:projId': 'ProjectDetailPage',
  '/portfolio': 'PortfolioPage',
  '/admin': 'AdminPage',
  '/profile': 'ProfilePage'
}

function leafRoutes(list: RouteObject[], parent = ''): Array<{ url: string; route: RouteObject }> {
  return list.flatMap((route) => {
    const url = route.index ? parent || '/' : route.path ? `${parent}/${route.path}` : parent
    return route.children ? leafRoutes(route.children, url) : [{ url, route }]
  })
}

/** The lazily loaded page behind a route element (<Suspense><Page /></Suspense>), if any. */
function lazyPageOf(route: RouteObject): { preload: () => Promise<{ name: string }> } | undefined {
  const child = (route.element as { props?: { children?: { type?: { preload?: unknown } } } } | undefined)?.props?.children
  return typeof child?.type?.preload === 'function' ? (child.type as { preload: () => Promise<{ name: string }> }) : undefined
}

describe('router (route-level code splitting)', () => {
  const leaves = leafRoutes(routes)

  it('keeps every URL that existed before lazy loading, and adds none', () => {
    const pageUrls = leaves.filter(({ route }) => lazyPageOf(route)).map(({ url }) => url)
    expect(pageUrls.sort()).toEqual(Object.keys(EXPECTED_PAGES).sort())
    // /onboarding stays an eager redirect.
    const onboarding = leaves.find(({ url }) => url === '/onboarding')?.route
    expect(onboarding?.element).toBeTruthy()
    expect(lazyPageOf(onboarding!)).toBeUndefined()
  })

  it.each(Object.entries(EXPECTED_PAGES))('%s lazily resolves to %s', async (url, pageName) => {
    const leaf = leaves.find((l) => l.url === url)
    const page = leaf && lazyPageOf(leaf.route)
    expect(page).toBeDefined()
    const Component = await page!.preload()
    expect(Component.name).toBe(pageName)
  })

  it('auth and onboarding gates stay eager so redirects never wait on a chunk', () => {
    const layoutNames = (list: RouteObject[]): string[] =>
      list.flatMap((r) => [
        ...(r.children && r.element && typeof r.element === 'object' && 'type' in r.element
          ? [(r.element.type as { name: string }).name]
          : []),
        ...(r.children ? layoutNames(r.children) : [])
      ])
    expect(layoutNames(routes)).toEqual([
      'RootLayout',
      'ProtectedLayout',
      'VerifiedLayout',
      'OnboardingOnlyLayout',
      'OnboardingRequiredLayout'
    ])
  })
})
