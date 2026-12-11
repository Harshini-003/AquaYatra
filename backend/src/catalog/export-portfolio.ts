import { writeFile } from 'node:fs/promises'
import { states, territories } from './regions.js'
import { guides, inventory } from './seed-data.js'
import { guideSlug, sourcedGuides, sourceReviewDate } from './sourced-guides.js'

const regions = [
  ...states.map(name => ({ name, slug: guideSlug(name), kind: 'STATE' })),
  ...territories.map(name => ({ name, slug: guideSlug(name), kind: 'UNION_TERRITORY' })),
].sort((left, right) => left.name.localeCompare(right.name))
const names = new Map(regions.map(region => [region.slug, region.name]))
const destinations = [
  ...guides.map(([regionSlug, slug, name, type, image, alt, description, detail, sourceUrl]) =>
    ({ regionSlug, slug, name, type, image, alt, description, detail, sourceUrl })),
  ...sourcedGuides.map(([regionSlug, name, type, locality, description, sourceUrl]) =>
    ({ regionSlug, slug: guideSlug(name), name, type, image: '', alt: '', description, locality, sourceUrl,
      sourceReviewDate, detail: 'Check current access, local rules and weather with the destination authority.' })),
].map(guide => ({ ...guide, region: names.get(guide.regionSlug) }))
const byKey = new Map(destinations.map(guide => [`${guide.regionSlug}/${guide.slug}`, guide]))
if (byKey.size !== destinations.length || destinations.some(guide => !guide.region)) throw new Error('Invalid portfolio catalog')
const experiences = inventory.map(({ destinationSlug, regionSlug, ...item }) => {
  const destination = byKey.get(`${regionSlug}/${destinationSlug}`)
  if (!destination) throw new Error('Unknown portfolio experience destination')
  return { ...item, destination: { regionSlug, name: destination.name }, demo: true }
})
await writeFile(new URL('../../../frontend/public/portfolio-catalog.json', import.meta.url),
  JSON.stringify({ regions, destinations, experiences }) + '\n')
console.log(`Exported ${destinations.length} public guides and ${experiences.length} synthetic experiences.`)
