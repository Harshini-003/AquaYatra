import { portfolioMode } from './portfolio'
import { PortfolioExperiences } from './PortfolioExperiences'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { motion, MotionConfig, useReducedMotion } from 'framer-motion'
import { Anchor, ArrowDown, ArrowUpRight, Compass, MapPin, Search, Ship, UserRound, Waves } from 'lucide-react'
import '@fontsource-variable/manrope'
import '@fontsource-variable/playfair-display'
import { Account, hasSession } from './Account'
import { BoatAvailability, BoatDiscovery, BookingHistory } from './Boats'
import { Dashboards } from './Dashboards'
import { Wishlist } from './CustomerBoats'
import { Checkout, DigitalTicket, Notifications, TicketCheck } from './TravelBooking'
import { PasswordRecovery } from './PasswordRecovery'
import { MapPreview, TravelPlanner } from './TravelPlanner'
import { api } from './api'
import { destinations as offlineGuides, photo, photos } from './destinations'
import { Information, information } from './Information'
import './styles.css'

type Destination = (typeof offlineGuides)[number] & { sourceUrl?: string | null, locality?: string | null, sourceReviewDate?: string | null }
type Region = { slug: string; name: string; kind: 'STATE' | 'UNION_TERRITORY' }

function Brand() {
  return <a className="brand" href="/"><span><Waves size={23} /></span>Aqua<span className="brand-accent">Yatra</span></a>
}

function SearchForm({ initialQuery = '', initialType = '', region = '', experiences }: {
  initialQuery?: string; initialType?: string; region?: string; experiences: string[]
}) {
  const [draftType, setDraftType] = useState(initialType)
  useEffect(() => { setDraftType(initialType) }, [initialType])
  return <form className="search-panel" action="/explore" role="search" aria-label="Find destinations">
    {region && <input type="hidden" name="region" value={region} />}
    <label><MapPin /><span>Destination<input name="q" placeholder="State, city or destination" defaultValue={initialQuery} /></span></label>
    <label><Ship /><span>Experience<select name="type" value={draftType} onChange={event => setDraftType(event.target.value)}>
      <option value="">Any experience</option>
      {experiences.map(type => <option key={type}>{type}</option>)}
    </select></span></label>
    <button className="button" type="submit"><Search size={18} /> Explore waters</button>
  </form>
}

function DestinationCard({ destination, index }: { destination: Destination; index: number }) {
  const reduceMotion = useReducedMotion()
  return <motion.article className="card" layout={!reduceMotion} initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceMotion ? 0 : index * 0.07, duration: reduceMotion ? 0 : 0.35 }}>
    <a href={`/states/${destination.regionSlug}/${destination.slug}`} aria-label={`Explore ${destination.name}, ${destination.region}`}>
      {destination.image ? <img src={photo(destination.image)} alt={destination.alt} loading="lazy" /> : <Waves className="card-placeholder" aria-hidden="true" />}
      <span className="category">{destination.type}</span>
      <div className="card-copy"><span><MapPin size={13} /> {destination.region}</span><h3>{destination.name}</h3></div>
      <span className="card-open" aria-hidden="true"><ArrowUpRight size={19} /></span>
    </a>
  </motion.article>
}

