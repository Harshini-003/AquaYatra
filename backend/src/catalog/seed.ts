import { states, territories } from './regions.js'
import { demoExperiences } from './demo-experiences.js'
import { guideSlug, sourcedGuides, sourceReviewDate } from './sourced-guides.js'
import { loadConfig } from '../config.js'
import { createDatabase } from '../database.js'
import { lockBoat } from '../booking/booking.repository.js'
import type { RegionKind } from '../generated/prisma/client.js'

const guides = [
  [
    "kerala",
    "alappuzha",
    "Alappuzha",
    "Houseboats",
    "kerala",
    "Traditional houseboats moored in Alappuzha",
    "Drift past coconut groves and villages on the backwaters of Kerala.",
    "Follow the palm-lined canals of Alappuzha into the wide waters of Vembanad Lake. A traditional kettuvallam is a spacious way to spend an afternoon on the water.",
  ],
  [
    "jammu-and-kashmir",
    "dal-lake",
    "Dal Lake",
    "Shikara rides",
    "kashmir",
    "A shikara on Dal Lake at sunset",
    "Glide across Srinagar’s still waters in a traditional shikara.",
    "Start on Srinagar’s lakefront and paddle past houseboats and floating gardens. Late afternoon often brings soft light across the lake and its mountain backdrop.",
  ],
  [
    "andaman-and-nicobar-islands",
    "swaraj-dweep",
    "Swaraj Dweep",
    "Island cruises",
    "andaman",
    "Turquoise water at Radhanagar Beach on Swaraj Dweep",
    "Explore clear waters and forest-lined shores in the Bay of Bengal.",
    "Swaraj Dweep, also known as Havelock Island, is a base for exploring the archipelago. Radhanagar Beach offers a wide stretch of sand framed by tropical forest.",
  ],
  [
    "uttar-pradesh",
    "varanasi",
    "Varanasi",
    "River cruises",
    "varanasi",
    "Boats on the Ganges in Varanasi",
    "See the historic ghats from the Ganges as the city comes to life.",
    "The river offers a view of the stone steps and temples along Varanasi’s waterfront. Dawn and dusk give the ghats two distinctly different rhythms.",
  ],
  [
    'kerala', 'kumarakom', 'Kumarakom', 'Backwater cruises', '', '',
    'Explore the eastern banks of Vembanad Lake from a village threaded with canals.',
    'Kumarakom sits on the Kottayam side of Vembanad. Check seasonal access and departure arrangements locally before making travel plans.',
    'https://www.keralatourism.org/destination/kumarakom-kottayam/112/',
  ],
  [
    'goa', 'mandovi-river', 'Mandovi River', 'River cruises', '', '',
    'See the banks of the Mandovi from a cruise departing in Panaji.',
    'Goa Tourism Development Corporation describes an early evening cruise on the Mandovi. Check the operator for current departures and accessibility.',
    'https://goa-tourism.com/booking/evening_cruises/',
  ],
  [
    'rajasthan', 'lake-pichola', 'Lake Pichola', 'Lake boating', '', '',
    'Discover Udaipur from the water, with views of the City Palace and Jag Mandir.',
    'Incredible India lists boating on Lake Pichola. Check locally for operating hours and seasonal conditions before visiting.',
    'https://www.incredibleindia.gov.in/en/rajasthan/udaipur',
  ],
  ["tamil-nadu","ooty-lake","Ooty Lake","Lakes","ooty-lake","Boats on Ooty Lake beside a wooded shore","The boat house looks out over a lake in the Nilgiri hill town of Udhagamandalam.","Check the municipal guide for visitor information and confirm local boat operations before travel.","https://www.tnurbantree.tn.gov.in/uthagamandalam/places-of-interest/"],
  ["tamil-nadu","pykara-lake","Pykara Lake","Reservoirs","","","The lake lies on the road northwest of Ooty in the Nilgiris.","Allow time for the drive out of town and follow signs for designated visitor areas.","https://www.tnurbantree.tn.gov.in/uthagamandalam/tourist-places/"],
  ["tamil-nadu","emerald-lake","Emerald Lake","Lakes","","","The lake sits in the Nilgiris on the approach to Avalanche.","Check local access arrangements and respect the forested shoreline.","https://www.tnurbantree.tn.gov.in/uthagamandalam/tourist-places/"],
  ["tamil-nadu","kodaikanal-lake","Kodaikanal Lake","Lakes","","","A star-shaped lake anchors the hill town of Kodaikanal.","See its outline from Upper Lake View or explore the town streets around the shore.","https://www.tnurbantree.tn.gov.in/kodaikanal/places-of-interest/"],
  ["tamil-nadu","berijam-lake","Berijam Lake","Lakes","","","A forest lake outside Kodaikanal with controlled visitor access.","The municipality identifies a forest department permission requirement. Confirm current access before travelling.","https://www.tnurbantree.tn.gov.in/kodaikanal/places-of-interest/"],
  ["tamil-nadu","silver-cascade","Silver Cascade","Waterfalls","","","Water spills down the hillside on the approach to Kodaikanal.","View the cascade from designated roadside areas and follow local barriers.","https://www.tnurbantree.tn.gov.in/kodaikanal/places-of-interest/"],
  ["tamil-nadu","vaigai-dam","Vaigai Dam","Dams","","","The dam spans the Vaigai River near Andipatti in Theni district.","Check local visitor access and use designated viewing areas.","https://www.tnurbantree.tn.gov.in/theni/places-of-interest/"],
  ["kerala","ashtamudi-lake","Ashtamudi Lake","Backwaters","","","A wide, branching lake shapes the waterfront around Kollam.","Visit the shoreline and check local transport and weather before planning time on the water.","https://www.keralatourism.org/destination/ashtamudi-backwaters/426/"],
  ["kerala","varkala-beach","Varkala Beach","Beaches","","","The Arabian Sea meets a cliff-lined stretch of coast at Varkala.","Use designated paths and follow local sea and beach advisories.","https://www.keralatourism.org/articlesonkerala/08_02_202420240208095518_1.pdf"],
  ["kerala","payyambalam-beach","Payyambalam Beach","Beaches","","","A broad stretch of coast lies beside Kannur.","Plan a shore visit and follow posted conditions and lifeguard guidance.","https://www.keralatourism.org/malabar/destination_detailed_view/payyambalam-beach/114"],
  ["kerala","kappad-beach","Kappad Beach","Beaches","","","This coastal stop lies in Kozhikode district.","Visit the shoreline and follow locally marked access routes.","https://www.keralatourism.org/faq/how-many-days-you-need-to-see-important-destinations-in-kerala"],
  ["chandigarh","sukhna-lake","Sukhna Lake","Lakes","","","A reservoir fringed by a promenade at the foot of the Shivalik hills.","Chandigarh Tourism lists lake activities. Check the official guide for local visitor arrangements.","https://chandigarhtourism.gov.in/sukhna-lake"],
  ["uttarakhand","naini-lake","Naini Lake","Lakes","","","A crescent-shaped lake sits between the hills of Nainital.","Explore the town around the waterfront and confirm any local outings with the operator.","https://www.uttarakhandtourism.gov.in/explore/nainital"],
]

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
  await database.$transaction([...regions, ...destinations, ...sourcedDestinations])

  const demoBoats = [
    { slug: 'vembanad-houseboat', name: 'Vembanad Houseboat', capacity: 8, price: '6400.00', description: 'A private thatched-roof houseboat for a slow cruise through the backwaters.' },
    { slug: 'dal-lake-shikara', name: 'Dal Lake Shikara', capacity: 4, price: '1800.00', description: 'A traditional covered shikara for a private outing on Dal Lake.' },
    { slug: 'swaraj-dweep-cruiser', name: 'Swaraj Dweep Cruiser', capacity: 10, price: '8500.00', description: 'A private coastal cruise around the shores of Swaraj Dweep.' },
    { slug: 'kashi-river-boat', name: 'Kashi River Boat', capacity: 6, price: '2600.00', description: 'A private river outing with views of the Varanasi ghats.' },
  ]
  const inventory = [
    ...demoBoats.map((boat, index) => {
      const [regionSlug, destinationSlug] = guides[index]
      return { ...boat, regionSlug, destinationSlug, hours: 2, amenities: '' }
    }),
    ...demoExperiences,
  ]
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
