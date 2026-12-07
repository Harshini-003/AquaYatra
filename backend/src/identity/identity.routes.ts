import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { requireAuth } from '../middleware/auth.js'
import { createIdentityController } from './identity.controller.js'
import { recoveryRequestSchema, recoveryResetSchema } from './identity.schemas.js'
import type { RecoveryService } from './recovery.service.js'
import type { IdentityService } from './identity.service.js'

export function createIdentityRouter(service: IdentityService, recovery?: RecoveryService) {
  const router = Router()
  const controller = createIdentityController(service)
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' },
  })
  router.post('/register', limiter, controller.register)
  router.post('/login', limiter, controller.login)
  if (recovery) {
    const recoveryLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false })
    router.post('/password/forgot', recoveryLimit, (request, response) => {
      const { email } = recoveryRequestSchema.parse(request.body)
      response.set('Cache-Control', 'no-store').sendStatus(202)
      void recovery.request(email).catch(() => console.error('Password recovery delivery failed'))
    })
    router.post('/password/reset', recoveryLimit, async (request, response) => {
      const { token, password } = recoveryResetSchema.parse(request.body)
      await recovery.reset(token, password)
      response.set('Cache-Control', 'no-store').sendStatus(204)
    })
  }
  router.get('/me', requireAuth(service), controller.me)
  return router
}
