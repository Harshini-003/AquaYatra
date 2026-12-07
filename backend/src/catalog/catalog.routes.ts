import { Router } from 'express'
import { createCatalogController } from './catalog.controller.js'
import type { CatalogService } from './catalog.service.js'

export function createCatalogRouter(service: CatalogService) {
  const router = Router()
  const controller = createCatalogController(service)
  router.get('/regions', controller.regions)
  router.get('/destinations', controller.destinations)
  router.get('/search', controller.discover)
  return router
}
