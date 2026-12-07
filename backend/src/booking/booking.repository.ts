import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import type { z } from 'zod'
import type { boatQuery } from './booking.schemas.js'

const boatSelect = {
  id: true, slug: true, name: true, description: true, amenities: true, capacity: true, demo: true,
  photo: { select: { updatedAt: true } },
  destination: { select: { name: true, regionSlug: true, image: true, alt: true, type: true } },
} as const
const bookingInclude = {
  review: { select: { bookingId: true } },
  payment: { select: { status: true } },
  slot: { include: { boat: { select: { slug: true, name: true, demo: true } } } },
} as const
const pageSize = 12

export function createBookingRepository(database: PrismaClient) {
  return {
    async boats(query: z.infer<typeof boatQuery>) {
      const { q, region, guests, page, date, minPrice, maxPrice, amenity } = query
      const start = date ? new Date(`${date}T00:00:00+05:30`) : undefined
      const end = start ? new Date(start.getTime() + 86400000) : undefined
      const now = new Date()
      const availableBoatIds = start || minPrice || maxPrice ? await database.$queryRaw<{ boatId: number }[]>`
        SELECT DISTINCT candidate.boat_id AS boatId
        FROM availability_slots candidate
        WHERE candidate.start_at > ${now}
          ${start && end ? Prisma.sql`AND candidate.start_at >= ${start} AND candidate.start_at < ${end}` : Prisma.empty}
          ${minPrice !== undefined ? Prisma.sql`AND candidate.price >= ${new Prisma.Decimal(minPrice)}` : Prisma.empty}
          ${maxPrice !== undefined ? Prisma.sql`AND candidate.price <= ${new Prisma.Decimal(maxPrice)}` : Prisma.empty}
          AND NOT EXISTS (
            SELECT 1 FROM bookings reserved
            JOIN availability_slots occupied ON occupied.id = reserved.slot_id
            WHERE reserved.status = 'RESERVED' AND occupied.boat_id = candidate.boat_id
              AND (reserved.hold_expires_at IS NULL OR reserved.hold_expires_at > ${now})
              AND occupied.start_at < candidate.end_at AND occupied.end_at > candidate.start_at
          )
      ` : undefined
      const rows = await database.boat.findMany({
        where: {
          archived: false,
          amenities: amenity ? { contains: amenity } : undefined,
          id: availableBoatIds ? { in: availableBoatIds.map(row => row.boatId) } : undefined,
          destination: region ? { regionSlug: region } : undefined,
          capacity: guests ? { gte: guests } : undefined,
          OR: q ? [{ name: { contains: q } }, { destination: { name: { contains: q } } },
            { destination: { type: { contains: q } } }, { destination: { region: { name: { contains: q } } } }] : undefined,
        },
        select: boatSelect,
        orderBy: { id: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize + 1,
      })
      return { items: rows.slice(0, pageSize), hasMore: rows.length > pageSize }
    },
    boat: (slug: string) => database.boat.findUnique({ where: { slug, archived: false }, select: boatSelect }),
    async slots(boatId: number, now: Date) {
      const slots = await database.availabilitySlot.findMany({
        where: { boatId, startAt: { gt: now } },
        orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
        take: 60,
      })
      if (!slots.length) return []
      const maxEnd = new Date(Math.max(...slots.map(slot => slot.endAt.getTime())))
      const reserved = await database.booking.findMany({
        where: { ...activeReservation(now), slot: { boatId, startAt: { lt: maxEnd }, endAt: { gt: slots[0].startAt } } },
        select: { slot: { select: { startAt: true, endAt: true } } },
      })
      return slots.map(({ id, startAt, endAt, price }) => ({
        id, startAt, endAt, price: price.toFixed(2),
        available: !reserved.some(({ slot }) => slot.startAt < endAt && slot.endAt > startAt),
      }))
    },
    async history(customerId: string, page: number) {
      const rows = await database.booking.findMany({
        where: { customerId },
        include: bookingInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize + 1,
      })
      return { items: rows.slice(0, pageSize).map(bookingView), hasMore: rows.length > pageSize }
    },
    transaction: <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
      database.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 }),
  }
}

export type BookingRepository = ReturnType<typeof createBookingRepository>

export async function lockCustomer(tx: Prisma.TransactionClient, customerId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${customerId} FOR UPDATE`
}

export async function lockBoat(tx: Prisma.TransactionClient, boatId: number) {
  await tx.$queryRaw`SELECT id FROM boats WHERE id = ${boatId} FOR UPDATE`
}

export function activeReservation(now: Date): Prisma.BookingWhereInput {
  return { status: 'RESERVED', OR: [{ holdExpiresAt: null }, { holdExpiresAt: { gt: now } }] }
}

export function holdExpired(booking: { holdExpiresAt: Date | null }, now = new Date()) {
  return booking.holdExpiresAt !== null && booking.holdExpiresAt <= now
}

export function bookingView(booking: Prisma.BookingGetPayload<{ include: typeof bookingInclude }>) {
  const { id, status, guests, total, createdAt, cancelledAt, slot } = booking
  return {
    id, status: status === 'RESERVED' && holdExpired(booking) ? 'CANCELLED' as const : status, holdExpiresAt: booking.holdExpiresAt, guests, total: total.toFixed(2), createdAt, cancelledAt, paymentStatus: booking.payment?.status ?? null,
    reviewed: Boolean(booking.review),
    slot: { id: slot.id, startAt: slot.startAt, endAt: slot.endAt, boat: slot.boat },
  }
}

export { bookingInclude }
