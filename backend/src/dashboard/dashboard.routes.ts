import { Router } from 'express'
import type { IdentityService } from '../identity/identity.service.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { ApiError } from '../middleware/errors.js'
import { createDashboardController } from './dashboard.controller.js'
import type { DashboardService } from './dashboard.service.js'
import { mountDashboardManagement, mountPublicBoatPhoto } from './management.routes.js'
import type { ManagementService } from './management.service.js'

export function createDashboardRouter(dashboard: DashboardService, identity: IdentityService, management?: ManagementService) {
  const router = Router()
  const controller = createDashboardController(dashboard)
  if (management) mountPublicBoatPhoto(router, management)
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() }, requireAuth(identity))
  router.get('/application', controller.profile)
  router.post('/application', requireRole('CUSTOMER'), controller.apply)

  router.use('/operator', requireRole('OPERATOR'), async (req, _res, next) => {
    const profile = await dashboard.profile(req.user!.id)
    if (profile?.status !== 'APPROVED') throw new ApiError(403, 'APPROVAL_REQUIRED', 'Operator approval is required.')
    next()
  })
  router.get('/operator/destinations', controller.options)
  router.get('/operator/fleet', controller.fleet)
  router.post('/operator/fleet', controller.createBoat)
  router.patch('/operator/fleet/:id', controller.editBoat)
  router.get('/operator/fleet/:id/schedule', controller.schedule)
  router.post('/operator/fleet/:id/schedule', controller.addSlot)
  router.delete('/operator/fleet/:id/schedule/:slotId', controller.removeSlot)

  router.use('/admin', requireRole('ADMIN'))
  router.get('/admin/applications', controller.applications)
  router.patch('/admin/applications/:id', controller.review)
  router.get('/admin/users', controller.users)
  router.get('/admin/destinations', controller.options)
  router.patch('/admin/destinations/:id', controller.editDestination)
  router.get('/admin/audit', controller.audit)
  router.get('/admin/payments', controller.payments)
  if (management) mountDashboardManagement(router, management)
  for (const prefix of ['/operator', '/admin']) {
    router.get(`${prefix}/bookings`, controller.bookings)
    router.post(`${prefix}/bookings/:id/cancel`, controller.cancel)
    router.get(`${prefix}/analytics`, controller.analytics)
  }
  return router
}
