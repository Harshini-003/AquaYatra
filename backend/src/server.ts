import { createApp } from './app.js'
import { createBookingRepository } from './booking/booking.repository.js'
import { createBookingService } from './booking/booking.service.js'
import { createCustomerRepository } from './booking/customer.repository.js'
import { createCustomerRouter } from './booking/customer.routes.js'
import { createCustomerService } from './booking/customer.service.js'
import { createCatalogRepository } from './catalog/catalog.repository.js'
import { createCatalogService } from './catalog/catalog.service.js'
import { loadConfig } from './config.js'
import { createDatabase } from './database.js'
import { createDashboardRepository } from './dashboard/dashboard.repository.js'
import { createDashboardService } from './dashboard/dashboard.service.js'
import { createManagementRepository } from './dashboard/management.repository.js'
import { createManagementService } from './dashboard/management.service.js'
import { createIdentityRepository } from './identity/identity.repository.js'
import { createRecoveryService } from './identity/recovery.service.js'
import { createIdentityService } from './identity/identity.service.js'
import { createPlanner } from './travel/planner.js'
import { createRazorpay } from './travel/razorpay.js'
import { createTravelService } from './travel/travel.service.js'

const config = loadConfig()
const database = createDatabase(config.DATABASE_URL)
const identity = createIdentityService(createIdentityRepository(database), config.AQUAYATRA_JWT_SECRET)
const deliveryUrl = config.RECOVERY_DELIVERY_URL
const publicOrigin = config.RECOVERY_PUBLIC_ORIGIN
const deliveryKey = config.RECOVERY_DELIVERY_KEY
const recovery = createRecoveryService(database, deliveryUrl && publicOrigin && deliveryKey ? async (email, token) => {
  const link = new URL('/reset-password', publicOrigin)
  link.hash = new URLSearchParams({ token }).toString()
  const response = await fetch(deliveryUrl, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${deliveryKey}` },
    body: JSON.stringify({ email, resetUrl: link.href, expiresInMinutes: 30 }),
  })
  if (!response.ok) throw new Error('Recovery delivery rejected')
} : undefined)
const catalog = createCatalogService(createCatalogRepository(database))
const booking = createBookingService(createBookingRepository(database), config.BOOKING_HOLD_MINUTES)
const dashboard = createDashboardService(createDashboardRepository(database))
const management = createManagementService(createManagementRepository(database))
const gateway = config.RAZORPAY_KEY_ID && config.RAZORPAY_KEY_SECRET
  ? createRazorpay(config.RAZORPAY_KEY_ID, config.RAZORPAY_KEY_SECRET) : undefined
const travel = {
  service: createTravelService(database, gateway),
  planner: createPlanner(catalog, config.GROQ_API_KEY, config.GROQ_MODEL),
  webhookSecret: gateway ? config.RAZORPAY_WEBHOOK_SECRET : undefined,
}
const origins = config.AQUAYATRA_ALLOWED_ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean)
const customerRouter = createCustomerRouter(createCustomerService(createCustomerRepository(database)), identity)
const server = createApp(identity, catalog, origins, booking, dashboard, travel, customerRouter, management, recovery).listen(config.PORT, config.HOST, () => {
  console.log(`AquaYatra API listening on http://${config.HOST}:${config.PORT}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(async error => {
      if (error) process.exitCode = 1
      await database.$disconnect()
    })
  })
}
