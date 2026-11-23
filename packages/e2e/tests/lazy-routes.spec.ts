import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * Pages are code-split per route (packages/web/src/router/index.tsx). These checks
 * make sure lazily loaded routes still behave on deep links, refreshes, auth
 * redirects and in-app navigation.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const e2eRoot = path.resolve(__dirname, '..')

function loadCredentials(): { email: string; password: string } {
  return JSON.parse(readFileSync(path.join(e2eRoot, '.e2e-credentials.json'), 'utf8')) as {
    email: string
    password: string
  }
}

test.describe('Lazy-loaded routes', () => {
  test('deep link to a protected page redirects anonymous users to login', async ({ page }) => {
    await page.goto('/portfolio')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  })

  test('direct navigation, refresh and in-app links render lazily loaded pages', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(err.message))
    const { email, password } = loadCredentials()

    await page.goto('/login')
    await page.getByLabel('Email Address').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), E2E/i })).toBeVisible({
      timeout: 15_000
    })

    // Direct navigation + hard refresh on a lazily loaded route
    await page.goto('/circles')
    await expect(page.getByRole('heading', { name: 'My Circles' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'My Circles' })).toBeVisible()

    // Client-side navigation into a route whose chunk has not been loaded yet
    await page.getByRole('link', { name: 'Portfolio', exact: true }).first().click()
    await expect(page).toHaveURL(/\/portfolio$/)
    await expect(page.getByRole('heading', { name: 'Portfolio' })).toBeVisible()

    await page.goBack()
    await expect(page.getByRole('heading', { name: 'My Circles' })).toBeVisible()

    expect(pageErrors).toEqual([])
  })
})
