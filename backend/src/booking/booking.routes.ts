import { Router } from 'express'
import type { IdentityService } from '../identity/identity.service.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { createBookingController } from './booking.controller.js'
import type { BookingService } from './booking.service.js'

export function createBookingRouter(service: BookingService, identity: IdentityService) {
  const router = Router()
  const controller = createBookingController(service)
  router.get('/boats', controller.discover)
  router.get('/boats/:slug/availability', controller.availability)
  const noStore: import('express').RequestHandler = (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  }
  const auth = requireAuth(identity)
  router.get('/bookings', noStore, auth, controller.history)
  router.post('/bookings', noStore, auth, requireRole('CUSTOMER'), controller.reserve)
  router.post('/bookings/:id/cancel', noStore, auth, controller.cancel)
  return router
}
