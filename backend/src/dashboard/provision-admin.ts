import { z } from 'zod'
import { lockCustomer } from '../booking/booking.repository.js'
import { loadConfig } from '../config.js'
import { createDatabase } from '../database.js'

const email = z.string().trim().toLowerCase().pipe(z.email()).parse(process.argv[2])
const database = createDatabase(loadConfig().DATABASE_URL)
try {
  await database.$transaction(async tx => {
    const account = await tx.user.findUnique({ where: { email }, select: { id: true } })
    if (!account) throw new Error('Register the administrator account first.')
    await lockCustomer(tx, account.id)
    const user = await tx.user.findUniqueOrThrow({ where: { id: account.id }, include: { operator: true } })
    if (user.role === 'ADMIN') return
    if (user.role !== 'CUSTOMER' || user.operator) throw new Error('Use a dedicated customer account with no operator application.')
    await tx.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } })
    await tx.auditEvent.create({ data: { actorId: user.id, action: 'ADMIN_PROVISIONED', subject: user.id } })
  })
  console.log('Administrator access is ready.')
} finally {
  await database.$disconnect()
}
