import type { CatalogRepository } from './catalog.repository.js'
import type { DiscoveryQuery } from './catalog.schemas.js'

type CatalogRow = Awaited<ReturnType<CatalogRepository['listDestinations']>>[number]

function present({ region, ...destination }: CatalogRow) {
  return { ...destination, region: region.name, regionSlug: region.slug }
}

export function createCatalogService(repository: CatalogRepository) {
  return {
    listRegions: repository.listRegions,
    async listDestinations() {
      return (await repository.listDestinations()).map(present)
    },
    async discover(query: DiscoveryQuery) {
      const result = await repository.discover(query)
      return { ...result, items: result.items.map(present) }
    },
  }
}

export type CatalogService = ReturnType<typeof createCatalogService>
