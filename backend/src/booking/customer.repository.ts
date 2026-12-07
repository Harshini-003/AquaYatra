import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { lockBoat } from './booking.repository.js'

export function createCustomerRepository(database: PrismaClient) {
  return {
    boat: (slug: string) => database.boat.findUnique({ where: { slug }, select: { id: true } }),
    wishlist: (customerId: string) => database.wishlistItem.findMany({
      where: { customerId }, orderBy: [{ createdAt: 'desc' }, { boatId: 'asc' }],
      select: { boat: { select: { slug: true, name: true, demo: true } } },
    }),
    async save(customerId: string, boatId: number, saved: boolean) {
      if (saved) await database.wishlistItem.createMany({ data: [{ customerId, boatId }], skipDuplicates: true })
      else await database.wishlistItem.deleteMany({ where: { customerId, boatId } })
    },
    async reviews(boatId: number) {
      const where = { hiddenAt: null, booking: { slot: { boatId } } }
      const [summary, items] = await database.$transaction([
        database.review.aggregate({ where, _avg: { rating: true }, _count: true }),
        database.review.findMany({ where, take: 30, orderBy: [{ createdAt: 'desc' }, { bookingId: 'asc' }],
          select: { rating: true, comment: true, createdAt: true, operatorReply: true } }),
      ])
      return { average: summary._avg.rating, count: summary._count, items }
    },
    async review(customerId: string, id: string, input: { rating: number; comment: string }) {
      return database.$transaction(async tx => {
        const where = { id, customerId }
        const pointer = await tx.booking.findFirst({ where, select: { slot: { select: { boatId: true } } } })
        if (!pointer) return 'missing'
        await lockBoat(tx, pointer.slot.boatId)
        const booking = await tx.booking.findFirst({ where, select: {
          status: true, holdExpiresAt: true, slot: { select: { endAt: true } },
        } })
        if (!booking) return 'missing'
        if (booking.status !== 'RESERVED' || booking.holdExpiresAt || booking.slot.endAt > new Date()) return 'ineligible'
        const result = await tx.review.createMany({ data: [{ bookingId: id, ...input }], skipDuplicates: true })
        return result.count ? 'created' : 'duplicate'
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
    },
  }
}
