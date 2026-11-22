import type { FastifyInstance } from 'fastify'
import { Prisma } from '@prisma/client'
import { ForbiddenError, NotFoundError } from '../errors/http-errors.js'
import { isGlobalPlatformAdmin, toPersistedGlobalAdminFlags } from '../lib/platform-role.js'
import { ContributionService } from './contribution.service.js'
import { CircleService } from './circle.service.js'
import { ProposalService } from './proposal.service.js'

export class AdminService {
  constructor(private readonly app: FastifyInstance) {}

  async getAdminPendingContributions(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.contribution.findMany({
      where: { status: 'pending' },
      orderBy: { submittedAt: 'desc' },
      include: {
        user: { select: { id: true, email: true, displayName: true } },
        circle: { select: { id: true, name: true } }
      }
    })
  }

  async verifyPendingContribution(requestUserId: string, contributionId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    const contribution = await this.app.prisma.contribution.findUnique({
      where: { id: contributionId },
      select: { id: true, circleId: true }
    })
    if (!contribution) throw new NotFoundError('Contribution not found')
    const contributionService = new ContributionService(this.app)
    return contributionService.verifyContribution(contribution.circleId, contribution.id, requestUserId, {
      skipCircleRoleCheck: true
    })
  }

  async rejectPendingContribution(requestUserId: string, contributionId: string, reason: string) {
    await this.ensureGlobalAdmin(requestUserId)
    const contribution = await this.app.prisma.contribution.findUnique({
      where: { id: contributionId },
      select: { id: true, circleId: true }
    })
    if (!contribution) throw new NotFoundError('Contribution not found')
    const contributionService = new ContributionService(this.app)
    return contributionService.rejectContribution(contribution.circleId, contribution.id, requestUserId, reason, {
      skipCircleRoleCheck: true
    })
  }

