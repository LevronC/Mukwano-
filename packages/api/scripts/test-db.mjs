/**
 * Test database helpers, shared by Vitest (test/global-setup.ts, test/setup.ts)
 * and Playwright (packages/e2e/playwright.config.ts).
 *
 * Tests never use the dev database. The test URL is TEST_DATABASE_URL, or else
 * DATABASE_URL with `_test` appended to the database name
 * (…/mukwano → …/mukwano_test). As a guard, the test database name must end in
 * `_test`.
 *
 * Run directly (`node scripts/test-db.mjs`) to create the test database if it is
 * missing and apply all migrations to it.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function databaseName(url) {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''))
}

/** Resolve the test database URL from the environment. Throws if it could point at a non-test DB. */
export function resolveTestDatabaseUrl(env = process.env) {
  let url = env.TEST_DATABASE_URL?.trim()
  if (!url) {
    const source = env.DATABASE_URL?.trim()
    if (!source) throw new Error('test-db: set TEST_DATABASE_URL or DATABASE_URL')
    const u = new URL(source)
    const name = databaseName(source)
    if (!name.endsWith('_test')) u.pathname = `/${name}_test`
    url = u.toString()
  }

  const name = databaseName(url)
  if (!/^[A-Za-z0-9_]+_test$/.test(name)) {
    throw new Error(`test-db: refusing to use database "${name}" for tests; its name must end in _test`)
  }
  return url
}

/** Create the test database if it does not exist, then run `prisma migrate deploy` against it. */
export async function prepareTestDatabase(url) {
  const name = databaseName(url)
  const maintenance = new URL(url)
  maintenance.pathname = '/postgres'

  const client = new pg.Client({ connectionString: maintenance.toString(), connectionTimeoutMillis: 10000 })
  await client.connect()
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE "${name}"`)
      console.log(`[test-db] created database ${name}`)
    }
  } finally {
    await client.end()
  }

  const r = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8'
  })
  if (r.status !== 0) {
    throw new Error(`[test-db] prisma migrate deploy failed for ${name}:\n${r.stdout}\n${r.stderr}`)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { config } = await import('dotenv')
  config({ path: join(apiRoot, '.env') })
  const url = resolveTestDatabaseUrl()
  await prepareTestDatabase(url)
  console.log(`[test-db] ${databaseName(url)} is migrated and ready`)
}
