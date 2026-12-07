import type { RequestHandler } from 'express'
import { discoveryQuery } from './catalog.schemas.js'
import type { CatalogService } from './catalog.service.js'

export function createCatalogController(service: CatalogService) {
  const regions: RequestHandler = async (_request, response) => {
    response.json({ items: await service.listRegions() })
  }
  const destinations: RequestHandler = async (_request, response) => {
    response.json({ items: await service.listDestinations() })
  }
  const discover: RequestHandler = async (request, response) => {
    response.json(await service.discover(discoveryQuery.parse(request.query)))
  }
  return { regions, destinations, discover }
}
