import type { Prisma, PrismaClient } from '../generated/prisma/client.js'
import type { DiscoveryQuery } from './catalog.schemas.js'

const destinationSelect = {
  slug: true, name: true, type: true, image: true, alt: true, description: true, detail: true,
  sourceUrl: true, locality: true, sourceReviewDate: true,
  region: { select: { slug: true, name: true } },
} as const

const orderBy = [{ displayOrder: 'asc' }, { id: 'asc' }] satisfies Prisma.DestinationOrderByWithRelationInput[]
const pageSize = 16

export function createCatalogRepository(database: PrismaClient) {
  return {
    listRegions: async () => database.region.findMany({
      select: { slug: true, name: true, kind: true },
      orderBy: { name: 'asc' },
    }),
    listDestinations: async () => database.destination.findMany({ select: destinationSelect, orderBy }),
    async discover({ q, region, type, locality, inventory, page }: DiscoveryQuery) {
      const where: Prisma.DestinationWhereInput = {
        regionSlug: region,
        type,
        locality: locality ? { contains: locality } : undefined,
        boats: inventory === 'listed' ? { some: { archived: false } }
          : inventory === 'editorial' ? { none: { archived: false } } : undefined,
        AND: q?.split(/\s+/).filter(Boolean).map(term => ({
          OR: [
            { name: { contains: term } }, { description: { contains: term } }, { detail: { contains: term } },
            { type: { contains: term } }, { locality: { contains: term } }, { region: { name: { contains: term } } },
          ],
        })),
      }
      const [items, total] = await database.$transaction([
        database.destination.findMany({ where, select: destinationSelect, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
        database.destination.count({ where }),
      ])
      return { items, total, page, pageSize }
    },
  }
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>
