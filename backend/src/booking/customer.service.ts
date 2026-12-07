import { ApiError } from '../middleware/errors.js'
import type { createCustomerRepository } from './customer.repository.js'

export function createCustomerService(repository: ReturnType<typeof createCustomerRepository>) {
  async function boatId(slug: string) {
    const boat = await repository.boat(slug)
    if (!boat) throw new ApiError(404, 'BOAT_NOT_FOUND', 'This boat could not be found.')
    return boat.id
  }
  return {
    wishlist: repository.wishlist,
    async save(customerId: string, slug: string, saved: boolean) {
      await repository.save(customerId, await boatId(slug), saved)
    },
    async reviews(slug: string) { return repository.reviews(await boatId(slug)) },
    async review(customerId: string, id: string, input: { rating: number; comment: string }) {
      const result = await repository.review(customerId, id, input)
      if (result === 'missing') throw new ApiError(404, 'BOOKING_NOT_FOUND', 'This reservation could not be found.')
      if (result === 'ineligible') throw new ApiError(409, 'REVIEW_INELIGIBLE', 'Review a reservation after its trip ends.')
      if (result === 'duplicate') throw new ApiError(409, 'REVIEW_EXISTS', 'You already reviewed this trip.')
    },
  }
}