  async getAdminMembers(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        displayName: true,
        isGlobalAdmin: true,
        platformRole: true,
        country: true,
        sector: true,
        createdAt: true
      }
    })
  }

  async setGlobalAdmin(requestUserId: string, targetUserId: string, isGlobalAdmin: boolean) {
    await this.ensureGlobalAdmin(requestUserId)
    const flags = toPersistedGlobalAdminFlags(isGlobalAdmin)

    return this.app.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          email: true,
          displayName: true,
          isGlobalAdmin: true,
          platformRole: true
        }
      })
      if (!target) throw new NotFoundError('User not found')

      const alreadyPersisted =
        target.isGlobalAdmin === flags.isGlobalAdmin && target.platformRole === flags.platformRole
      if (alreadyPersisted) {
        return target
      }

      if (!isGlobalAdmin && isGlobalPlatformAdmin(target)) {
        const admins = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT "id"
          FROM "users"
          WHERE "platformRole" = 'GLOBAL_ADMIN' OR "isGlobalAdmin" = true
          ORDER BY "id"
          FOR UPDATE
        `)
        const remaining = admins.filter((admin) => admin.id !== targetUserId).length
        if (remaining < 1) {
          throw new ForbiddenError('LAST_GLOBAL_ADMIN', 'Cannot remove the last global administrator')
        }
      }

      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: flags,
        select: {
          id: true,
          email: true,
          displayName: true,
          isGlobalAdmin: true,
          platformRole: true
        }
      })
      await tx.auditLog.create({
        data: {
          actorId: requestUserId,
          subjectUserId: targetUserId,
          entityType: 'user',
          action: 'GLOBAL_ADMIN_TOGGLED',
          metadata: {
            previousIsGlobalAdmin: target.isGlobalAdmin,
            previousPlatformRole: target.platformRole,
            isGlobalAdmin,
            platformRole: flags.platformRole
          }
        }
      })
      return updated
    })
  }

  async getAdminLedger(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.ledgerEntry.findMany({
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
      take: 500,
      include: {
        circle: { select: { id: true, name: true } },
        user: { select: { id: true, email: true, displayName: true } }
      }
    })
  }

  async getAdminActivity(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
        id: true,
        circleId: true,
        actorId: true,
        subjectUserId: true,
        entityType: true,
        action: true,
        metadata: true,
        createdAt: true
      }
    })
  }

  async getAdminCircles(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.circle.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        status: true,
        country: true,
        sector: true,
        createdAt: true
      }
    })
  }

  async disableCircle(requestUserId: string, circleId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.$transaction(async (tx) => {
      const circle = await tx.circle.findUnique({ where: { id: circleId }, select: { id: true } })
      if (!circle) throw new NotFoundError('Circle not found')
      const updated = await tx.circle.update({
        where: { id: circleId },
        data: { status: 'closed' }
      })
      await tx.auditLog.create({
        data: {
          circleId,
          actorId: requestUserId,
          entityType: 'circle',
          action: 'CIRCLE_DISABLED',
          metadata: { status: 'closed' }
        }
      })
      return updated
    })
  }

  async deleteCircle(requestUserId: string, circleId: string) {
    const circleService = new CircleService(this.app)
    return circleService.adminDeleteCircle(requestUserId, circleId)
  }

  async getAdminProposals(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return this.app.prisma.proposal.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        circleId: true,
        title: true,
        status: true,
        createdAt: true
      },
      take: 500
    })
  }

  async disableProposal(requestUserId: string, proposalId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    const proposal = await this.app.prisma.proposal.findUnique({
      where: { id: proposalId },
      select: { circleId: true }
    })
    if (!proposal) throw new NotFoundError('Proposal not found')
    const proposalService = new ProposalService(this.app)
    return proposalService.adminDisableProposal(requestUserId, proposal.circleId, proposalId)
  }

  async deleteProposal(requestUserId: string, proposalId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    const proposal = await this.app.prisma.proposal.findUnique({
      where: { id: proposalId },
      select: { circleId: true }
    })
    if (!proposal) throw new NotFoundError('Proposal not found')
    const proposalService = new ProposalService(this.app)
    return proposalService.adminDeleteProposal(requestUserId, proposal.circleId, proposalId)
  }

  async getAdminMetrics(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    const [pendingVerifications, totalContributed, escrowBalance, activeCircles, activeProjects] = await Promise.all([
      this.app.prisma.contribution.count({ where: { status: 'pending' } }),
      // Gross: total ever verified (never decreases)
      this.app.prisma.contribution.aggregate({
        _sum: { amount: true },
        where: { status: 'verified' }
      }),
      // Net: sum of all ledger entries — CONTRIBUTION_VERIFIED are positive,
      // PROJECT_FUNDED are negative, so this equals current escrow balance.
      this.app.prisma.ledgerEntry.aggregate({ _sum: { amount: true } }),
      this.app.prisma.circle.count({ where: { status: 'active' } }),
      this.app.prisma.project.count({ where: { status: { in: ['approved', 'executing'] } } })
    ])

    return {
      pendingVerifications,
      totalContributed: Number(totalContributed._sum.amount ?? 0),
      escrowBalance: Number(escrowBalance._sum.amount ?? 0),
      activeCircles,
      activeProjects,
      currency: 'USD'
    }
  }

  async getAdminSystemHealth(requestUserId: string) {
    await this.ensureGlobalAdmin(requestUserId)
    return {
      api: 'healthy',
      database: 'healthy',
      checkedAt: new Date().toISOString()
    }
  }

  private async ensureGlobalAdmin(userId: string) {
    const user = await this.app.prisma.user.findUnique({
      where: { id: userId },
      select: { isGlobalAdmin: true, platformRole: true }
    })
    if (!isGlobalPlatformAdmin(user)) {
      throw new ForbiddenError('GLOBAL_ADMIN_REQUIRED', 'Global admin access required')
    }
  }
}
