import { config } from 'dotenv'
import { join } from 'path'
import { resolveTestDatabaseUrl } from '../scripts/test-db.mjs'

config({ path: join(process.cwd(), '.env') })

// Every worker talks to the test database (created and migrated in global-setup.ts),
// never the dev database from .env.
process.env.DATABASE_URL = resolveTestDatabaseUrl()
