import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('discovers, reserves and cancels a live demo boat', async ({ page }, info) => {
  test.skip(process.env.AQUAYATRA_LIVE_E2E !== '1', 'Requires a running API and seeded test database.')
  test.setTimeout(60000)
  const boat = info.project.name === 'mobile' ? 'Dal Lake Shikara' : 'Vembanad Houseboat'
  await page.goto('/boats')
  await page.getByLabel('Boat or destination').fill(boat)
  await page.getByRole('button', { name: 'Search boats' }).click()
  await page.getByRole('link', { name: `Check availability for ${boat}` }).click()
  await expect(page.getByRole('heading', { name: boat })).toBeVisible()
  await page.getByRole('link', { name: 'Sign in to reserve' }).click()
  await page.getByRole('button', { name: /Create an account/ }).click()
  await page.getByLabel('Full name').fill('Booking test traveler')
  await page.getByLabel('Email').fill(`phase4-${randomUUID()}@example.invalid`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await page.getByRole('link', { name: 'Return to the boat' }).click()
  const departures = page.getByLabel('Departure')
  const firstFree = await departures.locator('option:not([disabled])').nth(1).getAttribute('value')
  expect(firstFree).toBeTruthy()
  await departures.selectOption(firstFree!)
  const reservation = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/bookings',
  )
  await page.getByRole('button', { name: 'Reserve this boat' }).click()
  expect((await reservation).status()).toBe(201)
  await expect(page.getByText('Reservation confirmed', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'View booking history' }).click()
  const booking = page.locator('article').filter({ has: page.getByRole('heading', { name: boat }) })
  await expect(booking.getByRole('status')).toHaveText('Reserved · Demo')
  await booking.getByRole('button', { name: 'Cancel reservation', exact: true }).click()
  await booking.getByRole('button', { name: 'Confirm cancellation' }).click()
  await expect(booking.getByRole('status')).toHaveText('Cancelled · Demo')
  await page.goto(`/boats/${info.project.name === 'mobile' ? 'dal-lake-shikara' : 'vembanad-houseboat'}`)
  await expect(page.getByLabel('Departure').locator(`option[value="${firstFree}"]`)).toBeEnabled()
})
