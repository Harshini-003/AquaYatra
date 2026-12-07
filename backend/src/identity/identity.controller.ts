import type { RequestHandler } from 'express'
import type { IdentityService } from './identity.service.js'
import { loginSchema, registerSchema } from './identity.schemas.js'

export function createIdentityController(service: IdentityService) {
  const register: RequestHandler = async (request, response) => {
    response.set('Cache-Control', 'no-store').status(201).json(await service.register(registerSchema.parse(request.body)))
  }
  const login: RequestHandler = async (request, response) => {
    response.set('Cache-Control', 'no-store').json(await service.login(loginSchema.parse(request.body)))
  }
  const me: RequestHandler = (request, response) => {
    response.set('Cache-Control', 'no-store').json(request.user)
  }
  return { register, login, me }
}
