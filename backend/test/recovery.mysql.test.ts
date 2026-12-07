import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { createCatalogRepository } from '../src/catalog/catalog.repository.js'
import { createCatalogService } from '../src/catalog/catalog.service.js'
import { createDatabase } from '../src/database.js'
import { createIdentityRepository } from '../src/identity/identity.repository.js'
import { createIdentityService } from '../src/identity/identity.service.js'
import { createRecoveryService } from '../src/identity/recovery.service.js'

const url = process.env.AQUAYATRA_BOOKING_TEST_DATABASE_URL

describe.skipIf(!url)('MySQL-backed password recovery', () => {
  it('rejects invalid, expired and reused links, and invalidates old sessions', async () => {
    const database = createDatabase(url!)
    const email = `recovery-${randomUUID()}@example.invalid`
    const password = 'AquaYatra test password'
    const updated = 'AquaYatra new password'
    const secret = 'recovery-test-secret-not-used-in-production'
    const identity = createIdentityService(createIdentityRepository(database), secret)
    const deliver = vi.fn<(email: string, token: string) => Promise<void>>(async () => {})
    const recovery = createRecoveryService(database, deliver)
    const app = createApp(identity, createCatalogService(createCatalogRepository(database)), [], undefined, undefined, undefined, undefined, undefined, recovery)
    const reset = (token: string) => request(app).post('/api/v1/auth/password/reset').send({ token, password: updated })
    try {
      const session = await identity.register({ email, name: 'Recovery fixture', password })
      const { id } = session.user
      const accepted = await request(app).post('/api/v1/auth/password/forgot').send({ email }).expect(202)
      const unknown = await request(app).post('/api/v1/auth/password/forgot').send({ email: `${randomUUID()}@example.invalid` }).expect(202)
      expect(accepted.text).toBe(unknown.text)
      await vi.waitFor(() => expect(deliver).toHaveBeenCalledTimes(1))
      const first = deliver.mock.calls[0][1]
      expect(accepted.text).not.toContain(first)
      expect((await database.passwordReset.findUniqueOrThrow({ where: { userId: id } })).digest).not.toBe(first)
      await reset('0'.repeat(64)).expect(400)
      await database.passwordReset.update({ where: { userId: id }, data: { expiresAt: new Date(0) } })
      await reset(first).expect(400)
      await recovery.request(email)
      const next = deliver.mock.calls[1][1]
      const concurrent = await Promise.all([reset(next), reset(next)])
      expect(concurrent.map(result => result.status).sort()).toEqual([204, 400])
      await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${session.accessToken}`).expect(401)
      await request(app).post('/api/v1/auth/login').send({ email, password }).expect(401)
      await request(app).post('/api/v1/auth/login').send({ email, password: updated }).expect(200)
    } finally {
      await database.user.deleteMany({ where: { email } })
      await database.$disconnect()
    }
  })
})
