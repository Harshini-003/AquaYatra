import { createHmac, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { createBookingRepository } from '../src/booking/booking.repository.js'
import { createBookingService } from '../src/booking/booking.service.js'
import { createCatalogRepository } from '../src/catalog/catalog.repository.js'
import { createCatalogService } from '../src/catalog/catalog.service.js'
import { createDashboardRepository } from '../src/dashboard/dashboard.repository.js'
import { createDashboardService } from '../src/dashboard/dashboard.service.js'
import { createDatabase } from '../src/database.js'
import { createIdentityRepository } from '../src/identity/identity.repository.js'
import { createIdentityService } from '../src/identity/identity.service.js'
import { createPlanner } from '../src/travel/planner.js'
import { createRazorpay, validSignature } from '../src/travel/razorpay.js'
import { createTravelService } from '../src/travel/travel.service.js'

const url = process.env.AQUAYATRA_BOOKING_TEST_DATABASE_URL
const secret = randomUUID()
const webhookSecret = randomUUID()
const paymentSecret = randomUUID()
const sign = (message: string, key: string) => createHmac('sha256', key).update(message).digest('hex')

it('rejects live Razorpay credentials and only accepts the expected signature', () => {
  expect(() => createRazorpay('rzp_live_example', paymentSecret)).toThrow(/test-mode/)
  const body = '{"event":"payment.captured"}'
  expect(validSignature(body, webhookSecret, sign(body, webhookSecret))).toBe(true)
  expect(validSignature(body + ' ', webhookSecret, sign(body, webhookSecret))).toBe(false)
  expect(validSignature(body, webhookSecret, 'invalid')).toBe(false)
})

it('looks up a stable receipt before creating its test order and reuses a matching upstream order', async () => {
  const receipt = randomUUID()
  const order = { id: 'order_fixture', receipt, amount: 12500, currency: 'INR' }
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ items: [] }))
    .mockResolvedValueOnce(Response.json(order))
    .mockResolvedValueOnce(Response.json({ items: [order] }))
  vi.stubGlobal('fetch', fetchMock)
  try {
    const gateway = createRazorpay('rzp_test_fixture', paymentSecret)
    await expect(gateway.order(receipt, 12500)).resolves.toBe(order.id)
    await expect(gateway.order(receipt, 12500)).resolves.toBe(order.id)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('receipt')).toBe(receipt)
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ receipt, amount: 12500, currency: 'INR' })
  } finally { vi.unstubAllGlobals() }
})

it('accepts validated Groq plans and falls back when the upstream response is malformed', async () => {
  const catalog = { listDestinations: async () => [{ regionSlug: 'kerala', name: 'Alappuzha', type: 'Houseboats', detail: 'Backwater guide', description: 'Waterside day' }] } as never
  const plan = createPlanner(catalog, 'fixture-key')
  const input = { region: 'kerala', days: 1, guests: 2, pace: 'balanced' } as const
  const mock = vi.fn()
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({
      title: 'A day in Alappuzha', days: [{ title: 'Backwaters', activities: ['Walk along the canal.'] }],
    }) } }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{bad}' } }] }))
  vi.stubGlobal('fetch', mock)
  try {
    await expect(plan(input)).resolves.toMatchObject({ source: 'groq' })
    await expect(plan(input)).resolves.toMatchObject({ source: 'local' })
    expect(mock.mock.calls[0][0]).toBe('https://api.groq.com/openai/v1/chat/completions')
  } finally { vi.unstubAllGlobals() }
})

