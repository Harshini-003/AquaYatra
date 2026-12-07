import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test.describe('MySQL-backed web flows', () => {
  test.skip(process.env.AQUAYATRA_LIVE_E2E !== '1', 'Requires a running API and seeded test database.')

  test('combines national destination filters and opens an editorial guide with a photo fallback', async ({ page, request }) => {
    await page.goto('/explore?region=andhra-pradesh&type=Lakes&inventory=editorial')
    const guide = page.getByRole('link', { name: /Explore Kolleru Lake/ })
    await expect(guide).toBeVisible()
    await guide.click()
    await expect(page.getByRole('heading', { name: 'Kolleru Lake' })).toBeVisible()
    await expect(page.getByText('Photo unavailable')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Tourism source' })).toHaveAttribute('href', /pib\.gov\.in/)
    const lookup = await request.get('/api/v1/catalog/search?locality=Hyderabad&type=Lakes&inventory=listed')
    expect(lookup.ok()).toBe(true)
    expect(await lookup.json()).toMatchObject({ total: 1, items: [{ slug: 'hussain-sagar' }] })
  })

  test('loads the live catalog and registers, restores and signs in to an account', async ({ page, request }) => {
    const catalogResponse = page.waitForResponse(response =>
      response.url().endsWith('/api/v1/catalog/destinations') && response.ok(),
    )
    await page.goto('/explore')
    const catalog = await (await catalogResponse).json()
    expect(catalog.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ regionSlug: 'kerala', slug: 'alappuzha' }),
      expect.objectContaining({ regionSlug: 'kerala', slug: 'kumarakom', sourceUrl: expect.stringContaining('keralatourism.org') }),
      expect.objectContaining({ regionSlug: 'goa', slug: 'mandovi-river' }),
      expect.objectContaining({ regionSlug: 'tamil-nadu', slug: 'berijam-lake', sourceUrl: expect.stringContaining('tnurbantree.tn.gov.in') }),
      expect.objectContaining({ regionSlug: 'chandigarh', slug: 'sukhna-lake' }),
      expect.objectContaining({ regionSlug: 'rajasthan', slug: 'lake-pichola' }),
    ]))
    await expect(page.getByRole('link', { name: /Explore Dal Lake/ })).toBeVisible()
    const regions = await request.get('/api/v1/catalog/regions')
    expect(regions.ok()).toBe(true)
    expect((await regions.json()).items).toHaveLength(36)
    await page.getByRole('link', { name: 'Browse states and territories' }).click()
    await expect(page.locator('.region-grid').getByRole('link')).toHaveCount(36)
    await page.getByRole('link', { name: 'Kerala', exact: true }).click()
    await page.getByRole('link', { name: 'Explore Kumarakom, Kerala' }).click()
    await expect(page.getByRole('link', { name: 'Tourism source' })).toBeVisible()

    await page.getByRole('link', { name: 'Sign in', exact: true }).click()
    await page.getByRole('button', { name: 'New to AquaYatra? Create an account' }).click()
    const email = `phase3-${randomUUID()}@example.invalid`
    const password = randomUUID()
    await page.getByLabel('Full name').fill('AquaYatra test traveler')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Create account', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible()

    const profileResponse = page.waitForResponse(response =>
      response.url().endsWith('/api/v1/auth/me') && response.ok(),
    )
    await page.reload()
    expect((await (await profileResponse).json()).email).toBe(email)
    await expect(page.getByText(email, { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Welcome aboard' })).toBeVisible()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByText(email, { exact: true })).toBeVisible()
  })
})

test('opens password recovery and gives a neutral response for an unknown address', async ({ page }) => {
  test.skip(process.env.AQUAYATRA_LIVE_E2E !== '1', 'Requires the live recovery endpoint.')
  await page.goto('/account')
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await page.getByRole('heading', { name: 'Forgot your password?' }).waitFor()
  await page.getByLabel('Email').fill(`absent-${randomUUID()}@example.invalid`)
  await page.getByRole('button', { name: 'Request reset link' }).click()
  await expect(page.getByRole('status')).toHaveText('If this account can receive recovery email, a reset link will be sent.')
})
