import type { FastifyPluginAsync } from 'fastify'
import { authGuard } from '../middleware/auth-guard.js'
import { DashboardService } from '../services/dashboard.service.js'

export const dashboardRoute: FastifyPluginAsync = async (fastify) => {
  const auth = { preHandler: [authGuard] }

  const dashboard = new DashboardService(fastify)
  const currentUserId = (request: { user: unknown }) =>
    (request.user as { id: string; email: string; isGlobalAdmin: boolean }).id

  fastify.get('/portfolio', auth, async (request, reply) => {
    const data = await dashboard.getPortfolio(currentUserId(request))
    return reply.send(data)
  })

  fastify.get('/portfolio/summary', auth, async (request, reply) => {
    const data = await dashboard.getPortfolioSummary(currentUserId(request))
    return reply.send(data)
  })

  fastify.get('/dashboard', auth, async (request, reply) => {
    const data = await dashboard.getDashboard(currentUserId(request))
    return reply.send(data)
  })
}
