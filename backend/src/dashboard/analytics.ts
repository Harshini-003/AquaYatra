import { Prisma } from '../generated/prisma/client.js'
import type { DashboardRepository } from './dashboard.repository.js'

type Period = [start: number, end: number]

function coveredTime(periods: Period[]) {
  let covered = 0
  let lastEnd = 0
  for (const [start, end] of periods.sort((a, b) => a[0] - b[0])) {
    covered += Math.max(0, end - Math.max(start, lastEnd))
    lastEnd = Math.max(end, lastEnd)
  }
  return covered
}

export async function dashboardAnalytics(repository: DashboardRepository, operatorId?: string) {
  const capturedUntil = new Date()
  const startAt = new Date(capturedUntil)
  startAt.setUTCHours(0, 0, 0, 0)
  const endAt = new Date(startAt.getTime() + 30 * 86400000)
  const capturedFrom = new Date(capturedUntil.getTime() - 30 * 86400000)
  const [rows, captures] = await Promise.all([
    repository.analytics(startAt, endAt, operatorId),
    repository.capturedPayments(capturedFrom, capturedUntil, operatorId),
  ])
  const boats = new Map<number, { offered: Period[]; reserved: Period[] }>()
  let reservedValue = new Prisma.Decimal(0)
  let demoReservedValue = new Prisma.Decimal(0)
  let reservations = 0

  for (const row of rows) {
    const periods = boats.get(row.boatId) ?? { offered: [], reserved: [] }
    boats.set(row.boatId, periods)
    const interval: Period = [
      Math.max(startAt.getTime(), row.startAt.getTime()),
      Math.min(endAt.getTime(), row.endAt.getTime()),
    ]
    periods.offered.push(interval)
    if (row.bookings.length) periods.reserved.push(interval)
    for (const booking of row.bookings) {
      if (row.startAt < startAt) continue
      if (row.boat.demo) demoReservedValue = demoReservedValue.plus(booking.total)
      else reservedValue = reservedValue.plus(booking.total)
      reservations++
    }
  }

  let offered = 0
  let reserved = 0
  for (const boat of boats.values()) {
    offered += coveredTime(boat.offered)
    reserved += coveredTime(boat.reserved)
  }
  return {
    startAt, endAt, reservations, reservedValue: reservedValue.toFixed(2),
    demoReservedValue: demoReservedValue.toFixed(2),
    capturedFrom, capturedUntil,
    capturedTestValue: new Prisma.Decimal(captures._sum.amountMinor ?? 0).div(100).toFixed(2),
    occupancyPercent: offered ? Math.round(1000 * reserved / offered) / 10 : null,
    offeredHours: Math.round(offered / 36000) / 100,
    reservedHours: Math.round(reserved / 36000) / 100,
  }
}
