import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import type { FastifyInstance } from 'fastify'
import { createTestApp, injectHeaders, signupWithVerifiedEmail } from '../helpers/app.js'

/**
 * The append-only ledger is enforced by a database trigger installed by a
 * Prisma migration. In NODE_ENV=test the Prisma plugin drops that trigger at
 * startup so other suites can clean up with cascading deletes, so this test
 * re-applies the migration's own SQL inside a transaction, proves the database
 * rejects UPDATE and DELETE, and rolls everything back.
 */

const MIGRATION = '20261206120000_ledger_append_only_trigger'
const DOMAIN = '@ledger-append-only.example'

let app: FastifyInstance
let client: pg.Client
let userId: string
let circleId: string

beforeAll(async () => {
  app = await createTestApp()
  await app.prisma.circle.deleteMany({ where: { creator: { email: { endsWith: DOMAIN } } } })
  await app.prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } })

  const user = await signupWithVerifiedEmail(app, `owner${DOMAIN}`, 'password123', 'owner')
  userId = user.userId
  const circle = await app.inject({
    method: 'POST',
    url: '/api/v1/circles',
    headers: injectHeaders(user.accessToken),
    payload: { name: 'Append-only circle', goalAmount: 1000 }
  })
  circleId = circle.json().id

  client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
})

afterAll(async () => {
  await client?.end()
  await app.prisma.circle.deleteMany({ where: { creator: { email: { endsWith: DOMAIN } } } })
  await app.prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } })
  await app.close()
})

/** Run `sql` in a savepoint and return the database error message, or null if it succeeded. */
async function errorFrom(sql: string, params: unknown[]): Promise<string | null> {
  await client.query('SAVEPOINT attempt')
  try {
    await client.query(sql, params)
    await client.query('RELEASE SAVEPOINT attempt')
    return null
  } catch (err) {
    await client.query('ROLLBACK TO SAVEPOINT attempt')
    return (err as Error).message
  }
}

describe('append-only ledger (database trigger)', () => {
  it('the trigger migration has been applied by prisma migrate deploy', async () => {
    const { rows } = await client.query(
      'SELECT finished_at FROM _prisma_migrations WHERE migration_name = $1 AND rolled_back_at IS NULL',
      [MIGRATION]
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].finished_at).not.toBeNull()
  })

  it('rejects UPDATE and DELETE on ledger_entries', async () => {
    const migrationSql = readFileSync(
      join(process.cwd(), 'prisma/migrations', MIGRATION, 'migration.sql'),
      'utf8'
    )

    await client.query('BEGIN')
    try {
      await client.query(migrationSql)

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO ledger_entries (id, "circleId", "userId", amount, "runningBalance", type)
         VALUES (gen_random_uuid(), $1::uuid, $2::uuid, 100, 100, 'CONTRIBUTION_VERIFIED')
         RETURNING id`,
        [circleId, userId]
      )
      const id = inserted.rows[0].id

      const updateError = await errorFrom('UPDATE ledger_entries SET amount = 999 WHERE id = $1::uuid', [id])
      expect(updateError).toMatch(/ledger_entries is append-only/)

      const deleteError = await errorFrom('DELETE FROM ledger_entries WHERE id = $1::uuid', [id])
      expect(deleteError).toMatch(/ledger_entries is append-only/)

      const after = await client.query('SELECT amount::text FROM ledger_entries WHERE id = $1::uuid', [id])
      expect(after.rows).toEqual([{ amount: '100.00' }])
    } finally {
      await client.query('ROLLBACK')
    }
  })
})
