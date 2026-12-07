import { PrismaMariaDb } from '@prisma/adapter-mariadb'
import { PrismaClient } from './generated/prisma/client.js'

export function createDatabase(url: string) {
  const adapter = new PrismaMariaDb(url)
  return new PrismaClient({ adapter })
}
