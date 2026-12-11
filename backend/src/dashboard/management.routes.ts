import { raw, type Router } from 'express'
import { z } from 'zod'
import { ApiError } from '../middleware/errors.js'
import { numberId, paging, departurePrice, fleetInput, uuid } from './dashboard.schemas.js'
import type { ManagementService } from './management.service.js'

const account = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  currentPassword: z.string().max(72).refine(value => Buffer.byteLength(value) <= 72).optional(),
})

export function mountPublicBoatPhoto(router: Router, service: ManagementService) {
  router.get('/boat-photos/:slug', async (req, res) => {
    const slug = z.string().regex(/^[a-z0-9-]+$/).max(80).parse(req.params.slug)
    const photo = await service.photo(slug)
    if (!photo) throw new ApiError(404, 'PHOTO_NOT_FOUND', 'This boat has no uploaded image.')
    res.set('Cache-Control', 'no-cache').set('Cross-Origin-Resource-Policy', 'cross-origin')
      .type(photo.mimeType).send(Buffer.from(photo.bytes))
  })
}

export function mountDashboardManagement(router: Router, service: ManagementService) {
  router.patch('/account/profile', async (req, res) => {
    res.json(await service.updateProfile(req.user!.id, account.parse(req.body)))
  })
  router.patch('/admin/users/:id/status', async (req, res) => {
    await service.suspend(req.user!.id, uuid.parse(req.params.id), z.strictObject({ suspended: z.boolean() }).parse(req.body).suspended)
    res.sendStatus(204)
  })
  router.get('/admin/boats', async (req, res) => { res.json(await service.boats(paging.parse(req.query).page)) })
  router.patch('/admin/boats/:id', async (req, res) => {
    res.json(await service.editBoat(req.user!.id, numberId.parse(req.params.id), fleetInput.parse(req.body)))
  })
  router.patch('/admin/boats/:id/status', async (req, res) => {
    await service.archive(req.user!.id, numberId.parse(req.params.id), z.strictObject({ archived: z.boolean() }).parse(req.body).archived)
    res.sendStatus(204)
  })
  router.get('/admin/reviews', async (req, res) => { res.json(await service.reviews(paging.parse(req.query).page)) })
  router.patch('/admin/reviews/:id', async (req, res) => {
    await service.moderate(req.user!.id, uuid.parse(req.params.id), z.strictObject({ hidden: z.boolean() }).parse(req.body).hidden)
    res.sendStatus(204)
  })
  router.post('/operator/fleet/:id/archive', async (req, res) => {
    await service.archive(req.user!.id, numberId.parse(req.params.id), true, true)
    res.sendStatus(204)
  })
  router.get('/operator/reviews', async (req, res) => { res.json(await service.reviews(paging.parse(req.query).page, req.user!.id)) })
  router.patch('/operator/reviews/:id', async (req, res) => {
    const { reply } = z.strictObject({ reply: z.string().trim().min(1).max(1000).nullable() }).parse(req.body)
    await service.reply(req.user!.id, uuid.parse(req.params.id), reply)
    res.sendStatus(204)
  })
  router.put('/operator/fleet/:id/photo', raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '2mb', inflate: false }), async (req, res) => {
    if (!Buffer.isBuffer(req.body)) throw new ApiError(415, 'INVALID_IMAGE', 'Upload a PNG, JPEG or WebP image.')
    await service.setPhoto(req.user!.id, numberId.parse(req.params.id), req.body as Buffer)
    res.sendStatus(204)
  })
  router.delete('/operator/fleet/:id/photo', async (req, res) => {
    await service.setPhoto(req.user!.id, numberId.parse(req.params.id))
    res.sendStatus(204)
  })
  router.patch('/operator/fleet/:id/schedule/:slotId/price', async (req, res) => {
    await service.updateDeparturePrice(req.user!.id, numberId.parse(req.params.id), numberId.parse(req.params.slotId),
      z.strictObject({ price: departurePrice }).parse(req.body).price)
    res.sendStatus(204)
  })
}
