import { config } from 'dotenv'
import { join } from 'node:path'
import { prepareTestDatabase, resolveTestDatabaseUrl } from '../scripts/test-db.mjs'

/**
 * Runs once before any test file: point the whole run at the separate test
 * database (never the dev DB), creating and migrating it if needed.
 */
export default async function globalSetup() {
  config({ path: join(process.cwd(), '.env') })
  const url = resolveTestDatabaseUrl()
  await prepareTestDatabase(url)
  process.env.TEST_DATABASE_URL = url
  process.env.DATABASE_URL = url
}
