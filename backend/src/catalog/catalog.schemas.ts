import { z } from 'zod'

export const discoveryQuery = z.object({
  q: z.string().trim().max(100).optional(),
  region: z.string().regex(/^[a-z0-9-]{1,80}$/).optional(),
  type: z.string().trim().min(1).max(80).optional(),
  locality: z.string().trim().min(1).max(100).optional(),
  inventory: z.enum(['listed', 'editorial']).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
})

export type DiscoveryQuery = z.infer<typeof discoveryQuery>
