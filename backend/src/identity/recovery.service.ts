import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { lockCustomer } from '../booking/booking.repository.js'
import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { ApiError } from '../middleware/errors.js'

export type RecoveryDelivery = (email: string, token: string) => Promise<void>
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const lifetimeMs = 30 * 60 * 1000

export function createRecoveryService(database: PrismaClient, deliver?: RecoveryDelivery) {
  const transactions = { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }

  return {
    async request(email: string) {
      if (!deliver) return
      const user = await database.user.findUnique({ where: { email }, select: { id: true, suspendedAt: true } })
      if (!user || user.suspendedAt) return

      const token = randomBytes(32).toString('hex')
      await database.$transaction(async tx => {
        await lockCustomer(tx, user.id)
        const reset = { digest: digest(token), expiresAt: new Date(Date.now() + lifetimeMs) }
        await tx.passwordReset.upsert({ where: { userId: user.id }, create: { userId: user.id, ...reset }, update: reset })
      }, transactions)
      await deliver(email, token)
    },
    async reset(token: string, password: string) {
      const where = { digest: digest(token) }
      const reset = await database.passwordReset.findUnique({ where, select: { userId: true } })
      if (!reset) throw new ApiError(400, 'INVALID_RESET', 'This reset link is invalid or has expired.')

      const passwordHash = await bcrypt.hash(password, 12)
      const changed = await database.$transaction(async tx => {
        await lockCustomer(tx, reset.userId)
        const consumed = await tx.passwordReset.deleteMany({
          where: { ...where, userId: reset.userId, expiresAt: { gt: new Date() }, user: { suspendedAt: null } },
        })
        if (!consumed.count) return false
        await tx.user.update({ where: { id: reset.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } })
        return true
      }, transactions)
      if (!changed) throw new ApiError(400, 'INVALID_RESET', 'This reset link is invalid or has expired.')
    },
  }
}

export type RecoveryService = ReturnType<typeof createRecoveryService>
