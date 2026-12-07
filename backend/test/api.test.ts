import bcrypt from 'bcrypt'
import express from 'express'
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createCatalogService } from '../src/catalog/catalog.service.js'
import type { User } from '../src/generated/prisma/client.js'
import { createIdentityService } from '../src/identity/identity.service.js'
import { requireAuth, requireRole } from '../src/middleware/auth.js'
import { handleError } from '../src/middleware/errors.js'

const secret = 'only-a-test-signing-key-not-used-by-the-server'
const password = 'Copper waves 2026'
const identity = { email: 'Guest@example.com', name: 'Guest', password }
let users: Map<string, User>

function setup() {
  const service = createIdentityService({
    async findByEmail(email) { return [...users.values()].find(user => user.email === email) ?? null },
    async findById(id) { return users.get(id) ?? null },
    async create(input) {
      const user: User = { ...input, id: 'test-user', sessionVersion: 0, role: 'CUSTOMER', createdAt: new Date(), suspendedAt: null }
      users.set(user.id, user)
      return user
    },
  }, secret)
  const region = { slug: 'kerala', name: 'Kerala', kind: 'STATE' } as const
  const catalog = createCatalogService({
    async listRegions() { return [region] },
    async discover() { return { items: [], total: 0, page: 1, pageSize: 16 } },
    async listDestinations() {
      return [{ slug: 'alappuzha', name: 'Alappuzha', type: 'Houseboats', image: 'kerala',
        alt: 'Houseboats', description: 'Kerala backwaters', detail: 'Explore the backwaters.', sourceUrl: null, locality: null, sourceReviewDate: null, region }]
    },
  })
  return { app: createApp(service, catalog, ['http://localhost:5174']), service }
}

beforeEach(() => { users = new Map() })

describe('AquaYatra API', () => {
  it('returns client errors for malformed JSON and unsupported encodings', async () => {
    const { app } = setup()
    await request(app).post('/api/v1/auth/login').type('json').send('{').expect(400)
    await request(app).post('/api/v1/auth/login').type('json').set('Content-Encoding', 'unsupported').send({}).expect(415)
    await request(app).post('/api/v1/auth/login').type('json').send({ password: 'a'.repeat(17000) }).expect(413)
    await request(app).get('/api/v1/unknown').expect(404)
  })
  it('exposes the public catalog and its documented destination shape', async () => {
    const { app } = setup()
    await request(app).get('/api/v1/catalog/regions').expect(200, {
      items: [{ slug: 'kerala', name: 'Kerala', kind: 'STATE' }],
    })
    const { body } = await request(app).get('/api/v1/catalog/destinations').expect(200)
    expect(body.items[0]).toMatchObject({ slug: 'alappuzha', regionSlug: 'kerala', region: 'Kerala' })
    const docs = await request(app).get('/api/v1/openapi.json').expect(200)
    expect(docs.body.paths['/api/v1/catalog/destinations']).toBeDefined()
    expect(docs.body.paths['/api/v1/catalog/search']).toBeDefined()
    await request(app).get('/api/v1/catalog/search?page=0').expect(400)
  })

  it('rate limits repeated authentication attempts', async () => {
    const { app } = setup()
    for (let attempt = 0; attempt < 20; attempt++) {
      await request(app).post('/api/v1/auth/login').send({}).expect(400)
    }
    const limited = await request(app).post('/api/v1/auth/login').send({}).expect(429)
    expect(limited.body.code).toBe('RATE_LIMITED')
  })

  it('preserves health and serves docs with security headers and explicit CORS', async () => {
    const { app } = setup()
    await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5174')
      .expect('Access-Control-Allow-Origin', 'http://localhost:5174')
      .expect('X-Content-Type-Options', 'nosniff').expect(200, { status: 'UP' })
    const denied = await request(app).get('/api/v1/health').set('Origin', 'https://untrusted.invalid')
    expect(denied.headers['access-control-allow-origin']).toBeUndefined()
    await request(app).get('/docs/').expect(200)
    await request(app).get('/docs/swagger-ui-bundle.js').expect(200)
    await request(app).get('/api/v1/openapi.json').expect(200)
  })

  it('validates registration, hashes credentials and authenticates a session', async () => {
    const { app } = setup()
    await request(app).post('/api/v1/auth/register').send({ ...identity, role: 'ADMIN' }).expect(400)
    const { body } = await request(app).post('/api/v1/auth/register').send(identity).expect(201)
    expect(body.user).toEqual({ id: 'test-user', email: 'guest@example.com', name: 'Guest', role: 'CUSTOMER' })
    expect(await bcrypt.compare(password, users.get('test-user')!.passwordHash)).toBe(true)
    await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${body.accessToken}`).expect(200, body.user)
    await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${body.accessToken}invalid`).expect(401)
    await request(app).post('/api/v1/auth/login').send({ email: identity.email, password: 'wrong' }).expect(401)
    await request(app).post('/api/v1/auth/login').send({ email: identity.email, password }).expect(200)
  })

  it('enforces current database roles for protected routes', async () => {
    const { app, service } = setup()
    const { body } = await request(app).post('/api/v1/auth/register').send(identity).expect(201)
    const protectedApp = express()
    protectedApp.get('/admin', requireAuth(service), requireRole('ADMIN'), (_request, response) => { response.sendStatus(204) })
    protectedApp.use(handleError)
    await request(protectedApp).get('/admin').expect(401)
    const authorization = `Bearer ${body.accessToken}`
    await request(protectedApp).get('/admin').set('Authorization', authorization).expect(403)
    users.get('test-user')!.role = 'ADMIN'
    await request(protectedApp).get('/admin').set('Authorization', authorization).expect(204)
  })
})
