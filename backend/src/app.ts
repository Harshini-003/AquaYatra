import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import swagger from 'swagger-ui-dist'
import { createBookingRouter } from './booking/booking.routes.js'
import type { BookingService } from './booking/booking.service.js'
import { createCatalogRouter } from './catalog/catalog.routes.js'
import type { CatalogService } from './catalog/catalog.service.js'
import { createDashboardRouter } from './dashboard/dashboard.routes.js'
import type { DashboardService } from './dashboard/dashboard.service.js'
import type { ManagementService } from './dashboard/management.service.js'
import type { RecoveryService } from './identity/recovery.service.js'
import { createIdentityRouter } from './identity/identity.routes.js'
import type { IdentityService } from './identity/identity.service.js'
import { ApiError, handleError } from './middleware/errors.js'
import { openapi } from './openapi.js'
import type { Planner } from './travel/planner.js'
import { createTravelRouter, razorpayWebhook } from './travel/travel.routes.js'
import type { TravelService } from './travel/travel.service.js'

export function createApp(identity: IdentityService, catalog: CatalogService, allowedOrigins: string[], booking?: BookingService, dashboard?: DashboardService, travel?: { service: TravelService; planner: Planner; webhookSecret?: string }, customerRouter?: express.Router, management?: ManagementService, recovery?: RecoveryService) {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: allowedOrigins }))
  if (travel) {
    app.post('/api/v1/webhooks/razorpay', express.raw({ type: 'application/json', limit: '64kb', inflate: false }), razorpayWebhook(travel.service, travel.webhookSecret))
  }
  app.use(express.json({ limit: '16kb' }))

  app.get('/api/v1/health', (_request, response) => response.json({ status: 'UP' }))
  app.use('/api/v1/auth', createIdentityRouter(identity, recovery))
  app.use('/api/v1/catalog', createCatalogRouter(catalog))
  if (booking) app.use('/api/v1', createBookingRouter(booking, identity))
  if (customerRouter) app.use('/api/v1', customerRouter)
  if (dashboard) app.use('/api/v1/dashboard', createDashboardRouter(dashboard, identity, management))
  if (travel) app.use('/api/v1', createTravelRouter(travel.service, travel.planner, identity))
  app.get('/api/v1/openapi.json', (_request, response) => response.json(openapi))

  app.get('/docs/', (_request, response) => {
    response.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>AquaYatra API</title>
<link rel="stylesheet" href="/docs/swagger-ui.css"></head>
<body><div id="swagger-ui"></div>
<script defer src="/docs/swagger-ui-bundle.js"></script>
<script defer src="/docs/config.js"></script></body></html>`)
  })
  app.get('/docs/config.js', (_request, response) => {
    response.type('application/javascript').send("SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#swagger-ui', validatorUrl: null });")
  })
  app.use('/docs', express.static(swagger.getAbsoluteFSPath(), { index: false }))

  app.use((_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.')))
  app.use(handleError)
  return app
}
