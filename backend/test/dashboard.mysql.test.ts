import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createBookingRepository } from '../src/booking/booking.repository.js'
import { createBookingService } from '../src/booking/booking.service.js'
import { createCatalogRepository } from '../src/catalog/catalog.repository.js'
import { createCatalogService } from '../src/catalog/catalog.service.js'
import { createDashboardRepository } from '../src/dashboard/dashboard.repository.js'
import { createDashboardService } from '../src/dashboard/dashboard.service.js'
import { createManagementRepository } from '../src/dashboard/management.repository.js'
import { createManagementService } from '../src/dashboard/management.service.js'
import { createDatabase } from '../src/database.js'
import { createIdentityRepository } from '../src/identity/identity.repository.js'
import { createIdentityService } from '../src/identity/identity.service.js'

const url = process.env.AQUAYATRA_BOOKING_TEST_DATABASE_URL
const secret = randomUUID()
const regionSlug = `dashboard-${randomUUID()}`
const root = '/api/v1/dashboard'

describe.skipIf(!url)('MySQL dashboard workflow', () => {
  let database: ReturnType<typeof createDatabase>
  let app: ReturnType<typeof createApp>
  const accounts: string[] = []
  let destinationId: number
  let admin: string
  let operator: string
  let other: string
  let customer: string

  function authorized(method: 'get' | 'post' | 'patch' | 'delete' | 'put', path: string, id: string) {
    const token = jwt.sign({}, secret, { subject: id, issuer: 'aquayatra-api', audience: 'aquayatra-web', expiresIn: '5m' })
    return request(app)[method](path).set('Authorization', `Bearer ${token}`)
  }

  beforeAll(async () => {
    database = createDatabase(url!)
    const catalog = createCatalogService(createCatalogRepository(database))
    const identity = createIdentityService(createIdentityRepository(database), secret)
    const booking = createBookingService(createBookingRepository(database))
    const dashboard = createDashboardService(createDashboardRepository(database))
    const management = createManagementService(createManagementRepository(database))
    app = createApp(identity, catalog, [], booking, dashboard, undefined, undefined, management)
    await database.region.create({ data: { slug: regionSlug, name: 'Dashboard test', kind: 'STATE' } })
    const destination = await database.destination.create({ data: {
      regionSlug, slug: 'local-guide', name: 'Test destination', type: 'Private trips', image: 'kerala',
      alt: 'Test image', description: 'Test destination summary', detail: 'Test guide detail', displayOrder: 999,
    } })
    destinationId = destination.id
    for (const role of ['ADMIN', 'CUSTOMER', 'CUSTOMER', 'CUSTOMER'] as const) {
      const account = await database.user.create({ data: {
        name: 'Test user', email: `${randomUUID()}@example.invalid`, passwordHash: 'unused-fixture', role,
      } })
      accounts.push(account.id)
    }
    ;[admin, operator, other, customer] = accounts
  }, 15000)

  afterAll(async () => {
    if (!database) return
    try {
      const where = { boat: { destinationId } }
      if (destinationId) {
        await database.payment.deleteMany({ where: { booking: { slot: where } } })
        await database.booking.deleteMany({ where: { slot: where } })
        await database.availabilitySlot.deleteMany({ where })
        await database.boat.deleteMany({ where: { destinationId } })
        await database.destination.delete({ where: { id: destinationId } })
      }
      await database.auditEvent.deleteMany({ where: { actorId: { in: accounts } } })
      await database.operatorProfile.deleteMany({ where: { userId: { in: accounts } } })
      await database.user.deleteMany({ where: { id: { in: accounts } } })
      await database.region.deleteMany({ where: { slug: regionSlug } })
    } finally {
      await database.$disconnect()
    }
  }, 15000)

  it('authorizes all roles, scopes the fleet, and computes overlap-safe analytics', async () => {
    await request(app).get(`${root}/admin/users`).expect(401)
    await authorized('get', `${root}/admin/users`, operator).expect(403)
    await authorized('get', `${root}/operator/fleet`, operator).expect(403)
    await authorized('post', `${root}/application`, operator).send({ business: 'Private trips' }).expect(201)
    await authorized('post', `${root}/application`, operator).send({ business: 'Duplicate' }).expect(409)
    await authorized('patch', `${root}/admin/applications/${operator}`, operator).send({ status: 'APPROVED' }).expect(403)
    await authorized('patch', `${root}/admin/applications/${operator}`, admin).send({ status: 'APPROVED' }).expect(200)
    await authorized('patch', `${root}/admin/applications/${operator}`, admin).send({ status: 'REJECTED' }).expect(409)
    await authorized('post', `${root}/application`, other).send({ business: 'Other operator' }).expect(201)
    await authorized('patch', `${root}/admin/applications/${other}`, admin).send({ status: 'REJECTED' }).expect(200)
    await authorized('get', `${root}/operator/fleet`, other).expect(403)
    await authorized('post', `${root}/application`, other).send({ business: 'Updated application' }).expect(201)
    await authorized('patch', `${root}/admin/applications/${other}`, admin).send({ status: 'APPROVED' }).expect(200)
    const boatInput = { name: 'Dashboard Cruiser', description: 'A test charter', capacity: 4, amenities: 'Covered deck' }
    const boat = (await authorized('post', `${root}/operator/fleet`, operator).send({ ...boatInput, destinationId }).expect(201)).body
    await authorized('get', `${root}/operator/fleet`, other).expect(200, { items: [], hasMore: false })
    await authorized('patch', `${root}/operator/fleet/${boat.id}`, other).send(boatInput).expect(404)
    const schedule = `${root}/operator/fleet/${boat.id}/schedule`
    await authorized('get', schedule, other).expect(404)
    const start = Date.now() + 72 * 3600000
    const iso = (hours: number) => new Date(start + hours * 3600000).toISOString()
    const slot = (await authorized('post', schedule, operator)
      .send({ startAt: iso(0), endAt: iso(2), price: '2000.50' }).expect(201)).body
    await authorized('post', schedule, operator).send({ startAt: iso(1), endAt: iso(3), price: '1500.00' }).expect(201)
    const spare = (await authorized('post', schedule, operator)
      .send({ startAt: iso(5), endAt: iso(6), price: '2000' }).expect(201)).body
    await authorized('delete', `${schedule}/${spare.id}`, other).expect(404)
    await authorized('delete', `${schedule}/${spare.id}`, operator).expect(204)
    const booking = (await authorized('post', '/api/v1/bookings', customer)
      .send({ slotId: slot.id, guests: 3, requestKey: randomUUID() }).expect(201)).body
    await authorized('patch', `${root}/operator/fleet/${boat.id}`, operator).send({ ...boatInput, capacity: 2 }).expect(409)
    await authorized('delete', `${schedule}/${slot.id}`, operator).expect(409)
    await authorized('post', `${root}/operator/bookings/${booking.id}/cancel`, other).expect(404)
    const analytics = (await authorized('get', `${root}/operator/analytics`, operator).expect(200)).body
    expect(analytics).toMatchObject({ offeredHours: 3, reservedHours: 2, occupancyPercent: 66.7, reservedValue: '2000.50', demoReservedValue: '0.00', capturedTestValue: '0.00' })
    await database.payment.create({ data: {
      bookingId: booking.id, orderId: randomUUID(), paymentId: randomUUID(),
      amountMinor: 200050, status: 'PAID', capturedAt: new Date(Date.now() - 1000),
    } })
    expect((await authorized('get', `${root}/operator/analytics`, operator).expect(200)).body.capturedTestValue).toBe('2000.50')
    expect((await authorized('get', `${root}/operator/analytics`, other).expect(200)).body).toMatchObject({ reservedValue: '0.00', capturedTestValue: '0.00' })
    const platform = (await authorized('get', `${root}/admin/analytics`, admin).expect(200)).body
    expect(platform.reservedValue).toBe('2000.50')
    await database.payment.delete({ where: { bookingId: booking.id } })
    const archive = `${root}/operator/fleet/${boat.id}/archive`
    await authorized('post', archive, customer).expect(403)
    await authorized('post', archive, other).expect(404)
    await authorized('post', archive, operator).expect(204)
    await authorized('post', archive, operator).expect(204)
    const savedBooking = await database.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { slot: { include: { boat: true } } } })
    expect(savedBooking.slot.boat.archived).toBe(true)
    expect(savedBooking.slot.startAt.toISOString()).toBe(iso(0))
    await authorized('patch', `${root}/admin/boats/${boat.id}/status`, admin).send({ archived: false }).expect(204)
    await authorized('post', `${root}/operator/bookings/${booking.id}/cancel`, operator).expect(200)
    expect((await authorized('get', '/api/v1/bookings', customer).expect(200)).body.items[0].status).toBe('CANCELLED')
    expect((await authorized('get', `${root}/operator/analytics`, operator).expect(200)).body)
      .toMatchObject({ reservedValue: '0.00', occupancyPercent: 0 })
    await authorized('patch', `${root}/admin/destinations/${destinationId}`, admin)
      .send({ name: 'Edited guide', description: 'Revised summary', detail: 'Revised guide details' }).expect(200)
    const audit = await authorized('get', `${root}/admin/audit`, admin).expect(200)
    expect(audit.body.items.map((item: { action: string }) => item.action)).toEqual(expect.arrayContaining([
      'OPERATOR_APPROVED', 'OPERATOR_REJECTED', 'BOOKING_CANCELLED', 'DESTINATION_UPDATED', 'BOAT_ARCHIVED',
    ]))
    const identity = await database.user.findUniqueOrThrow({ where: { id: customer } })
    await authorized('patch', `${root}/account/profile`, customer).send({ name: 'Updated traveler', email: identity.email }).expect(200)
    await authorized('patch', `${root}/account/profile`, customer).send({ name: 'Updated traveler', email: 'changed@example.invalid' }).expect(400)
    const userStatus = `${root}/admin/users/${customer}/status`
    await authorized('patch', userStatus, operator).send({ suspended: true }).expect(403)
    await authorized('patch', userStatus, admin).send({ suspended: true }).expect(204)
    await authorized('get', '/api/v1/auth/me', customer).expect(401)
    const filtered = await authorized('get', `${root}/admin/users`, admin)
      .query({ q: identity.email, role: 'CUSTOMER', status: 'suspended', page: 1 }).expect(200)
    expect(filtered.body.items).toMatchObject([{ id: customer, name: 'Updated traveler' }])
    await authorized('patch', userStatus, admin).send({ suspended: false }).expect(204)
    await authorized('get', '/api/v1/auth/me', customer).expect(200)

    const image = `${root}/operator/fleet/${boat.id}/photo`
    const publicPhoto = `${root}/boat-photos/${boat.slug}`
    const firstPhoto = readFileSync(new URL('../../frontend/public/photos/kerala.jpg', import.meta.url))
    const secondPhoto = readFileSync(new URL('../../frontend/public/photos/kashmir.jpg', import.meta.url))
    await authorized('put', image, other).type('image/jpeg').send(firstPhoto).expect(404)
    await authorized('put', image, operator).type('image/jpeg').send(Buffer.from('invalid')).expect(415)
    await authorized('put', image, operator).type('image/jpeg').send(Buffer.alloc(2 * 1024 * 1024 + 1)).expect(413)
    await authorized('put', image, operator).type('image/jpeg').send(firstPhoto).expect(204)
    expect((await request(app).get(publicPhoto).expect(200).expect('Content-Type', /image\/jpeg/)).body).toEqual(firstPhoto)
    await authorized('put', image, operator).type('image/jpeg').send(secondPhoto).expect(204)
    expect((await request(app).get(publicPhoto).expect(200)).body).toEqual(secondPhoto)
    await authorized('delete', image, operator).expect(204)
    await request(app).get(publicPhoto).expect(404)

    const unbooked = await database.availabilitySlot.findFirstOrThrow({ where: { boatId: boat.id, id: { not: slot.id } } })
    await authorized('patch', `${schedule}/${slot.id}/price`, operator).send({ price: '1900.25' }).expect(409)
    await authorized('patch', `${schedule}/${unbooked.id}/price`, operator).send({ price: '1900.25' }).expect(204)
    const manageBoat = `${root}/admin/boats/${boat.id}`
    await authorized('patch', manageBoat, admin).send({ ...boatInput, amenities: 'Covered deck and seating' }).expect(200)
    await authorized('patch', `${manageBoat}/status`, admin).send({ archived: true }).expect(204)
    await request(app).get(`/api/v1/boats/${boat.slug}/availability`).expect(404)
    await authorized('post', '/api/v1/bookings', customer)
      .send({ slotId: unbooked.id, guests: 1, requestKey: randomUUID() }).expect(409)
    await authorized('patch', `${manageBoat}/status`, admin).send({ archived: false }).expect(204)
    await request(app).get(`/api/v1/boats/${boat.slug}/availability`).expect(200)

    const completedSlot = await database.availabilitySlot.create({ data: { boatId: boat.id, price: 2000,
      startAt: new Date(Date.now() - 86400000 * 2), endAt: new Date(Date.now() - 86400000) } })
    const completed = await database.booking.create({ data: { customerId: customer, slotId: completedSlot.id, requestKey: randomUUID(), guests: 2, total: 2000 } })
    await database.review.create({ data: { bookingId: completed.id, rating: 4, comment: 'Wonderful trip' } })
    await authorized('patch', `${root}/operator/reviews/${completed.id}`, other).send({ reply: 'Thank you' }).expect(404)
    await authorized('patch', `${root}/operator/reviews/${completed.id}`, operator).send({ reply: 'Thank you' }).expect(204)
    await authorized('patch', `${root}/admin/reviews/${completed.id}`, admin).send({ hidden: true }).expect(204)
    await authorized('get', `${root}/operator/reviews`, operator).expect(200, { items: [], hasMore: false })
    await authorized('patch', `${root}/admin/reviews/${completed.id}`, admin).send({ hidden: false }).expect(204)
    expect((await authorized('get', `${root}/operator/reviews`, operator).expect(200)).body.items)
      .toMatchObject([{ operatorReply: 'Thank you', comment: 'Wonderful trip' }])
  }, 30000)
})