function Home({ destinations, experiences }: { destinations: Destination[]; experiences: string[] }) {
  const reduceMotion = useReducedMotion()
  return <>
    <section className="hero">
      <img className="hero-image" src={photo('kerala-hero')} alt="" fetchPriority="high" />
      <div className="hero-shade" />
      <motion.div className="shell hero-copy" initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.55 }}>
        <p className="kicker"><span /> Discover India by water</p>
        <h1>Extraordinary<br />journeys <em>afloat.</em></h1>
        <p className="hero-intro">From Kerala’s palm-fringed backwaters to the stillness of Dal Lake, discover a different side of India.</p>
        <SearchForm experiences={experiences} />
        <a className="hero-scroll" href="#destinations"><ArrowDown size={15} /> Discover destinations</a>
      </motion.div>
      <a className="photo-location" href="/states/kerala"><MapPin size={16} /> Alappuzha, Kerala</a>
    </section>
    <section className="shell collection" id="destinations">
      <div className="section-head"><div><p className="kicker"><span /> The destination collection</p><h2>Find your next <em>escape.</em></h2></div><a className="text-link" href="/explore">View all destinations</a></div>
      <div className="cards">{destinations.map((destination, index) => <DestinationCard key={`${destination.regionSlug}/${destination.slug}`} destination={destination} index={index} />)}</div>
    </section>
    <section className="experience-section" id="experiences"><div className="shell experience-inner">
      <div className="experience-intro"><p className="kicker"><span /> On the water</p><h2>Travel at your <em>own pace.</em></h2></div>
      <div className="experience-links">{experiences.map(type => <a key={type} href={`/explore?type=${encodeURIComponent(type)}`}><Anchor size={18} /> {type}</a>)}</div>
    </div></section>
  </>
}

function Explore({ destinations, experiences, regions }: { destinations: Destination[]; experiences: string[]; regions: Region[] }) {
  const params = new URLSearchParams(location.search)
  const [type, setType] = useState(params.get('type') ?? '')
  const [region, setRegion] = useState(params.get('region') ?? '')
  const query = params.get('q')?.trim() ?? ''
  const [locality, setLocality] = useState(params.get('locality') ?? '')
  const [inventory, setInventory] = useState(params.get('inventory') ?? '')
  const [page, setPage] = useState(Math.max(1, Math.min(10000, Math.floor(Number(params.get('page'))) || 1)))
  const [remote, setRemote] = useState<{ key: string, items: Destination[], total: number, pageSize: number }>()
  const [unavailable, setUnavailable] = useState('')
  const search = new URLSearchParams()
  if (query) search.set('q', query)
  if (type) search.set('type', type)
  if (region) search.set('region', region)
  if (locality.trim()) search.set('locality', locality.trim())
  if (inventory) search.set('inventory', inventory)
  if (page > 1) search.set('page', String(page))
  const key = search.toString()

  const localResults = destinations.filter(destination =>
    (!type || type === destination.type) && (!region || region === destination.regionSlug) &&
    (!locality || destination.locality?.toLowerCase().includes(locality.trim().toLowerCase())) &&
    query.toLocaleLowerCase().split(/\s+/).every(term => `${destination.name} ${destination.region} ${destination.locality ?? ""} ${destination.type} ${destination.description} ${destination.detail}`.toLocaleLowerCase().includes(term)),
  )

  useEffect(() => {
    history.replaceState(null, '', key ? `/explore?${key}` : '/explore')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      void api<{ items: Destination[], total: number, pageSize: number }>(`/catalog/search?${key}`, { signal: controller.signal })
        .then(result => setRemote({ ...result, key }))
        .catch(() => { if (!controller.signal.aborted) setUnavailable(key) })
    }, 180)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [key])

  const matching = remote?.key === key ? remote : undefined
  const results = matching?.items ?? (inventory ? [] : localResults.slice((page - 1) * 16, page * 16))
  const total = matching?.total ?? (inventory ? 0 : localResults.length)
  const pageCount = Math.max(1, Math.ceil(total / (matching?.pageSize ?? 16)))

  return <>
    <section className="interior"><div className="shell">
      <p className="kicker"><span /> The destination collection</p><h1>Explore <em>India.</em></h1>
      <p>Find houseboats, shikaras and cruises across India’s waterways.</p><a className="text-link" href="/states">Browse states and territories</a>
      <SearchForm initialQuery={query} initialType={type} region={region} experiences={experiences} />
    </div></section>
    <section className="shell collection explore-results">
      <div className="filters"><div className="chips" aria-label="Filter by experience">
        {['', ...experiences].map(value => <button key={value} aria-pressed={type === value} onClick={() => { setType(value); setPage(1) }}>{value || 'All experiences'}</button>)}
      </div><label className="region-label">State or territory<select value={region} onChange={event => { setRegion(event.target.value); setPage(1) }}><option value="">All regions</option>{(regions.length ? regions.map(({ slug, name }) => [slug, name]) : [...new Map(destinations.map(item => [item.regionSlug, item.region]))]).map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}</select></label></div>
      <div className="filters">
        <label className="region-label">City or district<input value={locality} maxLength={100} onChange={event => { setLocality(event.target.value); setPage(1) }} /></label>
        <label className="region-label">Inventory<select value={inventory} onChange={event => { setInventory(event.target.value); setPage(1) }}>
          <option value="">All guides</option><option value="listed">With boat listings</option><option value="editorial">Editorial guides</option>
        </select></label>
      </div>
      {key && results.length > 0 && <a className="text-link" href="/explore">Clear filters</a>}
      {inventory && !matching && <p>{unavailable === key ? 'Booking inventory could not be checked.' : 'Checking inventory…'}</p>}
      <p className="result-count" role="status">{total} {total === 1 ? 'destination' : 'destinations'}{query && ` for “${query}”`}</p>
      {results.length ? <div className="cards">{results.map((destination, index) => <DestinationCard key={`${destination.regionSlug}/${destination.slug}`} destination={destination} index={index} />)}</div> : <div className="empty"><Compass size={30} /><h2>No destinations found</h2><p>Try a different search or clear your filters.</p><a className="button" href="/explore">Clear filters</a></div>}
      {pageCount > 1 && <nav aria-label="Destination result pages">
        <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {pageCount}</span>
        <button type="button" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </section>
  </>
}

