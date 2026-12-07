import { Router } from 'express'
import { z } from 'zod'
import type { IdentityService } from '../identity/identity.service.js'
import { requireAuth } from '../middleware/auth.js'
import { boatSlug } from './booking.schemas.js'
import type { createCustomerService } from './customer.service.js'

const reviewInput = z.strictObject({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(1000),
})

export function createCustomerRouter(service: ReturnType<typeof createCustomerService>, identity: IdentityService) {
  const router = Router()
  const auth = requireAuth(identity)
  router.get('/boats/:slug/reviews', async (req, res) => {
    res.json(await service.reviews(boatSlug.parse(req.params.slug)))
  })
  router.post('/bookings/:id/review', auth, async (req, res) => {
    await service.review(req.user!.id, z.uuid().parse(req.params.id), reviewInput.parse(req.body))
    res.status(201).json({ reviewed: true })
  })
  router.use('/wishlist', auth, (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  router.get('/wishlist', async (req, res) => { res.json({ items: await service.wishlist(req.user!.id) }) })
  router.put('/wishlist/:slug', async (req, res) => {
    await service.save(req.user!.id, boatSlug.parse(req.params.slug), true)
    res.sendStatus(204)
  })
  router.delete('/wishlist/:slug', async (req, res) => {
    await service.save(req.user!.id, boatSlug.parse(req.params.slug), false)
    res.sendStatus(204)
  })
  return router
}
