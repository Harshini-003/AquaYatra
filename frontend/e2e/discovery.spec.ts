import { expect, test, type Page } from '@playwright/test'
import { destinations } from '../src/destinations'

async function mockRegionalCatalog(page: Page) {
  await page.route('**/api/v1/catalog/regions', route => route.fulfill({ json: { items: [
    { slug: 'kerala', name: 'Kerala', kind: 'STATE' },
    { slug: 'chandigarh', name: 'Chandigarh', kind: 'UNION_TERRITORY' },
  ] } }))
  await page.route('**/api/v1/catalog/destinations', route => route.fulfill({ json: { items: [
    ...destinations,
    { slug: 'kumarakom', regionSlug: 'kerala', region: 'Kerala', name: 'Kumarakom', type: 'Backwater cruises', image: '', alt: '', description: 'Explore Vembanad Lake.', detail: 'Check seasonal access.', sourceUrl: 'https://www.keralatourism.org/destination/kumarakom-kottayam/112/' },
  ] } }))
}

test('searches destinations and opens the regional guide', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Extraordinary journeys afloat.' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Destination' }).fill('Srinagar')
  await page.getByRole('textbox', { name: 'Destination' }).press('Enter')
  await expect(page.getByRole('status')).toHaveText('1 destination for “Srinagar”')
  await page.getByRole('button', { name: 'Houseboats', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No destinations found' })).toBeVisible()
  await page.getByRole('link', { name: 'Clear filters' }).click()
  await page.getByRole('combobox', { name: 'State or territory' }).selectOption('jammu-and-kashmir')
  await page.getByRole('link', { name: /Explore Dal Lake/ }).click()
  await expect(page.getByRole('heading', { name: 'Dal Lake', exact: true })).toBeVisible()
  const photo = page.getByRole('img', { name: 'A shikara on Dal Lake at sunset' })
  await expect(photo).toBeVisible()
  await photo.evaluate((image: HTMLImageElement) => image.decode())
})

test('opens a sourced guide from a multi-guide state', async ({ page }) => {
  await mockRegionalCatalog(page)
  await page.goto('/states')
  const directory = page.locator('.region-grid')
  await expect(directory.getByRole('link')).toHaveCount(2)
  await directory.getByRole('link', { name: 'Kerala', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Kerala', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Explore Kumarakom, Kerala' }).click()
  await expect(page).toHaveURL(/\/states\/kerala\/kumarakom$/)
  await expect(page.getByRole('link', { name: 'Tourism source' })).toHaveAttribute('href', /keralatourism\.org/)
  await expect(page.getByRole('link', { name: 'Explore Alappuzha, Kerala' })).toBeVisible()
})

test('opens a region with guide coverage pending and links to travel information', async ({ page }) => {
  await mockRegionalCatalog(page)
  await page.goto('/states/chandigarh')
  await expect(page.getByText('Destination guides for this region are pending.')).toBeVisible()
  await page.getByRole('navigation', { name: 'Travel information' }).getByRole('link', { name: 'Responsible tourism' }).click()
  await expect(page.getByRole('heading', { name: 'Responsible tourism' })).toBeVisible()
})
