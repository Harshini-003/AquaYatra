import { Prisma, type PrismaClient } from '../generated/prisma/client.js'

export function createManagementRepository(database: PrismaClient) {
  return {
    transaction: <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
      database.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }),
    photo(slug: string) {
      return database.boatPhoto.findFirst({ where: { boat: { slug, archived: false } }, select: { mimeType: true, bytes: true } })
    },
    async boats(page: number) {
      const rows = await database.boat.findMany({
        skip: (page - 1) * 16, take: 17, orderBy: { id: 'asc' },
        include: { destination: { select: { name: true } }, operator: { select: { business: true } } },
      })
      return { items: rows.slice(0, 16), hasMore: rows.length > 16 }
    },
    async reviews(page: number, operatorId?: string) {
      const rows = await database.review.findMany({
        where: operatorId ? { booking: { slot: { boat: { operatorId } } }, hiddenAt: null } : {},
        skip: (page - 1) * 16, take: 17, orderBy: [{ createdAt: 'desc' }, { bookingId: 'asc' }],
        include: { booking: { select: { slot: { select: { boat: { select: { name: true } } } } } } },
      })
      return { items: rows.slice(0, 16), hasMore: rows.length > 16 }
    },
  }
}
