export type PortfolioExperience = {
  slug: string
  name: string
  capacity: number
  price: string
  hours: number
  amenities: string
  description: string
  destination: { regionSlug: string; name: string }
}

type PortfolioGuide = {
  slug: string
  name: string
  regionSlug: string
  region: string
  type: string
  description: string
  detail: string
  locality?: string
}

type PortfolioCatalog = {
  regions: { slug: string; name: string; kind: string }[]
  destinations: PortfolioGuide[]
  experiences: PortfolioExperience[]
}

export const portfolioMode = import.meta.env.MODE === 'portfolio'
let snapshot: Promise<PortfolioCatalog> | undefined

export function portfolioCatalog() {
  snapshot ??= fetch('/portfolio-catalog.json').then(async response => {
    if (!response.ok) throw new Error('The portfolio catalog is unavailable.')
    return await response.json() as PortfolioCatalog
  }).catch(error => {
    snapshot = undefined
    throw error
  })
  return snapshot
}

export async function portfolioResponse(path: string, options?: RequestInit) {
  const { pathname, searchParams } = new URL(path, location.origin)
  const data = await portfolioCatalog()
  options?.signal?.throwIfAborted()
  if (pathname === '/catalog/regions') return { items: data.regions }
  if (pathname === '/catalog/destinations') return { items: data.destinations }
  if (pathname === '/catalog/search') {
    const region = searchParams.get('region')
    const type = searchParams.get('type')
    const locality = searchParams.get('locality')?.toLowerCase()
    const inventory = searchParams.get('inventory')
    const words = (searchParams.get('q') ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean)
    const listedGuides = new Set(data.experiences.map(boat => `${boat.destination.regionSlug}/${boat.destination.name}`))
    const page = Math.max(1, Math.min(10000, Math.floor(Number(searchParams.get('page'))) || 1))
    const pageSize = 16
    const results = data.destinations.filter(guide => {
      const listed = listedGuides.has(`${guide.regionSlug}/${guide.name}`)
      const text = [guide.name, guide.region, guide.type, guide.description, guide.detail, guide.locality].join(' ').toLowerCase()
      return (!region || guide.regionSlug === region) && (!type || guide.type === type) &&
        (!locality || guide.locality?.toLowerCase().includes(locality)) &&
        (!inventory || listed === (inventory === 'listed')) && words.every(word => text.includes(word))
    })
    return { items: results.slice((page - 1) * pageSize, page * pageSize), total: results.length, page, pageSize }
  }
  if (pathname === '/planner' && options?.method === 'POST') {
    const input = JSON.parse(String(options.body)) as { region?: string; days?: number }
    const guides = data.destinations.filter(guide => guide.regionSlug === input.region)
    const first = guides[0]
    if (!first) throw new Error('Choose a destination with an AquaYatra guide.')
    const count = Math.min(5, Math.max(1, Math.floor(Number(input.days)) || 1))
    return {
      source: 'local', title: `${first.region} itinerary`,
      days: Array.from({ length: count }, (_, index) => {
        const guide = guides[index % guides.length]
        return { title: guide.name, activities: [guide.description, 'Check local access and conditions before visiting.'] }
      }),
    }
  }
  throw new Error('This feature requires the full AquaYatra application.')
}
