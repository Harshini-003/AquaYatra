import type { PrismaClient } from '../generated/prisma/client.js'
import { Prisma } from '../generated/prisma/client.js'
import { ApiError } from '../middleware/errors.js'

export function createIdentityRepository(database: PrismaClient) {
  return {
    findByEmail: async (email: string) => database.user.findUnique({ where: { email } }),
    findById: async (id: string) => database.user.findUnique({ where: { id } }),
    async create(input: { name: string; email: string; passwordHash: string }) {
      try {
        return await database.user.create({ data: input })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ApiError(409, 'EMAIL_EXISTS', 'An account already uses that email.')
        }
        throw error
      }
    },
  }
}

export type IdentityRepository = ReturnType<typeof createIdentityRepository>
