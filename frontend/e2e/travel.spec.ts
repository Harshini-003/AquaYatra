import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('plans a trip, splits paise exactly, and opens an attributed map', async ({ page }) => {
  test.skip(process.env.AQUAYATRA_LIVE_E2E !== '1', 'Requires the seeded API.')
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
    contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
  }))
  await page.goto('/plan')
  await page.getByRole('button', { name: 'Create itinerary' }).click()
  await expect(page.getByText(/Local guide itinerary|Groq AI itinerary/)).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Day 2/ })).toBeVisible()
  await page.getByLabel('Total group cost (INR)').fill('100.00')
  await page.getByLabel('People sharing').fill('3')
  await expect(page.getByText('2 pay ₹33.33 and 1 pays ₹33.34.')).toBeVisible()
  await page.getByRole('button', { name: 'Open destination map' }).click()
  await expect(page.getByRole('region', { name: 'Map of Alappuzha' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'OpenStreetMap contributors' })).toBeVisible()
})

test('opens a demo QR ticket and sees booking notifications', async ({ page }, info) => {
  test.skip(process.env.AQUAYATRA_LIVE_E2E !== '1', 'Requires the seeded API.')
  await page.goto('/account')
  await page.getByRole('button', { name: /Create an account/ }).click()
  await page.getByLabel('Full name').fill('Ticket traveler')
  await page.getByLabel('Email').fill(`phase6-${randomUUID()}@example.invalid`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()
  await page.goto(info.project.name === 'mobile' ? '/boats/swaraj-dweep-cruiser' : '/boats/kashi-river-boat')
  const departures = page.getByLabel('Departure')
  const free = await departures.locator('option:not([disabled])').nth(1).getAttribute('value')
  await departures.selectOption(free!)
  await page.getByRole('button', { name: 'Reserve this boat' }).click()
  await page.getByRole('link', { name: 'View booking history' }).click()
  await page.getByRole('link', { name: 'Razorpay test checkout' }).click()
  const checkoutResponse = page.waitForResponse(response => response.url().endsWith('/payment/order'))
  await page.getByRole('button', { name: 'Open test checkout' }).click()
  const checkout = await checkoutResponse
  if (checkout.status() === 503) {
    await expect(page.getByRole('alert')).toContainText('Razorpay test checkout is unavailable')
  } else {
    expect(checkout.status()).toBe(200)
    // Leave a configured provider checkout untouched. This smoke test uses unsigned demo tickets.
    return
  }
  await page.getByRole('link', { name: 'Back to booking history' }).click()
  await page.getByRole('link', { name: 'Digital ticket' }).click()
  const qr = page.getByRole('img', { name: 'QR code for booking verification' })
  await expect(qr).toBeVisible()
  await expect(qr).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(qr).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('link', { name: 'Open ticket verification' }).click()
  await expect(page.getByText('Valid AquaYatra ticket')).toBeVisible()
  await page.goto('/notifications')
  await expect(page.getByRole('heading', { name: 'Reservation confirmed' })).toBeVisible()
  await page.getByRole('button', { name: 'Mark all as read' }).click()
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
})
