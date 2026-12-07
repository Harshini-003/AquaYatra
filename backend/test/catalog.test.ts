import { describe, expect, it } from 'vitest'
import { demoExperiences } from '../src/catalog/demo-experiences.js'
import { states, territories } from '../src/catalog/regions.js'
import { guideSlug, sourcedGuides, sourceReviewDate } from '../src/catalog/sourced-guides.js'

describe('seed catalog integrity', () => {
  it('gives each sourced guide a unique slug, an existing region and public HTTPS provenance', () => {
    const regions = new Set([...states, ...territories].map(guideSlug))
    const keys = sourcedGuides.map(([region, name, category, , summary, source]) => {
      expect(regions.has(region)).toBe(true)
      expect(guideSlug(name)).toMatch(/^[a-z0-9-]{1,80}$/)
      expect(category.length).toBeGreaterThan(0)
      expect(summary.length).toBeGreaterThan(0)
      const url = new URL(source)
      expect(url.protocol).toBe('https:')
      expect(url.username).toBe('')
      expect(url.password).toBe('')
      return `${region}/${guideSlug(name)}`
    })
    expect(new Set(keys).size).toBe(keys.length)
    expect(new Date(sourceReviewDate).toISOString().slice(0, 10)).toBe(sourceReviewDate)
  })

  it('covers the directory when combined with the initial listings and labels synthetic inventory', () => {
    const previous = ['andaman-and-nicobar-islands', 'chandigarh', 'goa', 'jammu-and-kashmir',
      'kerala', 'rajasthan', 'tamil-nadu', 'uttar-pradesh', 'uttarakhand']
    expect(new Set([...previous, ...sourcedGuides.map(([region]) => region)]).size).toBe(36)
    expect(new Set(demoExperiences.map(({ slug }) => slug)).size).toBe(demoExperiences.length)
    expect(demoExperiences.every(({ demo, description, hours }) =>
      demo && description.startsWith('Synthetic') && hours > 0 && hours <= 5)).toBe(true)
  })
})
