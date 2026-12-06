import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { Prisma } from '@prisma/client'
import { createTestApp, injectHeaders, signupWithVerifiedEmail } from '../helpers/app.js'

/**
 * Concurrency tests for the circle treasury. Every ledger write for a circle
 * must take the same per-circle lock, so concurrent fundings (and fundings
 * racing contribution verifications) can never overdraw or fork the running
 * balance.
 */

const DOMAIN = '@funding-race.example'

let app: FastifyInstance
let creatorToken: string
let creatorId: string
let memberToken: string

async function newCircle(name: string): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/circles',
    headers: injectHeaders(creatorToken),
    payload: { name, goalAmount: 10000 }
  })
  expect(res.statusCode).toBe(201)
  return res.json().id as string
}

async function seedBalance(circleId: string, amount: number) {
  await app.prisma.ledgerEntry.create({
    data: {
      circleId,
      userId: creatorId,
      amount: new Prisma.Decimal(amount),
      runningBalance: new Prisma.Decimal(amount),
      type: 'CONTRIBUTION_VERIFIED',
      metadata: { seed: true }
    }
  })
}

/** An approved project (with its closed_passed proposal) ready to be funded. */
async function approvedProject(circleId: string, budget: number): Promise<string> {
  const proposal = await app.prisma.proposal.create({
    data: {
      circleId,
      createdBy: creatorId,
      title: `Proposal ${budget}`,
      description: 'race test',
      requestedAmount: new Prisma.Decimal(budget),
      status: 'closed_passed',
      votingDeadline: new Date(),
      closedAt: new Date()
    }
  })
  const project = await app.prisma.project.create({
    data: {
      circleId,
      proposalId: proposal.id,
      createdBy: creatorId,
      title: `Project ${budget}`,
      description: 'race test',
      budget: new Prisma.Decimal(budget),
      status: 'approved'
    }
  })
  return project.id
}

function fund(circleId: string, projectId: string) {
  return app.inject({
    method: 'PATCH',
    url: `/api/v1/circles/${circleId}/projects/${projectId}`,
    headers: injectHeaders(creatorToken),
    payload: { status: 'executing' }
  })
}

async function ledger(circleId: string) {
  return app.prisma.ledgerEntry.findMany({
    where: { circleId },
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }]
  })
}

/** Each entry's runningBalance must equal the previous balance plus its amount. */
function expectConsistentChain(entries: Awaited<ReturnType<typeof ledger>>) {
  let balance = new Prisma.Decimal(0)
  for (const e of entries) {
    balance = balance.add(e.amount)
    expect(e.runningBalance.toString()).toBe(balance.toString())
    expect(e.runningBalance.isNegative()).toBe(false)
  }
}

beforeAll(async () => {
  app = await createTestApp()
  await app.prisma.circle.deleteMany({ where: { creator: { email: { endsWith: DOMAIN } } } })
  await app.prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } })

  const creator = await signupWithVerifiedEmail(app, `creator${DOMAIN}`, 'password123', 'creator')
  creatorToken = creator.accessToken
  creatorId = creator.userId
  const member = await signupWithVerifiedEmail(app, `member${DOMAIN}`, 'password123', 'member')
  memberToken = member.accessToken
})

afterAll(async () => {
  await app.prisma.circle.deleteMany({ where: { creator: { email: { endsWith: DOMAIN } } } })
  await app.prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } })
  await app.close()
})

describe('treasury locking', () => {
  it('two concurrent fundings that together exceed the balance: exactly one succeeds', async () => {
    const circleId = await newCircle('Race circle')
    await seedBalance(circleId, 500)
    const a = await approvedProject(circleId, 300)
    const b = await approvedProject(circleId, 300)

    const results = await Promise.all([fund(circleId, a), fund(circleId, b)])
    const codes = results.map((r) => r.statusCode).sort()

    expect(codes).toEqual([200, 422])
    const failed = results.find((r) => r.statusCode === 422)!
    expect(failed.json().error.code).toBe('INSUFFICIENT_TREASURY')

    const entries = await ledger(circleId)
    expect(entries.filter((e) => e.type === 'PROJECT_FUNDED')).toHaveLength(1)
    expectConsistentChain(entries)
    expect(entries.at(-1)!.runningBalance.toString()).toBe('200')

    const statuses = await app.prisma.project.findMany({ where: { id: { in: [a, b] } }, select: { status: true } })
    expect(statuses.map((s) => s.status).sort()).toEqual(['approved', 'executing'])
  })

  it('funding the same project twice concurrently debits the treasury once', async () => {
    const circleId = await newCircle('Double fund circle')
    await seedBalance(circleId, 1000)
    const p = await approvedProject(circleId, 300)

    const results = await Promise.all([fund(circleId, p), fund(circleId, p)])
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])

    const entries = await ledger(circleId)
    expect(entries.filter((e) => e.type === 'PROJECT_FUNDED')).toHaveLength(1)
    expectConsistentChain(entries)
    expect(entries.at(-1)!.runningBalance.toString()).toBe('700')
  })

  it('a contribution verification racing a funding keeps the running balance consistent', async () => {
    const circleId = await newCircle('Mixed race circle')
    await app.inject({ method: 'POST', url: `/api/v1/circles/${circleId}/join`, headers: injectHeaders(memberToken) })
    await seedBalance(circleId, 500)
    const p = await approvedProject(circleId, 300)

    const contribution = await app.inject({
      method: 'POST',
      url: `/api/v1/circles/${circleId}/contributions`,
      headers: injectHeaders(memberToken),
      payload: { amount: 250 }
    })
    expect(contribution.statusCode).toBe(201)

    const [verify, funding] = await Promise.all([
      app.inject({
        method: 'PATCH',
        url: `/api/v1/circles/${circleId}/contributions/${contribution.json().id}/verify`,
        headers: injectHeaders(creatorToken)
      }),
      fund(circleId, p)
    ])
    expect(verify.statusCode).toBe(200)
    expect(funding.statusCode).toBe(200)

    const entries = await ledger(circleId)
    expect(entries).toHaveLength(3)
    expectConsistentChain(entries)
    expect(entries.at(-1)!.runningBalance.toString()).toBe('450')
  })
})
