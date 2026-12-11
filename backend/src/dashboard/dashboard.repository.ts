import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { activeReservation, bookingInclude, bookingView, lockBoat } from '../booking/booking.repository.js'
import { ApiError } from '../middleware/errors.js'
import type { z } from 'zod'
import type { userQuery } from './dashboard.schemas.js'

const pageSize = 16
const pagination = (page: number) => ({ skip: (page - 1) * pageSize, take: pageSize + 1 })
const pageResult = <T>(rows: T[]) => ({ items: rows.slice(0, pageSize), hasMore: rows.length > pageSize })
const ownerWhere = (operatorId?: string): Prisma.BoatWhereInput => operatorId ? { operatorId } : {}

export function createDashboardRepository(database: PrismaClient) {
  return {
    profile: (userId: string) => database.operatorProfile.findUnique({ where: { userId } }),
    async applications(page: number) {
      return pageResult(await database.operatorProfile.findMany({
        ...pagination(page), include: { user: { select: { name: true, email: true } } },
        orderBy: [{ submittedAt: 'desc' }, { userId: 'asc' }],
      }))
    },
    async fleet(operatorId: string, page: number) {
      return pageResult(await database.boat.findMany({
        ...pagination(page), where: { operatorId }, orderBy: { id: 'asc' },
        include: { destination: { select: { name: true } }, photo: { select: { updatedAt: true } } },
      }))
    },
    async schedule(boatId: number, operatorId: string) {
      const boat = await database.boat.findFirst({ where: { id: boatId, operatorId }, select: { id: true } })
      if (!boat) throw new ApiError(404, 'BOAT_NOT_FOUND', 'This boat could not be found.')
      return database.availabilitySlot.findMany({
        where: { boatId, startAt: { gt: new Date() } }, take: 60,
        orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { bookings: true } } },
      })
    },
    async bookings(page: number, operatorId?: string) {
      const rows = await database.booking.findMany({
        ...pagination(page), where: { slot: { boat: ownerWhere(operatorId) } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { ...bookingInclude, customer: { select: { name: true } } },
      })
      return pageResult(rows.map(booking => ({ ...bookingView(booking), customer: booking.customer.name })))
    },
    async users({ page, q, role, status }: z.infer<typeof userQuery>) {
      return pageResult(await database.user.findMany({
        ...pagination(page), orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        where: {
          OR: q ? [{ name: { contains: q } }, { email: { contains: q } }] : undefined,
          role, suspendedAt: status === 'active' ? null : status === 'suspended' ? { not: null } : undefined,
        },
        select: { id: true, name: true, email: true, role: true, createdAt: true, suspendedAt: true },
      }))
    },
    async destinations(page: number) {
      return pageResult(await database.destination.findMany({
        ...pagination(page), orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, regionSlug: true, description: true, detail: true },
      }))
    },
    async audit(page: number) {
      return pageResult(await database.auditEvent.findMany({
        ...pagination(page), orderBy: { id: 'desc' }, include: { actor: { select: { name: true } } },
      }))
    },
    async payments(page: number) {
      return pageResult(await database.payment.findMany({
        ...pagination(page), orderBy: [{ capturedAt: 'desc' }, { bookingId: 'asc' }],
        include: { booking: { select: {
          status: true, slot: { select: { boat: { select: { name: true } } } },
        } } },
      }))
    },
    analytics(startAt: Date, endAt: Date, operatorId?: string) {
      return database.availabilitySlot.findMany({
        where: { boat: ownerWhere(operatorId), startAt: { lt: endAt }, endAt: { gt: startAt } },
        select: {
          boatId: true, startAt: true, endAt: true, boat: { select: { demo: true } },
          bookings: { where: activeReservation(new Date()), select: { total: true } },
        },
      })
    },
    capturedPayments(startAt: Date, endAt: Date, operatorId?: string) {
      return database.payment.aggregate({
        where: {
          status: 'PAID', capturedAt: { gte: startAt, lt: endAt },
          booking: { slot: { boat: { ...ownerWhere(operatorId), demo: false } } },
        },
        _sum: { amountMinor: true },
      })
    },
    transaction: <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
      database.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 }),
  }
}

export async function requireOwnedBoat(tx: Prisma.TransactionClient, id: number, operatorId: string) {
  await lockBoat(tx, id)
  const boat = await tx.boat.findFirst({ where: { id, operatorId } })
  if (!boat) throw new ApiError(404, 'BOAT_NOT_FOUND', 'This boat could not be found.')
  return boat
}

export type DashboardRepository = ReturnType<typeof createDashboardRepository>

export async function saveBoatDetails(tx: Prisma.TransactionClient, id: number, input: { name: string; description: string; capacity: number; amenities: string }) {
  const oversized = await tx.booking.findFirst({
    where: { ...activeReservation(new Date()), guests: { gt: input.capacity }, slot: { boatId: id, endAt: { gt: new Date() } } },
    select: { id: true },
  })
  if (oversized) throw new ApiError(409, 'CAPACITY_RESERVED', 'An upcoming reservation needs the current capacity.')
  return tx.boat.update({ where: { id }, data: input })
}
