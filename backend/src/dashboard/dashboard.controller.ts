import type { Request, RequestHandler } from 'express'
import { ApiError } from '../middleware/errors.js'
import { application, createBoatInput, decision, destinationInput, fleetInput, numberId, paging, slotInput, userQuery, uuid } from './dashboard.schemas.js'
import type { DashboardService } from './dashboard.service.js'

function user(req: Request) {
  if (!req.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
  return req.user
}
const page = (req: Request) => paging.parse(req.query).page

export function createDashboardController(service: DashboardService) {
  const profile: RequestHandler = async (req, res) => { res.json(await service.profile(user(req).id)) }
  const apply: RequestHandler = async (req, res) => { res.status(201).json(await service.apply(user(req).id, application.parse(req.body).business)) }
  const applications: RequestHandler = async (req, res) => { res.json(await service.applications(page(req))) }
  const review: RequestHandler = async (req, res) => {
    res.json(await service.review(user(req).id, uuid.parse(req.params.id), decision.parse(req.body).status))
  }
  const options: RequestHandler = async (req, res) => { res.json(await service.destinations(page(req))) }
  const editDestination: RequestHandler = async (req, res) => {
    res.json(await service.updateDestination(user(req).id, numberId.parse(req.params.id), destinationInput.parse(req.body)))
  }
  const users: RequestHandler = async (req, res) => { res.json(await service.users(userQuery.parse(req.query))) }
  const audit: RequestHandler = async (req, res) => { res.json(await service.audit(page(req))) }
  const payments: RequestHandler = async (req, res) => { res.json(await service.payments(page(req))) }
  const fleet: RequestHandler = async (req, res) => { res.json(await service.fleet(user(req).id, page(req))) }
  const createBoat: RequestHandler = async (req, res) => {
    res.status(201).json(await service.createBoat(user(req).id, createBoatInput.parse(req.body)))
  }
  const editBoat: RequestHandler = async (req, res) => {
    res.json(await service.updateBoat(user(req).id, numberId.parse(req.params.id), fleetInput.parse(req.body)))
  }
  const schedule: RequestHandler = async (req, res) => {
    res.json(await service.schedule(numberId.parse(req.params.id), user(req).id))
  }
  const addSlot: RequestHandler = async (req, res) => {
    res.status(201).json(await service.addSlot(user(req).id, numberId.parse(req.params.id), slotInput.parse(req.body)))
  }
  const removeSlot: RequestHandler = async (req, res) => {
    await service.removeSlot(user(req).id, numberId.parse(req.params.id), numberId.parse(req.params.slotId))
    res.status(204).end()
  }
  const bookings: RequestHandler = async (req, res) => {
    const actor = user(req)
    res.json(await service.bookings(page(req), actor.role === 'OPERATOR' ? actor.id : undefined))
  }
  const cancel: RequestHandler = async (req, res) => {
    const actor = user(req)
    if (actor.role === 'CUSTOMER') throw new ApiError(403, 'FORBIDDEN', 'This action requires a staff account.')
    res.json(await service.cancel({ id: actor.id, role: actor.role }, uuid.parse(req.params.id)))
  }
  const analytics: RequestHandler = async (req, res) => {
    const actor = user(req)
    res.json(await service.analytics(actor.role === 'OPERATOR' ? actor.id : undefined))
  }
  return { profile, apply, applications, review, options, editDestination, users, audit, payments, fleet, createBoat, editBoat, schedule, addSlot, removeSlot, bookings, cancel, analytics }
}
