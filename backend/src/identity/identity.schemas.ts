import { z } from 'zod'

const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
const password = z.string().min(1).refine(value => Buffer.byteLength(value, 'utf8') <= 72)

export const loginSchema = z.strictObject({ email, password })
export const registerSchema = loginSchema.extend({
  name: z.string().trim().min(1).max(100),
  password: password.min(12),
})

export const recoveryRequestSchema = z.strictObject({ email })
export const recoveryResetSchema = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: password.min(12),
})
