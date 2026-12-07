import { z } from 'zod'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80)
const page = z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).prefault('1')
const guests = z.number().int().min(1).max(100)
export const boatSlug = slug
const money = z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/)
export const boatQuery = z.strictObject({
  q: z.string().trim().max(100).optional(),
  region: slug.optional(),
  guests: z.string().regex(/^[1-9]\d{0,2}$/).transform(Number).pipe(guests).optional(),
  date: z.iso.date().optional(),
  minPrice: money.optional(),
  maxPrice: money.optional(),
  amenity: z.string().trim().min(1).max(80).optional(),
  page,
})
export const bookingQuery = z.strictObject({ page })
export const bookingId = z.uuid()
export const bookingInput = z.strictObject({
  slotId: z.number().int().positive().max(2147483647),
  guests,
  requestKey: z.uuid().transform(value => value.toLowerCase()),
})
