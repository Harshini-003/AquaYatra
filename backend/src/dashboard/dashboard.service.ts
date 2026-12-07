import { randomUUID } from 'node:crypto'
import type { z } from 'zod'
import { bookingInclude, bookingView, lockBoat, lockCustomer } from '../booking/booking.repository.js'
import { Prisma } from '../generated/prisma/client.js'
import { ApiError } from '../middleware/errors.js'
import { onCancellation } from '../travel/notices.js'
import { dashboardAnalytics } from './analytics.js'
import { requireOwnedBoat, saveBoatDetails, type DashboardRepository } from './dashboard.repository.js'
import type { createBoatInput, decision, destinationInput, fleetInput, slotInput } from './dashboard.schemas.js'

const missingBooking = () => new ApiError(404, 'BOOKING_NOT_FOUND', 'This reservation could not be found.')

export function createDashboardService(repository: DashboardRepository) {
  return {
    ...repository,
    analytics: (operatorId?: string) => dashboardAnalytics(repository, operatorId),
    apply(userId: string, business: string) {
      return repository.transaction(async tx => {
        await lockCustomer(tx, userId)
        const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, include: { operator: true } })
        if (user.role !== 'CUSTOMER') throw new ApiError(403, 'FORBIDDEN', 'Only customer accounts can apply.')
        if (user.operator && user.operator.status !== 'REJECTED') {
          throw new ApiError(409, 'APPLICATION_EXISTS', 'An application already exists.')
        }
        const data = { business, status: 'PENDING', reviewedAt: null, submittedAt: new Date() } as const
        return tx.operatorProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data })
      })
    },
    review(actorId: string, userId: string, status: z.infer<typeof decision>['status']) {
      return repository.transaction(async tx => {
        await lockCustomer(tx, userId)
        const user = await tx.user.findUnique({ where: { id: userId }, include: { operator: true } })
        if (!user?.operator) throw new ApiError(404, 'NO_APPLICATION', 'This application could not be found.')
        if (user.role !== 'CUSTOMER' || user.operator.status !== 'PENDING') {
          throw new ApiError(409, 'APPLICATION_REVIEWED', 'This application is no longer pending.')
        }
        const profile = await tx.operatorProfile.update({ where: { userId }, data: { status, reviewedAt: new Date() } })
        if (status === 'APPROVED') await tx.user.update({ where: { id: userId }, data: { role: 'OPERATOR' } })
        await tx.auditEvent.create({ data: { actorId, action: `OPERATOR_${status}`, subject: userId } })
        return profile
      })
    },
    createBoat(operatorId: string, input: z.infer<typeof createBoatInput>) {
      return repository.transaction(async tx => {
        const destination = await tx.destination.findUnique({ where: { id: input.destinationId }, select: { id: true } })
        if (!destination) throw new ApiError(404, 'DESTINATION_NOT_FOUND', 'This destination could not be found.')
        const prefix = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 42).replace(/-$/, '')
        return tx.boat.create({ data: { ...input, operatorId, demo: false, slug: `${prefix || 'boat'}-${randomUUID()}` } })
      })
    },
    updateBoat(operatorId: string, id: number, input: z.infer<typeof fleetInput>) {
      return repository.transaction(async tx => {
        await requireOwnedBoat(tx, id, operatorId)
        return saveBoatDetails(tx, id, input)
      })
    },
    addSlot(operatorId: string, boatId: number, slot: z.infer<typeof slotInput>) {
      return repository.transaction(async tx => {
        await requireOwnedBoat(tx, boatId, operatorId)
        if (slot.startAt <= new Date()) throw new ApiError(400, 'PAST_DEPARTURE', 'Departure must be in the future.')
        try {
          return await tx.availabilitySlot.create({ data: { boatId, ...slot } })
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw new ApiError(409, 'DEPARTURE_EXISTS', 'This departure already exists.')
          }
          throw error
        }
      })
    },
    removeSlot(operatorId: string, boatId: number, slotId: number) {
      return repository.transaction(async tx => {
        await requireOwnedBoat(tx, boatId, operatorId)
        const slot = await tx.availabilitySlot.findFirst({
          where: { id: slotId, boatId }, include: { _count: { select: { bookings: true } } },
        })
        if (!slot) throw new ApiError(404, 'SLOT_NOT_FOUND', 'This time slot could not be found.')
        if (slot._count.bookings || slot.startAt <= new Date()) {
          throw new ApiError(409, 'SLOT_LOCKED', 'Only future departures without booking history can be removed.')
        }
        await tx.availabilitySlot.delete({ where: { id: slotId } })
      })
    },
    cancel(actor: { id: string; role: 'ADMIN' | 'OPERATOR' }, id: string) {
      return repository.transaction(async tx => {
        const where = actor.role === 'ADMIN' ? { id } : { id, slot: { boat: { operatorId: actor.id } } }
        const pointer = await tx.booking.findFirst({ where, select: { slot: { select: { boatId: true } } } })
        if (!pointer) throw missingBooking()
        await lockBoat(tx, pointer.slot.boatId)
        const booking = await tx.booking.findFirst({ where, include: bookingInclude })
        if (!booking) throw missingBooking()
        if (booking.status === 'CANCELLED') return bookingView(booking)
        if (booking.slot.startAt <= new Date()) throw new ApiError(409, 'BOOKING_STARTED', 'Reservations can be cancelled before departure.')
        const updated = await tx.booking.update({
          where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date() }, include: bookingInclude,
        })
        await tx.auditEvent.create({ data: { actorId: actor.id, action: 'BOOKING_CANCELLED', subject: id } })
        await onCancellation(tx, id)
        return bookingView(updated)
      })
    },
    updateDestination(actorId: string, id: number, input: z.infer<typeof destinationInput>) {
      return repository.transaction(async tx => {
        const result = await tx.destination.updateMany({ where: { id }, data: input })
        if (!result.count) throw new ApiError(404, 'DESTINATION_NOT_FOUND', 'This destination could not be found.')
        await tx.auditEvent.create({ data: { actorId, action: 'DESTINATION_UPDATED', subject: String(id) } })
        return tx.destination.findUniqueOrThrow({ where: { id } })
      })
    },
  }
}

export type DashboardService = ReturnType<typeof createDashboardService>
