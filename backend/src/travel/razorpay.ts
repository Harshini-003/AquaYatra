import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ApiError } from '../middleware/errors.js'

const orderId = z.string().regex(/^order_[A-Za-z0-9]+$/).max(80)
const paymentId = z.string().regex(/^pay_[A-Za-z0-9]+$/).max(80)
export const signature = z.string().regex(/^[a-fA-F0-9]{64}$/)
export const checkoutResult = z.strictObject({ orderId, paymentId, signature })
export const providerPayment = z.object({
  id: paymentId, order_id: orderId, amount: z.number().int().positive(),
  currency: z.string(), status: z.string(), amount_refunded: z.number().int().nonnegative(),
})
const order = z.object({ id: orderId, receipt: z.string(), amount: z.number().int(), currency: z.string() })

export function validSignature(body: string | Buffer, secret: string, supplied: string) {
  if (!signature.safeParse(supplied).success) return false
  return timingSafeEqual(createHmac('sha256', secret).update(body).digest(), Buffer.from(supplied, 'hex'))
}

export function createRazorpay(keyId: string, secret: string) {
  if (!keyId.startsWith('rzp_test_')) throw new Error('Only Razorpay test-mode keys are supported.')
  const authorization = `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`
  async function request(path: string, payload?: object): Promise<unknown> {
    try {
      const response = await fetch(`https://api.razorpay.com/v1${path}`, {
        method: payload ? 'POST' : 'GET',
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: payload && JSON.stringify(payload), signal: AbortSignal.timeout(4000),
      })
      if (!response.ok) throw new Error('Razorpay request failed')
      return await response.json()
    } catch {
      throw new ApiError(503, 'CHECKOUT_UNAVAILABLE', 'Razorpay test checkout is temporarily unavailable.')
    }
  }
  return {
    keyId,
    verify: (orderIdValue: string, data: z.infer<typeof checkoutResult>) =>
      validSignature(`${orderIdValue}|${data.paymentId}`, secret, data.signature),
    async order(receipt: string, amount: number) {
      // The stable receipt reconciles a provider order created before a local rollback.
      const query = new URLSearchParams({ receipt, count: '2' })
      const found = z.object({ items: z.array(order).max(1) }).safeParse(await request(`/orders?${query}`))
      if (!found.success) throw new ApiError(502, 'ORDER_MISMATCH', 'Could not reconcile the test order.')
      const response = found.data.items[0] ?? await request('/orders', { amount, currency: 'INR', receipt })
      const result = order.safeParse(response)
      if (!result.success || result.data.receipt !== receipt || result.data.amount !== amount || result.data.currency !== 'INR') {
        throw new ApiError(502, 'ORDER_MISMATCH', 'Could not reconcile the test order.')
      }
      return result.data.id
    },
    async payment(id: string) {
      const result = providerPayment.safeParse(await request(`/payments/${encodeURIComponent(id)}`))
      if (!result.success || result.data.id !== id) throw new ApiError(502, 'PAYMENT_MISMATCH', 'Could not verify the test payment.')
      return result.data
    },
  }
}

export type RazorpayGateway = ReturnType<typeof createRazorpay>
