import fp from 'fastify-plugin'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'
import type { FastifyPluginAsync } from 'fastify'
import pg from 'pg'

/** What to pass to `pg` Pool `ssl` option (false = no TLS). */
type PgSslOption = false | { rejectUnauthorized: boolean } | undefined

/**
 * Picks TLS for `pg` without forcing SSL onto servers that do not support it
 * (typical local/Docker Postgres). Neon and other cloud URLs still use TLS.
 *
 * Override: `DATABASE_SSL=true` | `DATABASE_SSL=false`
 */
function resolvePgSsl(connectionString: string): PgSslOption {
  if (!connectionString) return undefined

  const override = process.env.DATABASE_SSL?.toLowerCase()
  if (override === 'false' || override === '0') return false
  if (override === 'true' || override === '1') return { rejectUnauthorized: true }

  let sslmode: string | null = null
  let hostname = ''
  try {
    const u = new URL(connectionString)
    hostname = u.hostname
    sslmode = u.searchParams.get('sslmode')?.toLowerCase() ?? null
  } catch {
    const m = connectionString.match(/[?&]sslmode=([^&]+)/i)
    sslmode = m ? m[1].toLowerCase() : null
  }

  if (sslmode === 'disable') return false
  if (sslmode === 'require' || sslmode === 'verify-full' || sslmode === 'verify-ca') {
    return { rejectUnauthorized: true }
  }

  const localDevHosts = new Set([
    'localhost',
    '127.0.0.1',
    '::1',
    'postgres',
    'host.docker.internal',
    'db'
  ])
  if (hostname && localDevHosts.has(hostname.toLowerCase())) {
    return false
  }

  return { rejectUnauthorized: true }
}

/**
 * Tests drop the append-only ledger triggers so they can clean up with cascading
 * deletes. Only allowed when NODE_ENV=test AND the database name ends in `_test`,
 * so a test-mode process pointed at a dev or production database never drops them.
 */
export function shouldDisableLedgerImmutability(nodeEnv: string | undefined, connectionString: string): boolean {
  if (nodeEnv !== 'test' || !connectionString) return false
  try {
    const name = decodeURIComponent(new URL(connectionString).pathname.replace(/^\//, ''))
    return name.endsWith('_test')
  } catch {
    return false
  }
}

async function disableLedgerImmutabilityForTests(connectionString: string, ssl: PgSslOption) {
  if (!connectionString) return

  const client = new pg.Client({
    connectionString,
    ssl,
    connectionTimeoutMillis: 5000
  })

  await client.connect()

  try {
    const { rows } = await client.query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'ledger_entries'
      ) AS "exists"
    `)

    if (!rows[0]?.exists) return

    await client.query('DROP TRIGGER IF EXISTS trg_prevent_ledger_entries_update ON ledger_entries')
    await client.query('DROP TRIGGER IF EXISTS trg_prevent_ledger_entries_delete ON ledger_entries')
    await client.query('DROP FUNCTION IF EXISTS prevent_ledger_entries_mutation()')
  } finally {
    await client.end()
  }
}

const prismaPlugin: FastifyPluginAsync = fp(async (server) => {
  // Pass PoolConfig (a plain object) so PrismaPg creates the pool internally
  // using its own pg instance. Importing pg directly causes a dual-package
  // mismatch: packages/api/node_modules/pg vs root node_modules/pg used by
  // @prisma/adapter-pg, which makes PrismaPg ignore the passed Pool and fall
  // back to localhost:5432.
  const dbUrl = process.env.DATABASE_URL ?? ''
  const ssl = resolvePgSsl(dbUrl)
  const adapter = new PrismaPg({
    connectionString: dbUrl,
    ssl,
    connectionTimeoutMillis: 5000,
  })
  const prisma = new PrismaClient({ adapter })

  await prisma.$connect()
  if (shouldDisableLedgerImmutability(process.env.NODE_ENV, dbUrl)) {
    await disableLedgerImmutabilityForTests(dbUrl, ssl)
  } else if (process.env.NODE_ENV === 'test') {
    server.log.warn('NODE_ENV=test but the database name does not end in _test; leaving ledger triggers in place')
  }
  // No else — the triggers are installed by the 20261206120000_ledger_append_only_trigger
  // migration (prisma migrate deploy), never at runtime.
  // No DDL at Lambda runtime = no catalog lock = no lock wait = no plugin timeout.

  server.decorate('prisma', prisma)
  server.addHook('onClose', async (instance) => {
    await instance.prisma.$disconnect()
  })
})

export { prismaPlugin }
