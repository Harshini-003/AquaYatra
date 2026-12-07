import type { RequestHandler } from 'express'
import { ApiError } from '../middleware/errors.js'
import { boatQuery, boatSlug, bookingId, bookingInput, bookingQuery } from './booking.schemas.js'
import type { BookingService } from './booking.service.js'

function customerId(user: Express.Request['user']) {
  if (!user) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
  return user.id
}

export function createBookingController(service: BookingService) {
  const discover: RequestHandler = async (req, res) => {
    res.json(await service.discover(boatQuery.parse(req.query)))
  }
  const availability: RequestHandler = async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await service.availability(boatSlug.parse(req.params.slug)))
  }
  const reserve: RequestHandler = async (req, res) => {
    const { booking, created } = await service.reserve(customerId(req.user), bookingInput.parse(req.body))
    res.status(created ? 201 : 200).json(booking)
  }
  const history: RequestHandler = async (req, res) => {
    res.json(await service.history(customerId(req.user), bookingQuery.parse(req.query).page))
  }
  const cancel: RequestHandler = async (req, res) => {
    res.json(await service.cancel(customerId(req.user), bookingId.parse(req.params.id)))
  }
  return { discover, availability, reserve, history, cancel }
}