describe.skipIf(!url)('MySQL Razorpay and ticket workflows', () => {
  let database: ReturnType<typeof createDatabase>
  let app: ReturnType<typeof createApp>
  const customerIds: string[] = []
  const slotIds: number[] = []
  let boatId: number | undefined
  const fixture = `payment-${randomUUID()}`
  const order = vi.fn(async (receipt: string) => `order_${receipt.replaceAll('-', '')}`)
  const payment = vi.fn()
  const gateway = { keyId: 'rzp_test_fixture', order, payment,
    verify: (id: string, data: { paymentId: string; signature: string }) => validSignature(`${id}|${data.paymentId}`, paymentSecret, data.signature) }

  function auth(id: string) {
    return `Bearer ${jwt.sign({}, secret, { subject: id, issuer: 'aquayatra-api', audience: 'aquayatra-web', expiresIn: '5m' })}`
  }

  const checkout = (bookingId: string, person = 0) =>
    request(app).post(`/api/v1/bookings/${bookingId}/payment/order`).set('Authorization', auth(customerIds[person]))
  const ticket = (bookingId: string, person = 0) =>
    request(app).post(`/api/v1/bookings/${bookingId}/ticket`).set('Authorization', auth(customerIds[person]))
  const capture = (id: string, orderId: string, status = 'captured', amount = 245050) =>
    ({ id, order_id: orderId, amount, currency: 'INR', status, amount_refunded: 0 })
  const event = (data: ReturnType<typeof capture>) =>
    JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: data } } })
  const webhook = (body: string, sig = sign(body, webhookSecret)) =>
    request(app).post('/api/v1/webhooks/razorpay').type('application/json').set('X-Razorpay-Signature', sig).send(body)

  async function reserve(slotId: number, person = 0) {
    const result = await request(app).post('/api/v1/bookings').set('Authorization', auth(customerIds[person]))
      .send({ slotId, guests: 2, requestKey: randomUUID() }).expect(201)
    return result.body.id as string
  }

  beforeAll(async () => {
    database = createDatabase(url!)
    const catalog = createCatalogService(createCatalogRepository(database))
    const identity = createIdentityService(createIdentityRepository(database), secret)
    const booking = createBookingService(createBookingRepository(database))
    const travel = createTravelService(database, gateway)
    const dashboard = createDashboardService(createDashboardRepository(database))
    app = createApp(identity, catalog, [], booking, dashboard, { service: travel, planner: createPlanner(catalog), webhookSecret })
    const destination = await database.destination.findFirstOrThrow()
    const boat = await database.boat.create({ data: { destinationId: destination.id, name: 'Payment fixture', slug: fixture, demo: false, capacity: 6, description: 'Fixture' } })
    boatId = boat.id
    for (const role of ['CUSTOMER', 'CUSTOMER', 'ADMIN'] as const) {
      const user = await database.user.create({ data: { name: role, email: `${randomUUID()}@example.invalid`, passwordHash: 'unused', role } })
      customerIds.push(user.id)
    }
    for (const index of [0, 1, 2]) {
      const start = Date.now() + (48 + index * 3) * 3600000
      const slot = await database.availabilitySlot.create({ data: { boatId, startAt: new Date(start), endAt: new Date(start + 3600000), price: '2450.50' } })
      slotIds.push(slot.id)
    }
  }, 15000)

  afterAll(async () => {
    if (!database) return
    try {
      if (slotIds.length) {
        const where = { slotId: { in: slotIds } }
        await database.ticket.deleteMany({ where: { booking: where } })
        await database.payment.deleteMany({ where: { booking: where } })
        await database.booking.deleteMany({ where })
        await database.availabilitySlot.deleteMany({ where: { id: { in: slotIds } } })
      }
      if (boatId) await database.boat.delete({ where: { id: boatId } })
      await database.user.deleteMany({ where: { id: { in: customerIds } } })
    } finally { await database.$disconnect() }
  }, 15000)

  it('reuses the order, authenticates callbacks, reconciles capture, and issues a private QR token', async () => {
    const id = await reserve(slotIds[0])
    await checkout(id, 1).expect(404)
    await ticket(id).expect(409)
    const responses = await Promise.all([checkout(id), checkout(id)])
    expect(responses.map(response => response.status)).toEqual([200, 200])
    expect(order).toHaveBeenCalledTimes(1)
    expect(responses[0].body).toEqual(responses[1].body)
    const orderId = responses[0].body.orderId as string
    const paymentId = `pay_${randomUUID().replaceAll('-', '')}`
    const signature = sign(`${orderId}|${paymentId}`, paymentSecret)
    const verification = (sig: string) => request(app).post(`/api/v1/bookings/${id}/payment/verify`)
      .set('Authorization', auth(customerIds[0])).send({ orderId, paymentId, signature: sig })
    await verification('0'.repeat(64)).expect(400)
    await webhook(event(capture(paymentId, orderId)), '0'.repeat(64)).expect(400)
    await webhook(event(capture(paymentId, orderId, 'captured', 100))).expect(409)
    payment.mockResolvedValueOnce(capture(paymentId, orderId, 'authorized'))
    await verification(signature).expect(409)
    payment.mockResolvedValue(capture(paymentId, orderId))
    const races = await Promise.all([verification(signature), webhook(event(capture(paymentId, orderId)))])
    expect(races.map(response => response.status)).toEqual([200, 204])
    await verification(signature).expect(200, { status: 'PAID' })
    expect((await database.booking.findUniqueOrThrow({ where: { id } })).holdExpiresAt).toBeNull()
    await ticket(id, 1).expect(404)
    const result = await ticket(id).expect(200)
    const token = result.body.token as string
    expect(token).toMatch(/^[0-9a-f]{48}$/)
    expect((await ticket(id).expect(200)).body.token).toBe(token)
    const check = await request(app).get(`/api/v1/tickets/verify/${token}`).expect(200)
    expect(check.body).toMatchObject({ valid: true, guests: 2 })
    expect(check.body).not.toHaveProperty('customerId')
    const notices = await request(app).get('/api/v1/notifications').set('Authorization', auth(customerIds[0])).expect(200)
    expect(notices.body.items.map((item: { kind: string }) => item.kind)).toEqual(['PAYMENT_RECEIVED', 'RESERVED'])
    await request(app).post('/api/v1/notifications/read').set('Authorization', auth(customerIds[0])).expect(204)
    expect((await request(app).get('/api/v1/notifications').set('Authorization', auth(customerIds[0])).expect(200)).body.items.every((item: { readAt: string }) => Boolean(item.readAt))).toBe(true)
    await request(app).post(`/api/v1/bookings/${id}/cancel`).set('Authorization', auth(customerIds[0])).expect(200)
    await request(app).get(`/api/v1/tickets/verify/${token}`).expect(404)
    await verification(signature).expect(200, { status: 'REVIEW' })
  })

  it('records a capture after cancellation for review without reopening inventory', async () => {
    const id = await reserve(slotIds[1])
    const { body } = await checkout(id).expect(200)
    await request(app).post(`/api/v1/bookings/${id}/cancel`).set('Authorization', auth(customerIds[0])).expect(200)
    const replacement = await reserve(slotIds[1], 1)
    const data = capture(`pay_${randomUUID().replaceAll('-', '')}`, body.orderId)
    await webhook(event(data)).expect(204)
    await webhook(event(data)).expect(204)
    const original = await database.booking.findUniqueOrThrow({ where: { id }, include: { payment: true } })
    expect(original.status).toBe('CANCELLED')
    expect(original.payment?.status).toBe('REVIEW')
    const payments = '/api/v1/dashboard/admin/payments'
    await request(app).get(payments).set('Authorization', auth(customerIds[0])).expect(403)
    const review = await request(app).get(payments).set('Authorization', auth(customerIds[2])).expect(200)
    expect(review.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ bookingId: id, status: 'REVIEW' })]))
    expect((await database.booking.findUnique({ where: { id: replacement } }))?.status).toBe('RESERVED')
    expect(await database.bookingNotice.count({ where: { bookingId: id, kind: 'PAYMENT_REVIEW' } })).toBe(1)
  })
  it('releases an expired hold and reconciles duplicate late captures without restoring it', async () => {
    const first = await reserve(slotIds[2])
    expect((await database.booking.findUniqueOrThrow({ where: { id: first } })).holdExpiresAt?.getTime()).toBeGreaterThan(Date.now())
    const created = await checkout(first).expect(200)
    await database.booking.update({ where: { id: first }, data: { holdExpiresAt: new Date(Date.now() - 1000) } })
    const second = await reserve(slotIds[2], 1)
    const paymentId = `pay_${randomUUID().replaceAll('-', '')}`
    const raw = event(capture(paymentId, created.body.orderId))
    await webhook(raw).expect(204)
    await webhook(raw).expect(204)
    expect(await database.payment.findUniqueOrThrow({ where: { bookingId: first } })).toMatchObject({ status: 'REVIEW', paymentId })
    expect(await database.booking.findUniqueOrThrow({ where: { id: first } })).toMatchObject({ status: 'CANCELLED' })
    expect(await database.booking.findUniqueOrThrow({ where: { id: second } })).toMatchObject({ status: 'RESERVED' })
  })

})
