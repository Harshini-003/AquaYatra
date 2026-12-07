import { expect, test } from '@playwright/test'

test('public routes and signed-out entry points fit their viewport', async ({ page }) => {
  test.setTimeout(60000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const routes = [
    '/', '/explore', '/states/kerala', '/states/jammu-and-kashmir',
    '/states/andaman-and-nicobar-islands', '/states/uttar-pradesh', '/boats',
    '/plan', '/account', '/dashboard', '/bookings', '/notifications',
    '/about', '/contact', '/faq', '/privacy', '/terms', '/refunds', '/responsible-tourism', '/help',
    '/checkout/00000000-0000-4000-8000-000000000000',
    '/booking-ticket/00000000-0000-4000-8000-000000000000',
    '/route-does-not-exist',
  ]
  for (const route of routes) {
    await page.goto(route)
    if (route === '/boats') await expect(page.getByRole('heading', { name: 'Find your boat.' })).toBeVisible()
    else await expect(page.locator('main h1')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(page.viewportSize()!.width)
    if (route === '/bookings') await expect(page.getByRole('link', { name: 'Sign in to view bookings' })).toBeVisible()
  }
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Explore destinations' }).click()
  await expect(page).toHaveURL(/\/explore$/)
  expect(errors).toEqual([])
})