function RegionDirectory({ regions, unavailable }: { regions: Region[]; unavailable: boolean }) {
  return <section className="shell collection">
    <h1>States and territories</h1>
    {unavailable ? <p role="alert">The region directory is unavailable. <a className="text-link" href="/explore">Explore available guides</a></p>
      : !regions.length ? <p role="status">Loading regions…</p>
      : (['STATE', 'UNION_TERRITORY'] as const).map(kind => <section className="region-group" key={kind}>
        <h2>{kind === 'STATE' ? 'States' : 'Union territories'}</h2>
        <ul className="region-grid">{regions.filter(region => region.kind === kind).map(region =>
          <li key={region.slug}><a href={`/states/${region.slug}`}>{region.name} <ArrowUpRight size={16} /></a></li>)}</ul>
      </section>)}
  </section>
}

function RegionPage({ region, destinations }: { region: Region; destinations: Destination[] }) {
  return <section className="shell collection">
    <a className="text-link" href="/states">States and territories</a>
    <h1>{region.name}</h1>
    {destinations.length ? <div className="cards region-group">{destinations.map((destination, index) =>
      <DestinationCard key={destination.slug} destination={destination} index={index} />)}</div>
      : <p className="region-group">Destination guides for this region are pending. <a className="text-link" href="/explore">Explore available guides</a></p>}
  </section>
}

function StatePage({ destination, siblings }: { destination: Destination; siblings: Destination[] }) {
  return <>
    <section className={`interior ${destination.image ? 'state-hero' : 'guide-intro'}`}>{destination.image && <><img src={photo(destination.image)} alt={destination.alt} /><div className="hero-shade" /></>}<div className="shell state-copy">
      <a className="back-link" href="/explore">Explore India</a><p className="kicker"><span /> {destination.region}</p><h1>{destination.name}</h1><p>{destination.description}</p>
    </div></section>
    <section className="shell state-content"><div><p className="kicker"><span /> On the water</p><h2>{destination.type}</h2><p>{destination.detail}</p>{destination.sourceUrl && <p><a className="text-link" href={destination.sourceUrl}>Tourism source</a>{destination.sourceReviewDate && ` · Reviewed ${destination.sourceReviewDate}`}</p>}{destination.image && destination.image !== 'ooty-lake' && <MapPreview region={destination.regionSlug} />}</div><aside><MapPin size={22} /><h3>{destination.region}</h3><p>{destination.locality ?? destination.name}</p>{!destination.image && <p>Photo unavailable</p>}<a className="text-link" href={`/boats?region=${encodeURIComponent(destination.regionSlug)}`}>Browse boats</a></aside></section>
    {siblings.length > 1 && <section className="shell collection"><h2>More in {destination.region}</h2><div className="cards region-group">{siblings.filter(item => item.slug !== destination.slug).map((item, index) => <DestinationCard key={item.slug} destination={item} index={index} />)}</div></section>}
  </>
}

