import type { NoticeKind, Prisma } from '../generated/prisma/client.js'

export function addNotice(tx: Prisma.TransactionClient, bookingId: string, kind: NoticeKind) {
  return tx.bookingNotice.upsert({
    where: { bookingId_kind: { bookingId, kind } },
    create: { bookingId, kind }, update: {},
  })
}

// Called by both cancellation paths while they hold the boat lock.
export async function onCancellation(tx: Prisma.TransactionClient, bookingId: string) {
  await addNotice(tx, bookingId, 'CANCELLED')
  const changed = await tx.payment.updateMany({
    where: { bookingId, status: 'PAID' }, data: { status: 'REVIEW' },
  })
  if (changed.count) await addNotice(tx, bookingId, 'PAYMENT_REVIEW')
}
