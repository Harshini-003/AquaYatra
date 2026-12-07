import { Router, type Request, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import type { IdentityService } from '../identity/identity.service.js'
import { requireAuth } from '../middleware/auth.js'
import { ApiError } from '../middleware/errors.js'
import { planInput, type Planner } from './planner.js'
import { checkoutResult, providerPayment, validSignature } from './razorpay.js'
import type { TravelService } from './travel.service.js'

const bookingId = z.uuid()
const ticketToken = z.string().regex(/^[a-f0-9]{48}$/)
const webhookHeader = z.object({ event: z.string() })
const capturedPayload = z.object({ payload: z.object({ payment: z.object({ entity: providerPayment }) }) })

export function razorpayWebhook(travel: TravelService, secret?: string): RequestHandler {
  return async (req, res) => {
    if (!secret) throw new ApiError(503, 'WEBHOOK_UNAVAILABLE', 'Payment webhooks are unavailable.')
    if (!Buffer.isBuffer(req.body) || !validSignature(req.body, secret, req.get('x-razorpay-signature') ?? '')) {
      throw new ApiError(400, 'INVALID_SIGNATURE', 'The webhook signature is invalid.')
    }
    let data: unknown
    try { data = JSON.parse(req.body.toString('utf8')) } catch {
      throw new ApiError(400, 'INVALID_JSON', 'Invalid webhook JSON.')
    }
    if (webhookHeader.parse(data).event === 'payment.captured') {
      await travel.webhook(capturedPayload.parse(data).payload.payment.entity)
    }
    res.sendStatus(204)
  }
}

function owner(req: Request) {
  if (!req.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
  return req.user.id
}

export function createTravelRouter(travel: TravelService, planner: Planner, identity: IdentityService) {
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { code: 'RATE_LIMITED', message: 'Please wait before planning another trip.' },
  })
  router.post('/planner', limiter, async (req, res) => { res.json(await planner(planInput.parse(req.body))) })
  router.get('/tickets/verify/:token', async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await travel.verifyTicket(ticketToken.parse(req.params.token)))
  })
  const auth = requireAuth(identity)
  const noStore: RequestHandler = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() }
  router.post('/bookings/:id/payment/order', noStore, auth, async (req, res) => {
    res.json(await travel.order(owner(req), bookingId.parse(req.params.id)))
  })
  router.post('/bookings/:id/payment/verify', noStore, auth, async (req, res) => {
    res.json(await travel.verify(owner(req), bookingId.parse(req.params.id), checkoutResult.parse(req.body)))
  })
  router.post('/bookings/:id/ticket', noStore, auth, async (req, res) => {
    res.json(await travel.ticket(owner(req), bookingId.parse(req.params.id)))
  })
  router.get('/notifications', noStore, auth, async (req, res) => { res.json({ items: await travel.notices(owner(req)) }) })
  router.post('/notifications/read', noStore, auth, async (req, res) => { await travel.readNotices(owner(req)); res.sendStatus(204) })
  return router
}
