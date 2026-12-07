import { z } from 'zod'

export const application = z.strictObject({ business: z.string().trim().min(2).max(120) })
export const decision = z.strictObject({ status: z.enum(['APPROVED', 'REJECTED']) })
export const uuid = z.uuid()
export const numberId = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.number().max(2147483647))
export const paging = z.strictObject({ page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).prefault('1') })
export const userQuery = paging.extend({
  q: z.string().trim().max(120).optional(),
  role: z.enum(['CUSTOMER', 'OPERATOR', 'ADMIN']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
})
export const fleetInput = z.strictObject({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(500),
  capacity: z.number().int().min(1).max(100),
  amenities: z.string().trim().max(300),
})
export const createBoatInput = fleetInput.extend({ destinationId: z.number().int().positive().max(2147483647) })
export const departurePrice = z.string().regex(/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/)
export const slotInput = z.strictObject({
  startAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
  endAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
  price: departurePrice,
}).refine(slot => slot.startAt < slot.endAt, { path: ['endAt'], message: 'End time must follow start time.' })
export const destinationInput = z.strictObject({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(300),
  detail: z.string().trim().min(5).max(5000),
})
