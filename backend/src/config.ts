import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'
import { z } from 'zod'

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })
const workspaceConfig: Record<string, string> = {}
config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), processEnv: workspaceConfig, quiet: true })
for (const [key, value] of Object.entries(workspaceConfig)) {
  if (key !== 'GROQ_API_KEY' && process.env[key] === undefined) process.env[key] = value
}

const optionalSecret = z.preprocess(value => value === '' ? undefined : value, z.string().min(1).optional())
const environment = z.object({
  DATABASE_URL: z.url({ protocol: /^mysql$/ }),
  AQUAYATRA_JWT_SECRET: z.string().min(32),
  AQUAYATRA_ALLOWED_ORIGINS: z.string().default('http://localhost:5174,http://127.0.0.1:5174'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  HOST: z.string().default('127.0.0.1'),
  BOOKING_HOLD_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  RECOVERY_DELIVERY_URL: z.preprocess(value => value === '' ? undefined : value, z.url({ protocol: /^https$/ }).optional()),
  RECOVERY_DELIVERY_KEY: optionalSecret,
  RECOVERY_PUBLIC_ORIGIN: z.preprocess(value => value === '' ? undefined : value, z.url({ protocol: /^https$/ }).optional()),
  GROQ_API_KEY: optionalSecret,
  GROQ_MODEL: z.preprocess(value => value === '' ? undefined : value, z.string().min(1).optional()),
  RAZORPAY_KEY_ID: z.preprocess(value => value === '' ? undefined : value, z.string().regex(/^rzp_test_[A-Za-z0-9]+$/).optional()),
  RAZORPAY_KEY_SECRET: optionalSecret,
  RAZORPAY_WEBHOOK_SECRET: optionalSecret,
}).refine(config => Boolean(config.RAZORPAY_KEY_ID) === Boolean(config.RAZORPAY_KEY_SECRET), {
  path: ['RAZORPAY_KEY_ID'], message: 'Configure both Razorpay test credentials.',
})

export function loadConfig() {
  const result = environment.safeParse(process.env)
  if (!result.success) {
    const fields = result.error.issues.map(issue => issue.path.join('.')).join(', ')
    throw new Error(`Invalid or missing configuration fields: ${fields}`)
  }
  return result.data
}
