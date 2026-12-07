import { z } from 'zod'
import { ApiError } from '../middleware/errors.js'
import { addNotice, onCancellation } from '../travel/notices.js'
import { activeReservation, bookingInclude, bookingView, holdExpired, lockBoat, lockCustomer, type BookingRepository } from './booking.repository.js'
import type { boatQuery, bookingInput } from './booking.schemas.js'

export function createBookingService(repository: BookingRepository, holdMinutes = 15) {
  return {
    discover: (query: z.infer<typeof boatQuery>) => repository.boats(query),
    async availability(slug: string) {
      const boat = await repository.boat(slug)
      if (!boat) throw new ApiError(404, 'BOAT_NOT_FOUND', 'This boat could not be found.')
      return { boat, slots: await repository.slots(boat.id, new Date()) }
    },
    history: (customerId: string, page: number) => repository.history(customerId, page),
    reserve(customerId: string, input: z.infer<typeof bookingInput>) {
      return repository.transaction(async tx => {
        // Serialize replays from the same customer before taking the inventory lock.
        await lockCustomer(tx, customerId)
        const existing = await tx.booking.findUnique({
          where: { customerId_requestKey: { customerId, requestKey: input.requestKey } },
          include: bookingInclude,
        })
        if (existing) {
          if (existing.slotId !== input.slotId || existing.guests !== input.guests) {
            throw new ApiError(409, 'REQUEST_KEY_REUSED', 'This request key belongs to a different reservation.')
          }
          return { booking: bookingView(existing), created: false }
        }

        const customer = await tx.user.findUnique({ where: { id: customerId }, select: { role: true, suspendedAt: true } })
        if (customer?.role !== 'CUSTOMER' || customer.suspendedAt) throw new ApiError(403, 'FORBIDDEN', 'Only active customers can create new reservations.')

        const slotPointer = await tx.availabilitySlot.findUnique({ where: { id: input.slotId }, select: { boatId: true } })
        if (!slotPointer) throw new ApiError(404, 'SLOT_NOT_FOUND', 'This time slot could not be found.')
        await lockBoat(tx, slotPointer.boatId)

        const slot = await tx.availabilitySlot.findUnique({
          where: { id: input.slotId, boatId: slotPointer.boatId },
          include: { boat: true },
        })
        if (!slot || slot.boat.archived || slot.startAt <= new Date()) {
          throw new ApiError(409, 'SLOT_CLOSED', 'This time slot is no longer open for reservations.')
        }
        if (input.guests > slot.boat.capacity) {
          throw new ApiError(400, 'CAPACITY_EXCEEDED', 'The group exceeds this boat’s capacity.')
        }
        const now = new Date()
        await tx.booking.updateMany({
          where: { status: 'RESERVED', holdExpiresAt: { lte: now }, slot: { boatId: slot.boatId } },
          data: { status: 'CANCELLED', cancelledAt: now },
        })
        const holdExpiresAt = !slot.boat.demo && slot.price.greaterThan(0)
          ? new Date(Math.min(now.getTime() + holdMinutes * 60000, slot.startAt.getTime()))
          : null
        // Half-open intervals let a trip begin when the previous trip ends.
        const overlap = await tx.booking.findFirst({
          where: {
            ...activeReservation(now),
            slot: { boatId: slot.boatId, startAt: { lt: slot.endAt }, endAt: { gt: slot.startAt } },
          },
          select: { id: true },
        })
        if (overlap) throw new ApiError(409, 'SLOT_UNAVAILABLE', 'This boat is already reserved during that time.')
        const booking = await tx.booking.create({
          data: {
            customerId, slotId: slot.id, requestKey: input.requestKey, guests: input.guests, total: slot.price, holdExpiresAt,
          },
          include: bookingInclude,
        })
        await addNotice(tx, booking.id, 'RESERVED')
        return { booking: bookingView(booking), created: true }
      })
    },
    cancel(customerId: string, id: string) {
      return repository.transaction(async tx => {
        const where = { id, customerId }
        const pointer = await tx.booking.findFirst({
          where,
          select: { slot: { select: { boatId: true } } },
        })
        if (!pointer) throw new ApiError(404, 'BOOKING_NOT_FOUND', 'This reservation could not be found.')
        await lockBoat(tx, pointer.slot.boatId)
        const booking = await tx.booking.findFirstOrThrow({ where, include: bookingInclude })
        if (booking.status === 'CANCELLED') return bookingView(booking)
        if (booking.slot.startAt <= new Date() && !holdExpired(booking)) {
          throw new ApiError(409, 'BOOKING_STARTED', 'Reservations can be cancelled before departure.')
        }
        const updated = await tx.booking.update({
          where: { id },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
          include: bookingInclude,
        })
        await onCancellation(tx, id)
        return bookingView(updated)
      })
    },
  }
}

export type BookingService = ReturnType<typeof createBookingService>
