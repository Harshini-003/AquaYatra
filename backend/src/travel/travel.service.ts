import { randomBytes } from 'node:crypto'
import type { z } from 'zod'
import { holdExpired, lockBoat } from '../booking/booking.repository.js'
import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { ApiError } from '../middleware/errors.js'
import { addNotice } from './notices.js'
import type { checkoutResult, providerPayment, RazorpayGateway } from './razorpay.js'

const bookingMissing = () => new ApiError(404, 'BOOKING_NOT_FOUND', 'This reservation could not be found.')
const paymentUnavailable = () => new ApiError(503, 'CHECKOUT_UNAVAILABLE', 'Razorpay test checkout is unavailable.')
const bookingInclude = { payment: true, slot: { include: { boat: true } } } as const
const capturedStatus = 'captured'

async function lockBooking(tx: Prisma.TransactionClient, id: string, owner?: string) {
  const where = { id, customerId: owner }
  const pointer = await tx.booking.findFirst({ where, select: { slot: { select: { boatId: true } } } })
  if (!pointer) throw bookingMissing()
  await lockBoat(tx, pointer.slot.boatId)
  const booking = await tx.booking.findFirst({ where, include: bookingInclude })
  if (!booking) throw bookingMissing()
  return booking
}

type TicketBooking = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>

function ticketAllowed(booking: TicketBooking) {
  return booking.status === 'RESERVED' && !booking.holdExpiresAt && booking.slot.endAt > new Date() &&
    (booking.payment?.status === 'PAID' || (!booking.payment && (booking.slot.boat.demo || booking.total.isZero())))
}

const ticketDetails = (booking: TicketBooking) => ({
  boat: booking.slot.boat.name, startAt: booking.slot.startAt, endAt: booking.slot.endAt,
  guests: booking.guests, demo: booking.slot.boat.demo,
})

export function createTravelService(database: PrismaClient, gateway?: RazorpayGateway) {
  function transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return database.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 })
  }

  async function recordCapture(data: z.infer<typeof providerPayment>, owner?: string, expectedBookingId?: string) {
    return transaction(async tx => {
      const pointer = await tx.payment.findUnique({ where: { orderId: data.order_id }, select: { bookingId: true } })
      if (!pointer) {
        if (expectedBookingId) throw bookingMissing()
        return { status: 'IGNORED' as const }
      }
      if (expectedBookingId && expectedBookingId !== pointer.bookingId) throw bookingMissing()
      const booking = await lockBooking(tx, pointer.bookingId, owner)
      const payment = booking.payment!
      if (data.currency !== 'INR' || data.amount !== payment.amountMinor || data.order_id !== payment.orderId) {
        throw new ApiError(409, 'PAYMENT_MISMATCH', 'The test payment does not match the reservation.')
      }
      if (payment.paymentId && payment.paymentId !== data.id) {
        throw new ApiError(409, 'PAYMENT_ALREADY_RECORDED', 'A different capture already exists for this order.')
      }
      if (payment.paymentId === data.id) return { status: payment.status }
      if (data.status !== capturedStatus) {
        throw new ApiError(409, 'PAYMENT_PENDING', 'Capture is pending. Refresh booking history shortly.')
      }
      const now = new Date()
      const expired = holdExpired(booking, now)
      const status = booking.status === 'RESERVED' && !expired && booking.slot.startAt > now && data.amount_refunded === 0
        ? 'PAID' : 'REVIEW'
      await tx.payment.update({
        where: { bookingId: booking.id }, data: { status, paymentId: data.id, capturedAt: new Date() },
      })
      if (status === 'PAID' && booking.holdExpiresAt) {
        await tx.booking.update({ where: { id: booking.id }, data: { holdExpiresAt: null } })
      } else if (expired && booking.status === 'RESERVED') {
        await tx.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED', cancelledAt: now } })
      }
      await addNotice(tx, booking.id, status === 'PAID' ? 'PAYMENT_RECEIVED' : 'PAYMENT_REVIEW')
      return { status }
    })
  }

  return {
    async order(owner: string, id: string) {
      if (!gateway) throw paymentUnavailable()
      return transaction(async tx => {
        const booking = await lockBooking(tx, id, owner)
        if (booking.status !== 'RESERVED' || holdExpired(booking) || booking.slot.startAt <= new Date()) {
          throw new ApiError(409, 'BOOKING_INACTIVE', 'Only upcoming reservations can be paid.')
        }
        if (booking.payment && booking.payment.status !== 'OPEN') {
          throw new ApiError(409, 'PAYMENT_RECORDED', 'A payment is already recorded for this reservation.')
        }
        const amount = booking.total.mul(100).toNumber()
        if (amount < 100 || amount > 2147483647) {
          throw new ApiError(409, 'PAYMENT_AMOUNT', 'This reservation does not have a payable test amount.')
        }
        // Hold the boat lock until the provider order is persisted. Requests have bounded timeouts.
        const orderId = booking.payment?.orderId ?? await gateway.order(booking.id, amount)
        if (!booking.payment) await tx.payment.create({ data: { bookingId: booking.id, orderId, amountMinor: amount } })
        return { orderId, amount, currency: 'INR', keyId: gateway.keyId }
      })
    },
    async verify(owner: string, id: string, data: z.infer<typeof checkoutResult>) {
      if (!gateway) throw paymentUnavailable()
      const booking = await database.booking.findFirst({ where: { id, customerId: owner }, include: { payment: true } })
      if (!booking?.payment) throw bookingMissing()
      if (data.orderId !== booking.payment.orderId || !gateway.verify(booking.payment.orderId, data)) {
        throw new ApiError(400, 'INVALID_SIGNATURE', 'The test payment signature is invalid.')
      }
      if (booking.payment.paymentId === data.paymentId) return { status: booking.payment.status }
      return recordCapture(await gateway.payment(data.paymentId), owner, id)
    },
    webhook: (data: z.infer<typeof providerPayment>) => recordCapture(data),
    ticket(owner: string, id: string) {
      return transaction(async tx => {
        const booking = await lockBooking(tx, id, owner)
        if (!ticketAllowed(booking)) throw new ApiError(409, 'TICKET_UNAVAILABLE', 'This reservation is not eligible for a ticket.')
        const ticket = await tx.ticket.upsert({
          where: { bookingId: id }, create: { bookingId: id, token: randomBytes(24).toString('hex') }, update: {},
        })
        return { token: ticket.token, ...ticketDetails(booking) }
      })
    },
    async verifyTicket(token: string) {
      const ticket = await database.ticket.findUnique({
        where: { token }, include: { booking: { include: bookingInclude } },
      })
      if (!ticket || !ticketAllowed(ticket.booking)) {
        throw new ApiError(404, 'TICKET_INVALID', 'This ticket is invalid, expired, or cancelled.')
      }
      return { valid: true, ...ticketDetails(ticket.booking) }
    },
    notices(owner: string) {
      return database.bookingNotice.findMany({
        where: { booking: { customerId: owner } }, orderBy: { id: 'desc' }, take: 50,
        select: {
          id: true, kind: true, createdAt: true, readAt: true,
          booking: { select: { id: true, slot: { select: { boat: { select: { name: true } } } } } },
        },
      })
    },
    async readNotices(owner: string) {
      await database.bookingNotice.updateMany({
        where: { booking: { customerId: owner }, readAt: null }, data: { readAt: new Date() },
      })
    },
  }
}

export type TravelService = ReturnType<typeof createTravelService>
