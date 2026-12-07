import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('publishes a verified review from completed booking history', async ({ page }, info) => {
  const prefix = info.project.name === 'mobile' ? 'AQUAYATRA_E2E_MOBILE_REVIEW' : 'AQUAYATRA_E2E_REVIEW'
  const email = process.env[`${prefix}_EMAIL`]
  const password = process.env[`${prefix}_PASSWORD`]
  const boat = process.env[`${prefix}_BOAT`] ?? 'kashi-river-boat'
  const comment = `A wonderful verified trip. ${randomUUID()}`
  test.skip(!email || !password, 'Requires a completed booking fixture.')
  await page.goto('/account')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()
  await page.goto('/bookings')
  await page.getByText('Review this trip', { exact: true }).click()
  await page.getByLabel('Rating').selectOption('5')
  await page.getByLabel('Your review').fill(comment)
  await page.getByRole('button', { name: 'Publish review' }).click()
  await expect(page.getByText('Review published.')).toBeVisible()
  await page.goto(`/boats/${boat}`)
  await expect(page.getByText(comment)).toBeVisible()
  await expect(page.getByText('5.0 / 5 · 1 verified review')).toBeVisible()
  const adminEmail = process.env.AQUAYATRA_E2E_ADMIN_EMAIL
  const adminPassword = process.env.AQUAYATRA_E2E_ADMIN_PASSWORD
  if (adminEmail && adminPassword) {
    const admin = await page.context().newPage()
    try {
      await admin.goto('/account')
      await admin.getByLabel('Email').fill(adminEmail)
      await admin.getByLabel('Password').fill(adminPassword)
      await admin.getByRole('button', { name: 'Sign in', exact: true }).click()
      await admin.getByRole('link', { name: 'Open dashboard' }).click()
      await admin.getByRole('button', { name: 'Reviews', exact: true }).click()
      const review = admin.locator('article').filter({ hasText: comment })
      await review.getByRole('button', { name: 'Hide review' }).click()
      await expect(review.getByRole('button', { name: 'Restore review' })).toBeVisible()
      await page.reload()
      await expect(page.getByText('No reviews yet')).toBeVisible()
      await review.getByRole('button', { name: 'Restore review' }).click()
      await expect(review.getByRole('button', { name: 'Hide review' })).toBeVisible()
      await page.reload()
      await expect(page.getByText('5.0 / 5 · 1 verified review')).toBeVisible()
    } finally { await admin.close() }
  }
})

test('compares live boats and saves and removes an owned wishlist item', async ({ page }) => {
  test.skip(process.env.AQUAYATRA_LIVE_E2E !== '1', 'Requires seeded Express and MySQL.')
  test.setTimeout(60000)
  await page.goto('/boats')
  await page.getByRole('checkbox', { name: 'Compare Dal Lake Shikara' }).check()
  await page.getByRole('checkbox', { name: 'Compare Vembanad Houseboat' }).check()
  const comparison = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Compare boats' }) })
  await expect(comparison.getByRole('heading', { name: 'Dal Lake Shikara' })).toBeVisible()
  await expect(comparison.getByRole('heading', { name: 'Vembanad Houseboat' })).toBeVisible()
  await expect(comparison.getByText('Next departure price')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.goto('/account')
  await page.getByRole('button', { name: /Create an account/ }).click()
  await page.getByLabel('Full name').fill('Wishlist traveler')
  await page.getByLabel('Email').fill(`wishlist-${randomUUID()}@example.invalid`)
  await page.getByLabel('Password').fill(randomUUID())
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()
  await page.goto('/boats/dal-lake-shikara')
  await expect(page.getByRole('heading', { name: 'Verified reviews' })).toBeVisible()
  await page.getByRole('button', { name: 'Add to wishlist' }).click()
  await expect(page.getByText('Added to wishlist.')).toBeVisible()
  await page.getByRole('link', { name: 'View wishlist' }).click()
  await expect(page.getByRole('heading', { name: 'Dal Lake Shikara' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove from wishlist' }).click()
  await expect(page.getByText('Your wishlist is empty.')).toBeVisible()
})
