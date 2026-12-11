import { states, territories } from './regions.js'
import { guides, inventory } from './seed-data.js'
import { guideSlug, sourcedGuides, sourceReviewDate } from './sourced-guides.js'
import { loadConfig } from '../config.js'
import { createDatabase } from '../database.js'
import { lockBoat } from '../booking/booking.repository.js'
import type { RegionKind } from '../generated/prisma/client.js'

const database = createDatabase(loadConfig().DATABASE_URL)
try {
  const groups: [RegionKind, string[]][] = [['STATE', states], ['UNION_TERRITORY', territories]]
  const regions = groups.flatMap(([kind, names]) => names.map(name => {
    const slug = name.toLowerCase().replaceAll(' ', '-')
    return database.region.upsert({ where: { slug }, create: { slug, name, kind }, update: { name, kind } })
  }))
  const destinations = guides.map(([regionSlug, slug, name, type, image, alt, description, detail, sourceUrl], displayOrder) => {
    const guide = { regionSlug, slug, name, type, image, alt, description, detail, sourceUrl, displayOrder }
    return database.destination.upsert({
      where: { regionSlug_slug: { regionSlug, slug } },
      create: guide,
      update: guide,
    })
  })
  const sourcedDestinations = sourcedGuides.map(([regionSlug, name, type, locality, description, sourceUrl], index) => {
    const slug = guideSlug(name)
    const guide = {
      regionSlug, slug, name, type, image: '', alt: '', description,
      detail: 'Editorial guide. Public access, activities and permits depend on local rules. Confirm current arrangements with the managing authority.',
      locality: locality || null, sourceUrl, sourceReviewDate, displayOrder: guides.length + index,
    }
    return database.destination.upsert({
      where: { regionSlug_slug: { regionSlug, slug } },
      create: guide,
      update: guide,
    })
  })
  await database.$transaction(regions)
  const catalog = [...destinations, ...sourcedDestinations]
  for (let index = 0; index < catalog.length; index += 24) {
    await database.$transaction(catalog.slice(index, index + 24))
  }

  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  for (const { price, regionSlug, destinationSlug: slug, hours, ...demoBoat } of inventory) {
    const destination = await database.destination.findUniqueOrThrow({ where: { regionSlug_slug: { regionSlug, slug } } })
    await database.$transaction(async tx => {
      const boat = await tx.boat.upsert({
        where: { slug: demoBoat.slug },
        create: { ...demoBoat, destinationId: destination.id },
        update: {},
      })
      await lockBoat(tx, boat.id)
      const slots = Array.from({ length: 14 }, (_, index) => index + 1).flatMap(day =>
        [4, 9].map(hour => {
          const startAt = new Date(today.getTime() + (day * 24 + hour) * 3600000)
          const endAt = new Date(startAt.getTime() + hours * 3600000)
          return { boatId: boat.id, startAt, endAt, price }
        }),
      )
      await tx.availabilitySlot.createMany({ data: slots, skipDuplicates: true })
    })
  }
  console.log(`Seeded ${states.length} states, ${territories.length} union territories, ${guides.length + sourcedGuides.length} guides and ${inventory.length} demo boats.`)
} finally {
  await database.$disconnect()
}
