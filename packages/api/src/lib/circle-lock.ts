import type { Prisma } from '@prisma/client'
import { NotFoundError } from '../errors/http-errors.js'

/**
 * Serialize every treasury write for one circle.
 *
 * Takes a row lock on the circle itself (`SELECT … FOR UPDATE` on `circles`),
 * held until the surrounding transaction commits or rolls back. Every code path
 * that reads the running balance and appends to `ledger_entries` must call this
 * first, inside the same transaction, so balance checks and inserts cannot
 * interleave across concurrent requests.
 *
 * The circle row is locked rather than the latest ledger row because it always
 * exists (a circle with an empty ledger has no row to lock) and because it gives
 * contributions and project fundings one shared lock target.
 */
export async function lockCircleTreasury(tx: Prisma.TransactionClient, circleId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM circles WHERE id = ${circleId}::uuid FOR UPDATE`
  if (rows.length === 0) throw new NotFoundError('Circle not found')
}
