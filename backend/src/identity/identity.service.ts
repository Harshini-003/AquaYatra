import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import type { z } from 'zod'
import type { User } from '../generated/prisma/client.js'
import { ApiError } from '../middleware/errors.js'
import type { IdentityRepository } from './identity.repository.js'
import type { loginSchema, registerSchema } from './identity.schemas.js'

const tokenOptions = { issuer: 'aquayatra-api', audience: 'aquayatra-web' }
const cost = 12
const dummyHash = bcrypt.hash(randomBytes(24).toString('hex'), cost)

function publicUser({ id, email, name, role }: User) {
  return { id, email, name, role }
}

export function createIdentityService(repository: IdentityRepository, secret: string) {

  function session(user: User) {
    return {
      user: publicUser(user),
      accessToken: jwt.sign({ version: user.sessionVersion }, secret, { ...tokenOptions, subject: user.id, algorithm: 'HS256', expiresIn: '15m' }),
    }
  }

  return {
    async register({ email, name, password }: z.infer<typeof registerSchema>) {
      const passwordHash = await bcrypt.hash(password, cost)
      return session(await repository.create({ name, email, passwordHash }))
    },
    async login({ email, password }: z.infer<typeof loginSchema>) {
      const user = await repository.findByEmail(email)
      const matches = await bcrypt.compare(password, user?.passwordHash ?? await dummyHash)
      if (!matches || !user || user.suspendedAt) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
      }
      return session(user)
    },
    async authenticate(token: string) {
      let subject: string | undefined
      let version: unknown
      try {
        const payload = jwt.verify(token, secret, { ...tokenOptions, algorithms: ['HS256'] })
        if (typeof payload !== 'string') {
          subject = payload.sub
          version = payload.version
        }
      } catch {
        throw new ApiError(401, 'INVALID_SESSION', 'Sign in again to continue.')
      }
      const user = subject ? await repository.findById(subject) : null
      if (!user || user.suspendedAt || (version ?? 0) !== user.sessionVersion) throw new ApiError(401, 'INVALID_SESSION', 'Sign in again to continue.')
      return publicUser(user)
    },
  }
}

export type IdentityService = ReturnType<typeof createIdentityService>
