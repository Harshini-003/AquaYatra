import type { RequestHandler } from 'express'
import type { Role } from '../generated/prisma/client.js'
import type { IdentityService } from '../identity/identity.service.js'
import { ApiError } from './errors.js'

declare global {
  namespace Express {
    interface Request {
      user?: Awaited<ReturnType<IdentityService['authenticate']>>
    }
  }
}

export function requireAuth(service: IdentityService): RequestHandler {
  return async (request, _response, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(request.get('authorization') ?? '')
    if (!match) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
    request.user = await service.authenticate(match[1])
    next()
  }
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
    if (!roles.includes(request.user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Your account cannot access this resource.')
    }
    next()
  }
}
