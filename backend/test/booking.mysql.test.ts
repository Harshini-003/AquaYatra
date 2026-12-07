import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createBookingRepository } from '../src/booking/booking.repository.js'
import { createBookingService } from '../src/booking/booking.service.js'
import { createCustomerRepository } from '../src/booking/customer.repository.js'
import { createCustomerRouter } from '../src/booking/customer.routes.js'
import { createCustomerService } from '../src/booking/customer.service.js'
import { createCatalogRepository } from '../src/catalog/catalog.repository.js'
import { createCatalogService } from '../src/catalog/catalog.service.js'
import { createDatabase } from '../src/database.js'
import { createIdentityRepository } from '../src/identity/identity.repository.js'
import { createIdentityService } from '../src/identity/identity.service.js'

const url = process.env.AQUAYATRA_BOOKING_TEST_DATABASE_URL
const secret = randomUUID()
const fixture = `race-${randomUUID()}`

describe.skipIf(!url)('MySQL reservation concurrency through Express', () => {
  let database: ReturnType<typeof createDatabase>
  let app: ReturnType<typeof createApp>
  const customerIds: string[] = []
  let destinationId: number | undefined
  let boatId: number | undefined
  const slots: number[] = []
  let administrator: string

  function auth(id: string) {
    return `Bearer ${jwt.sign({}, secret, {
      subject: id, issuer: 'aquayatra-api', audience: 'aquayatra-web', expiresIn: '5m',
    })}`
  }

  const reserve = (id: string, slotId: number, requestKey = randomUUID(), guests = 2) =>
    request(app).post('/api/v1/bookings').set('Authorization', auth(id)).send({ slotId, guests, requestKey })
  const cancel = (id: string, bookingId: string) =>
    request(app).post(`/api/v1/bookings/${bookingId}/cancel`).set('Authorization', auth(id))
  const availability = () => request(app).get(`/api/v1/boats/${fixture}/availability`).expect(200)

  beforeAll(async () => {
    database = createDatabase(url!)
    const catalog = createCatalogService(createCatalogRepository(database))
    const identity = createIdentityService(createIdentityRepository(database), secret)
    const booking = createBookingService(createBookingRepository(database))
    const customer = createCustomerRouter(createCustomerService(createCustomerRepository(database)), identity)
    app = createApp(identity, catalog, [], booking, undefined, undefined, customer)
    await database.region.create({
      data: { slug: fixture, name: 'Race test region', kind: 'STATE' },
    })
    const destination = await database.destination.create({
      data: {
        regionSlug: fixture, slug: fixture, name: 'Concurrency Lake', type: 'Private trips', image: 'kerala',
        alt: 'Test photo', description: 'Fixture', detail: 'Fixture', displayOrder: 999,
      },
    })
    destinationId = destination.id
    const boat = await database.boat.create({
      data: { destinationId, slug: fixture, name: 'Race boat', capacity: 4, description: 'Concurrency fixture' },
    })
    boatId = boat.id
    for (const role of ['CUSTOMER', 'CUSTOMER', 'ADMIN'] as const) {
      const user = await database.user.create({
        data: { name: 'Race tester', email: `${randomUUID()}@example.invalid`, passwordHash: 'unused-fixture', role },
      })
      customerIds.push(user.id)
      if (role === 'ADMIN') administrator = user.id
    }
    const base = Date.now() + 48 * 3600000
    for (const [start, end] of [[0, 2], [1, 3], [2, 4], [5, 6], [7, 8], [-72, -71]]) {
      const slot = await database.availabilitySlot.create({ data: {
        boatId, startAt: new Date(base + start * 3600000), endAt: new Date(base + end * 3600000), price: '2450.50',
      } })
      slots.push(slot.id)
    }
  }, 15000)

  afterAll(async () => {
    if (!database) return
    try {
      if (slots.length) await database.booking.deleteMany({ where: { slotId: { in: slots } } })
      if (boatId) {
        await database.availabilitySlot.deleteMany({ where: { boatId } })
        await database.boat.delete({ where: { id: boatId } })
      }
      if (destinationId) await database.destination.delete({ where: { id: destinationId } })
      await database.region.deleteMany({ where: { slug: fixture } })
      await database.user.deleteMany({ where: { id: { in: customerIds } } })
    } finally {
      await database.$disconnect()
    }
  }, 15000)

  it('allows one same-slot winner, protects ownership, and releases inventory on cancellation', async () => {
    const replies = await Promise.all(customerIds.slice(0, 2).map(id => reserve(id, slots[3])))
    expect(replies.map(reply => reply.status).sort()).toEqual([201, 409])
    const winner = replies.findIndex(reply => reply.status === 201)
    const id = replies[winner].body.id
    const owner = customerIds[winner]
    const other = customerIds[1 - winner]
    expect(replies[winner].body.total).toBe('2450.50')
    const occupied = await availability()
    expect(occupied.body.slots.find((slot: { id: number }) => slot.id === slots[3]).available).toBe(false)
    await cancel(other, id).expect(404)
    await request(app).get('/api/v1/bookings').set('Authorization', auth(other)).expect(200, { items: [], hasMore: false })
    const cancelled = await Promise.all([cancel(owner, id), cancel(owner, id)])
    expect(cancelled.map(reply => reply.status)).toEqual([200, 200])
    expect(cancelled[0].body.cancelledAt).toBe(cancelled[1].body.cancelledAt)
    const history = await request(app).get('/api/v1/bookings').set('Authorization', auth(owner)).expect(200)
    expect(history.body.items).toMatchObject([{ id, status: 'CANCELLED' }])
    const released = await availability()
    expect(released.body.slots.find((slot: { id: number }) => slot.id === slots[3]).available).toBe(true)
    await reserve(other, slots[3]).expect(201)
  })

  it('rejects overlapping slots on the same boat and allows adjacent departures', async () => {
    const replies = await Promise.all([reserve(customerIds[0], slots[0]), reserve(customerIds[1], slots[1])])
    expect(replies.map(reply => reply.status).sort()).toEqual([201, 409])
    const winner = replies.findIndex(reply => reply.status === 201)
    if (winner === 1) {
      await cancel(customerIds[1], replies[1].body.id).expect(200)
      await reserve(customerIds[0], slots[0]).expect(201)
    }
    await reserve(customerIds[1], slots[2]).expect(201)
    const active = await database.booking.count({ where: { slotId: { in: slots.slice(0, 3) }, status: 'RESERVED' } })
    expect(active).toBe(2)
    const available = await availability()
    expect(available.body.slots.find((slot: { id: number }) => slot.id === slots[1]).available).toBe(false)
  })

  it('replays simultaneous idempotent requests and enforces the database active-slot constraint', async () => {
    const key = randomUUID()
    const [first, second] = await Promise.all([reserve(customerIds[0], slots[4], key), reserve(customerIds[0], slots[4], key)])
    expect([first.status, second.status].sort()).toEqual([200, 201])
    expect(first.body.id).toBe(second.body.id)
    await reserve(customerIds[0], slots[4], key, 3).expect(409)
    await expect(database.booking.create({ data: {
      customerId: customerIds[1], slotId: slots[4], requestKey: randomUUID(), guests: 1, total: '1.00',
    } })).rejects.toMatchObject({ code: 'P2002' })
    await cancel(customerIds[0], first.body.id).expect(200)
    const replay = await reserve(customerIds[0], slots[4], key).expect(200)
    expect(replay.body.status).toBe('CANCELLED')
  })

  it('enforces discovery filters, validation, schedules and customer-only access', async () => {
    const results = await request(app).get('/api/v1/boats').query({ region: fixture, guests: 4, q: 'Concurrency Lake' }).expect(200)
    expect(results.body.items).toMatchObject([{ slug: fixture, capacity: 4 }])
    await request(app).get('/api/v1/boats').query({ guests: 0 }).expect(400)
    await request(app).get('/api/v1/bookings').expect(401)
    await reserve(administrator, slots[4]).expect(403)
    await reserve(customerIds[0], slots[4], randomUUID(), 5).expect(400)
    await reserve(customerIds[0], slots[5]).expect(409)
  })

  it('isolates wishlists and permits one review per completed owned booking', async () => {
    const wishlist = '/api/v1/wishlist'
    await request(app).get(wishlist).expect(401)
    const own = auth(customerIds[0])
    const other = auth(customerIds[1])
    await request(app).put(`${wishlist}/${fixture}`).set('Authorization', own).expect(204)
    await request(app).put(`${wishlist}/${fixture}`).set('Authorization', own).expect(204)
    expect((await request(app).get(wishlist).set('Authorization', own).expect(200)).body.items).toHaveLength(1)
    await request(app).delete(`${wishlist}/${fixture}`).set('Authorization', other).expect(204)
    await request(app).get(wishlist).set('Authorization', other).expect(200, { items: [] })
    expect((await request(app).get(wishlist).set('Authorization', own).expect(200)).body.items).toHaveLength(1)
    await request(app).delete(`${wishlist}/${fixture}`).set('Authorization', own).expect(204)
    await request(app).get(wishlist).set('Authorization', own).expect(200, { items: [] })
    const completed = await database.booking.create({ data: {
      customerId: customerIds[0], slotId: slots[5], requestKey: randomUUID(), guests: 1, total: '2450.50',
    } })
    const cancelled = await database.booking.create({ data: {
      customerId: customerIds[1], slotId: slots[5], requestKey: randomUUID(), guests: 1, total: '2450.50',
      status: 'CANCELLED', cancelledAt: new Date(),
    } })
    const review = (id: string, authorization?: string, rating = 4) => {
      const req = request(app).post(`/api/v1/bookings/${id}/review`).send({ rating, comment: 'Excellent trip' })
      return authorization ? req.set('Authorization', authorization) : req
    }
    await review(completed.id).expect(401)
    await review(completed.id, other).expect(404)
    await review(completed.id, own, 6).expect(400)
    await review(cancelled.id, other).expect(409)
    const upcoming = await database.booking.findFirstOrThrow({ where: { customerId: customerIds[0], slotId: slots[0] } })
    await review(upcoming.id, own).expect(409)
    const results = await Promise.all([review(completed.id, own), review(completed.id, own)])
    expect(results.map(result => result.status).sort()).toEqual([201, 409])
    const ratings = await request(app).get(`/api/v1/boats/${fixture}/reviews`).expect(200)
    expect(ratings.body).toMatchObject({ average: 4, count: 1, items: [{ rating: 4, comment: 'Excellent trip' }] })
    expect(ratings.body.items[0]).not.toHaveProperty('bookingId')
  })
})
