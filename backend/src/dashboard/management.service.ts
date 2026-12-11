import { compare } from 'bcrypt'
import { lockBoat, lockCustomer } from '../booking/booking.repository.js'
import { Prisma } from '../generated/prisma/client.js'
import { ApiError } from '../middleware/errors.js'
import { requireOwnedBoat, saveBoatDetails } from './dashboard.repository.js'
import type { createManagementRepository } from './management.repository.js'

function mime(bytes: Buffer) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0) return 'image/png'
  if (bytes.length >= 8 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 &&
      bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) return 'image/jpeg'
  if (bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16)) &&
      bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length) return 'image/webp'
  throw new ApiError(415, 'INVALID_IMAGE', 'Upload a PNG, JPEG or WebP image.')
}

const missing = (message: string) => new ApiError(404, 'NOT_FOUND', message)

export function createManagementService(repository: ReturnType<typeof createManagementRepository>) {
  return {
    photo: repository.photo, boats: repository.boats, reviews: repository.reviews,
    editBoat(actorId: string, boatId: number, input: Parameters<typeof saveBoatDetails>[2]) {
      return repository.transaction(async tx => {
        await lockBoat(tx, boatId)
        if (!await tx.boat.findUnique({ where: { id: boatId }, select: { id: true } })) throw missing('This boat could not be found.')
        const boat = await saveBoatDetails(tx, boatId, input)
        await tx.auditEvent.create({ data: { actorId, action: 'BOAT_UPDATED', subject: String(boatId) } })
        return boat
      })
    },
    updateProfile(id: string, input: { name: string; email: string; currentPassword?: string }) {
      return repository.transaction(async tx => {
        await lockCustomer(tx, id)
        const user = await tx.user.findUniqueOrThrow({ where: { id } })
        if (user.suspendedAt) throw new ApiError(401, 'INVALID_SESSION', 'Sign in again to continue.')
        if (input.email !== user.email && (!input.currentPassword || !await compare(input.currentPassword, user.passwordHash))) {
          throw new ApiError(400, 'PASSWORD_REQUIRED', 'Enter your current password to change your email.')
        }
        try {
          return await tx.user.update({ where: { id }, data: { name: input.name, email: input.email },
            select: { id: true, name: true, email: true, role: true } })
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw new ApiError(409, 'EMAIL_EXISTS', 'An account already uses that email.')
          }
          throw error
        }
      })
    },
    suspend(actorId: string, id: string, suspend: boolean) {
      return repository.transaction(async tx => {
        await lockCustomer(tx, id)
        const user = await tx.user.findUnique({ where: { id } })
        if (!user) throw missing('This user could not be found.')
        if (user.role === 'ADMIN') throw new ApiError(403, 'ADMIN_PROTECTED', 'Administrator accounts are protected.')
        if (Boolean(user.suspendedAt) === suspend) return
        await tx.user.update({ where: { id }, data: { suspendedAt: suspend ? new Date() : null } })
        await tx.auditEvent.create({ data: { actorId, action: suspend ? 'USER_SUSPENDED' : 'USER_ACTIVATED', subject: id } })
      })
    },
    setPhoto(operatorId: string, boatId: number, bytes?: Buffer) {
      const mimeType = bytes ? mime(bytes) : null
      return repository.transaction(async tx => {
        await requireOwnedBoat(tx, boatId, operatorId)
        if (!bytes || !mimeType) { await tx.boatPhoto.deleteMany({ where: { boatId } }); return }
        const data = { bytes: new Uint8Array(bytes), mimeType, updatedAt: new Date() }
        await tx.boatPhoto.upsert({ where: { boatId }, create: { boatId, ...data }, update: data })
      })
    },
    updateDeparturePrice(operatorId: string, boatId: number, slotId: number, price: string) {
      return repository.transaction(async tx => {
        await requireOwnedBoat(tx, boatId, operatorId)
        const slot = await tx.availabilitySlot.findFirst({
          where: { id: slotId, boatId }, include: { _count: { select: { bookings: true } } },
        })
        if (!slot) throw missing('This departure could not be found.')
        if (slot._count.bookings || slot.startAt <= new Date()) throw new ApiError(409, 'SLOT_LOCKED', 'Only future departures without booking history can be repriced.')
        await tx.availabilitySlot.update({ where: { id: slotId }, data: { price } })
      })
    },
    archive(actorId: string, boatId: number, archived: boolean, ownerOnly = false) {
      return repository.transaction(async tx => {
        const boat = await (async () => {
          if (ownerOnly) return requireOwnedBoat(tx, boatId, actorId)
          await lockBoat(tx, boatId)
          return tx.boat.findUnique({ where: { id: boatId } })
        })()
        if (!boat) throw missing('This boat could not be found.')
        if (boat.archived === archived) return
        await tx.boat.update({ where: { id: boatId }, data: { archived } })
        await tx.auditEvent.create({ data: { actorId, action: archived ? 'BOAT_ARCHIVED' : 'BOAT_RESTORED', subject: String(boatId) } })
      })
    },
    moderate(actorId: string, bookingId: string, hidden: boolean) {
      return repository.transaction(async tx => {
        const changed = await tx.review.updateMany({ where: { bookingId, hiddenAt: hidden ? null : { not: null } },
          data: { hiddenAt: hidden ? new Date() : null } })
        if (!changed.count) {
          if (!await tx.review.findUnique({ where: { bookingId } })) throw missing('This review could not be found.')
          return
        }
        await tx.auditEvent.create({ data: { actorId, action: hidden ? 'REVIEW_HIDDEN' : 'REVIEW_RESTORED', subject: bookingId } })
      })
    },
    reply(operatorId: string, bookingId: string, reply: string | null) {
      return repository.transaction(async tx => {
        const changed = await tx.review.updateMany({
          where: { bookingId, hiddenAt: null, booking: { slot: { boat: { operatorId } } } },
          data: { operatorReply: reply },
        })
        if (!changed.count) throw missing('This review could not be found.')
      })
    },
  }
}

export type ManagementService = ReturnType<typeof createManagementService>