function Footer() {
  return <footer><div className="shell footer-inner"><Brand /><nav className="footer-navigation" aria-label="Travel information">{Object.entries(information).map(([href, page]) => <a key={href} href={href}>{page.title}</a>)}</nav><details><summary>Photography credits</summary><ul>{photos.map(([title, author, file, license]) =>
    <li key={file}><a href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`}>{title}</a> by {author} · <a href={`https://creativecommons.org/${license.startsWith('zero') ? 'publicdomain' : 'licenses'}/${license}/`}>{license === 'zero/1.0' ? 'CC0 1.0' : `CC ${license.split('/')[0].toUpperCase()} ${license.split('/')[1]}`}</a> · {file === 'Ooty_Lake.jpg' ? 'Display cropped' : 'Resized and display cropped'}</li>,
  )}</ul></details></div></footer>
}

function App() {
  const path = location.pathname.replace(/\/$/, '') || '/'
  const [destinations, setDestinations] = useState<Destination[]>(offlineGuides)
  const [signedIn, setSignedIn] = useState(() => !portfolioMode && hasSession())
  const [catalogPending, setCatalogPending] = useState(true)
  const experiences = [...new Set(destinations.map(item => item.type))]
  const [regions, setRegions] = useState<Region[]>([])
  const [regionStatus, setRegionStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const info = Object.hasOwn(information, path) ? information[path as keyof typeof information] : undefined
  const guidePath = /^\/states\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(path)
  const siblings = guidePath ? destinations.filter(item => item.regionSlug === guidePath[1]) : []
  const region = regions.find(item => item.slug === guidePath?.[1])
  const destination = guidePath?.[2] ? siblings.find(item => item.slug === guidePath[2]) : siblings.length === 1 ? siblings[0] : undefined
  const boatSlug = /^\/boats\/([a-z0-9-]+)$/.exec(path)?.[1]
  const bookingTravel = /^\/(checkout|booking-ticket)\/([a-f0-9-]{36})$/.exec(path)
  const verification = /^\/ticket\/([a-f0-9]{48})$/.exec(path)
  const phaseSix = path === '/forgot-password' || path === '/reset-password' ? <PasswordRecovery reset={path === '/reset-password'} /> : path === '/wishlist' ? <Wishlist /> : path === '/plan' ? <TravelPlanner /> : path === '/notifications' ? <Notifications />
    : verification ? <TicketCheck token={verification[1]} /> : bookingTravel ?
      (bookingTravel[1] === 'checkout' ? <Checkout id={bookingTravel[2]} /> : <DigitalTicket id={bookingTravel[2]} />) : null
  const portfolioView = portfolioMode && (path === '/boats' || boatSlug)
    ? <PortfolioExperiences slug={boatSlug} />
    : portfolioMode && ((phaseSix && path !== '/plan') || ['/account', '/dashboard', '/bookings'].includes(path))
      ? <section className="shell collection"><h1>Full application feature</h1><p>Use the local Docker application for accounts, payments and saved bookings.</p><a href="/explore" className="text-link">Explore the portfolio catalog</a></section>
      : null
  const travelRoutes = path === '/boats' || path === '/bookings' || Boolean(boatSlug)
  const title = path === '/forgot-password' ? 'Forgot password' : path === '/reset-password' ? 'Reset password' : phaseSix ? (path === '/plan' ? 'Trip planner' : path === '/notifications' ? 'Notifications' : 'Reservation') : path === '/dashboard' ? 'Dashboard' : travelRoutes ? path === '/bookings' ? 'Booking history' : 'Boats' : info ? info.title : destination ? destination.name : region ? region.name : path === '/states' ? 'States and territories' : path === '/account' ? 'Account' : path === '/explore' ? 'Explore India' : path === '/' ? '' : 'Page not found'
  const isGuideRoute = Boolean(guidePath)

  useEffect(() => {
    if (path !== '/' && path !== '/explore' && !isGuideRoute) return
    const controller = new AbortController()
    void api<{ items: Destination[] }>('/catalog/destinations', { signal: controller.signal })
      .then(({ items }) => { if (!controller.signal.aborted) setDestinations(items) })
      .catch(() => { /* Keep the built-in editorial guides available during API downtime. */ })
      .finally(() => { if (!controller.signal.aborted) setCatalogPending(false) })
    return () => controller.abort()
  }, [path, isGuideRoute])

  useEffect(() => {
    if (path !== '/explore' && path !== '/states' && !isGuideRoute) return
    const controller = new AbortController()
    void api<{ items: Region[] }>('/catalog/regions', { signal: controller.signal })
      .then(({ items }) => {
        setRegions(items)
        setRegionStatus('ready')
      })
      .catch(() => { if (!controller.signal.aborted) setRegionStatus('unavailable') })
    return () => controller.abort()
  }, [path, isGuideRoute])

  useEffect(() => {
    document.title = path === '/wishlist' ? 'Wishlist | AquaYatra' : title ? `${title} | AquaYatra` : 'AquaYatra | Discover India by water'
  }, [path, title])
  return <MotionConfig reducedMotion="user">
    <a className="skip" href="#main">Skip to content</a>
    <header><div className="shell header-inner"><Brand /><nav aria-label="Main navigation">
      <a href="/" aria-current={path === '/' ? 'page' : undefined}>Home</a><a href="/explore" aria-current={path === '/explore' ? 'page' : undefined}>Explore India</a><a href="/boats" aria-current={path === '/boats' || boatSlug ? 'page' : undefined}>Boats</a><a href="/plan" aria-current={path === '/plan' ? 'page' : undefined}>Trip planner</a>
    </nav>{!portfolioMode && <a href="/account" className="header-action" aria-current={path === '/account' ? 'page' : undefined}><UserRound size={17} /> <span>{signedIn ? 'My account' : 'Sign in'}</span></a>}</div></header>
    {portfolioMode && <div className="portfolio-banner">Portfolio demo · Simulated bookings · No accounts or payments</div>}
    <main id="main" tabIndex={-1}>{portfolioView ?? phaseSix ?? (path === '/' ? <Home destinations={destinations.slice(0, 4)} experiences={experiences} /> : path === '/explore' ? <Explore destinations={destinations} experiences={experiences} regions={regions} /> : path === '/account' ? <Account onSessionChange={setSignedIn} /> : path === '/dashboard' ? <Dashboards /> : path === '/boats' ? <BoatDiscovery /> : boatSlug ? <BoatAvailability slug={boatSlug} /> : path === '/bookings' ? <BookingHistory /> : info ? <Information page={info} /> : path === '/states' ? <RegionDirectory regions={regions} unavailable={regionStatus === 'unavailable'} /> : destination ? <StatePage destination={destination} siblings={siblings} /> : guidePath && (catalogPending || regionStatus === 'loading') ? <p className="shell collection" role="status">Loading destination…</p> : region && !guidePath?.[2] ? <RegionPage region={region} destinations={siblings} /> : <section className="shell collection empty"><h1>Page not found</h1><a className="button" href="/explore">Explore destinations</a></section>)}</main>
    <Footer />
  </MotionConfig>
}

createRoot(document.getElementById('root')!).render(<App />)
