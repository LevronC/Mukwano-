import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config as loadEnv } from 'dotenv'
import { defineConfig, devices } from '@playwright/test'
import { resolveTestDatabaseUrl } from '../api/scripts/test-db.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoPackages = path.resolve(__dirname, '..')
const apiDir = path.join(repoPackages, 'api')
const webDir = path.join(repoPackages, 'web')

// Merge packages/api/.env into this process so the spawned API inherits DATABASE_URL / secrets
// (avoids "SASL: ... client password must be a string" when the shell has no DB env).
loadEnv({ path: path.join(apiDir, '.env') })

// The API under test uses the separate test database (…_test), never the dev DB.
const testDatabaseUrl = resolveTestDatabaseUrl()

const defaultJwt = process.env.JWT_SECRET ?? 'local-dev-jwt-secret-min-32-chars!!!!'
const defaultRefresh =
  process.env.REFRESH_TOKEN_SECRET ?? 'local-dev-refresh-secret-min-32-ch!!'

export default defineConfig({
  testDir: './tests',
  globalSetup: path.join(__dirname, 'global-setup.ts'),
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_SKIP_SERVERS
    ? undefined
    : [
        {
          // Create + migrate the test database, then start the built API against it.
          command: 'node scripts/test-db.mjs && node dist/server.js',
          cwd: apiDir,
          url: 'http://localhost:4000/',
          timeout: 120_000,
          reuseExistingServer: !process.env.CI,
          env: {
            ...process.env,
            NODE_ENV: 'test',
            DATABASE_URL: testDatabaseUrl,
            TEST_DATABASE_URL: testDatabaseUrl,
            PORT: '4000',
            JWT_SECRET: process.env.JWT_SECRET ?? defaultJwt,
            REFRESH_TOKEN_SECRET: process.env.REFRESH_TOKEN_SECRET ?? defaultRefresh,
            CORS_ORIGIN: 'http://localhost:5173'
          }
        },
        {
          // Dev server (not `vite preview`): production builds embed VITE_API_BASE_URL from
          // `.env.production` (e.g. Vercel), so preview would call the remote API and hit CORS.
          // Dev uses relative `/api/v1` + Vite proxy → local API on :4000.
          command: 'npm run dev',
          cwd: webDir,
          url: 'http://localhost:5173/',
          timeout: 120_000,
          reuseExistingServer: !process.env.CI
        }
      ]
})
