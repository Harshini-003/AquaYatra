import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, api, apiUrl } from './api'
import { sessionToken } from './Account'
import { BoatReviews, Comparison, ReviewForm, WishlistButton } from './CustomerBoats'
import { photo } from './destinations'

type Boat = {
  slug: string
  name: string
  description: string
  amenities: string
  photo: { updatedAt: string } | null
  capacity: number
  demo: boolean
  destination: { name: string; regionSlug: string; image: string; alt: string; type: string }
}
type Slot = { id: number; startAt: string; endAt: string; price: string; available: boolean }
type Booking = {
  id: string
  status: 'RESERVED' | 'CANCELLED'
  guests: number
  holdExpiresAt?: string | null
  total: string
  paymentStatus: 'OPEN' | 'PAID' | 'REVIEW' | null
  reviewed: boolean
  slot: { id: number; startAt: string; endAt: string; boat: Pick<Boat, 'slug' | 'name' | 'demo'> }
}
type Page<T> = { items: T[]; hasMore: boolean }

const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
})
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const boatImage = (boat: Boat) => boat.photo
  ? apiUrl(`/dashboard/boat-photos/${boat.slug}?v=${encodeURIComponent(boat.photo.updatedAt)}`)
  : boat.destination.image ? photo(boat.destination.image) : undefined
const date = (value: string) => time.format(new Date(value))

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'AquaYatra is temporarily unavailable. Please try again.'
}

function authorization(token: string) {
  return { Authorization: `Bearer ${token}` }
}

function accountLink(path: string) {
  return `/account?next=${encodeURIComponent(path)}`
}

function PageLinks({ page, hasMore, path, query }: { page: number; hasMore: boolean; path: string; query?: URLSearchParams }) {
  function href(next: number) {
    const params = new URLSearchParams(query)
    params.set('page', String(next))
    return `${path}?${params}`
  }
  if (page === 1 && !hasMore) return null
  return <nav aria-label="Results pages" className="booking-actions">
    {page > 1 && <a className="text-link" href={href(page - 1)}>Previous page</a>}
    {hasMore && <a className="text-link" href={href(page + 1)}>Next page</a>}
  </nav>
}

export function BoatDiscovery() {
  const [comparison, setComparison] = useState<string[]>([])
  const query = new URLSearchParams(location.search)
  for (const field of ['guests', 'date', 'minPrice', 'maxPrice', 'amenity']) {
    if (!query.get(field)?.trim()) query.delete(field)
  }
  const search = query.toString()
  const region = query.get('region') ?? ''
  const page = Number(query.get('page') ?? 1)
  const [result, setResult] = useState<Page<Boat>>()
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void api<Page<Boat>>(`/boats${search ? `?${search}` : ''}`, { signal: controller.signal })
      .then(setResult)
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)) })
    return () => controller.abort()
  }, [search])

  return <>
    <section className="interior"><div className="shell">
      <p className="kicker"><span /> Private trips</p>
      <h1>Find your <em>boat.</em></h1>
      <p>Browse boats and check departure times before reserving.</p>
      <form action="/boats" className="search-panel fleet-search" role="search">
        {region && <input type="hidden" name="region" value={region} />}
        <label><span>Boat or destination<input name="q" defaultValue={query.get('q') ?? ''} maxLength={100} placeholder="e.g. Dal Lake" /></span></label>
        <label><span>Guests<input name="guests" type="number" min={1} max={100} defaultValue={query.get('guests') ?? ''} placeholder="Any group size" /></span></label>
        <button className="button" type="submit">Search boats</button>
        <label><span>Travel date (IST)<input name="date" type="date" defaultValue={query.get('date') ?? ''} /></span></label>
        <label><span>Minimum price (INR)<input name="minPrice" type="number" min="0" max="999999999.99" step="0.01" defaultValue={query.get('minPrice') ?? ''} /></span></label>
        <label><span>Maximum price (INR)<input name="maxPrice" type="number" min="0" max="999999999.99" step="0.01" defaultValue={query.get('maxPrice') ?? ''} /></span></label>
        <label><span>Amenities<input name="amenity" maxLength={80} defaultValue={query.get('amenity') ?? ''} /></span></label>
      </form>
      {region && <a className="text-link" href="/boats">Show boats in all regions</a>}
    </div></section>
    <section className="shell collection">
      {error ? <p role="alert">{error}</p> : !result ? <p role="status">Loading boats…</p> : <>
        {!result.items.length && <p>No boats match your search. <a className="text-link" href="/boats">Clear filters</a></p>}
        <div className="cards">{result.items.map(boat => <article className="fleet-card" key={boat.slug}>
          {boatImage(boat) && <img src={boatImage(boat)} alt={boat.photo ? boat.name : boat.destination.alt} loading="lazy" />}
          <div><p className="kicker">{boat.demo ? 'Demo boat' : boat.destination.type}</p>
            <h2>{boat.name}</h2><p>{boat.destination.name} · Up to {boat.capacity} guests</p>
            <a href={`/boats/${boat.slug}`} className="text-link" aria-label={`Check availability for ${boat.name}`}>Check availability</a>
            <label className="comparison-choice"><input type="checkbox" checked={comparison.includes(boat.slug)}
              disabled={comparison.length === 3 && !comparison.includes(boat.slug)}
              onChange={event => setComparison(current => event.target.checked ? [...current, boat.slug] : current.filter(slug => slug !== boat.slug))} /> Compare {boat.name}</label>
          </div>
        </article>)}</div>
        <PageLinks page={page} hasMore={result.hasMore} path="/boats" query={query} />
      </>}
    </section>
    <Comparison slugs={comparison} />
  </>
}

export function BoatAvailability({ slug }: { slug: string }) {
  const [detail, setDetail] = useState<{ boat: Boat; slots: Slot[] }>()
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(0)
  const [guests, setGuests] = useState('1')
  const [pending, setPending] = useState(false)
  const [confirmed, setConfirmed] = useState<Booking>()
  const [version, setVersion] = useState(0)
  const attempt = useRef<{ slotId: number; guests: number; key: string } | null>(null)
  const token = sessionToken()
  const slot = detail?.slots.find(item => item.id === selected && item.available)

  useEffect(() => {
    const controller = new AbortController()
    void api<{ boat: Boat; slots: Slot[] }>(`/boats/${encodeURIComponent(slug)}/availability`, { signal: controller.signal })
      .then(setDetail)
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)) })
    return () => controller.abort()
  }, [slug, version])

  async function reserve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!slot || !token || pending) return
    const groupSize = Number(guests)
    if (attempt.current?.slotId !== slot.id || attempt.current.guests !== groupSize) {
      attempt.current = { slotId: slot.id, guests: groupSize, key: crypto.randomUUID() }
    }
    setPending(true)
    setError('')
    try {
      const booking = await api<Booking>('/bookings', {
        method: 'POST',
        headers: { ...authorization(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId: slot.id, guests: groupSize, requestKey: attempt.current.key }),
      })
      setConfirmed(booking)
      setVersion(value => value + 1)
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status === 401 ? 'Your session expired. Sign in again to reserve.' : errorText(problem))
      if (problem instanceof ApiError && problem.status === 409) setVersion(value => value + 1)
    } finally {
      setPending(false)
    }
  }

  if (!detail) return <section className="shell collection">
    <a className="text-link" href="/boats">Browse boats</a>
    {error ? <p role="alert">{error}</p> : <p role="status">Loading availability…</p>}
  </section>
  const { boat, slots } = detail
  return <>
    <section className="interior state-hero">{boatImage(boat) && <img src={boatImage(boat)} alt={boat.photo ? boat.name : boat.destination.alt} />}<div className="hero-shade" />
      <div className="shell state-copy"><a className="back-link" href="/boats">Browse boats</a>
        <p className="kicker"><span /> {boat.destination.name}</p><h1>{boat.name}</h1><p>{boat.description}</p>
      </div>
    </section>
    <section className="shell state-content booking-layout">
      <div><h2>Choose a departure</h2><p>All times are in India Standard Time. {boat.demo && 'Demo boat, times and prices. '}Razorpay checkout uses test mode.</p>
        {confirmed ? <div className="booking-notice" role="status"><strong>{confirmed.status === 'RESERVED' ? (confirmed.holdExpiresAt ? 'Departure temporarily held' : 'Reservation confirmed') : 'Reservation cancelled'}</strong>
          {confirmed.holdExpiresAt && <p>Complete checkout before {date(confirmed.holdExpiresAt)} IST.</p>}
          <p>{date(confirmed.slot.startAt)} · {confirmed.guests} {confirmed.guests === 1 ? 'guest' : 'guests'}</p>
          <div className="booking-actions"><a className="text-link" href="/bookings">View booking history</a>
            {confirmed.status === 'RESERVED' && !confirmed.paymentStatus && Number(confirmed.total) >= 1 &&
              <a className="text-link" href={`/checkout/${confirmed.id}`}>Razorpay test checkout</a>}
          </div>
        </div> : slots.some(item => item.available) ? <form onSubmit={reserve} className="account-form">
          <label>Departure<select required value={selected || ''} onChange={event => setSelected(Number(event.target.value))} disabled={pending}>
            <option value="">Select an available time</option>
            {slots.map(item => <option key={item.id} value={item.id} disabled={!item.available}>{date(item.startAt)} · {money.format(Number(item.price))}{item.available ? '' : ' · Reserved'}</option>)}
          </select></label>
          <label>Guests<input type="number" min={1} max={boat.capacity} value={guests} onChange={event => setGuests(event.target.value)} required disabled={pending} /></label>
          {slot && <p role="status">Private boat total {money.format(Number(slot.price))}</p>}
          {error && <p className="account-error" role="alert">{error}</p>}
          {token && <button className="button" disabled={pending || !slot}>{pending ? 'Reserving…' : 'Reserve this boat'}</button>}
          <a className="text-link" href={accountLink(`/boats/${slug}`)}>{token ? 'Manage your account' : 'Sign in to reserve'}</a>
        </form> : <p role="status">{error || 'No departures are currently available.'}</p>}
      </div>
      <aside><h3>Private boat</h3><p>Up to {boat.capacity} guests. The listed price covers your group.</p>{boat.amenities && <p>Amenities: {boat.amenities}</p>}<WishlistButton slug={slug} /></aside>
    </section>
    <BoatReviews slug={slug} />
  </>
}

export function BookingHistory() {
  const token = sessionToken()
  const page = Number(new URLSearchParams(location.search).get('page') ?? 1)
  const [result, setResult] = useState<Page<Booking>>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [confirm, setConfirm] = useState('')

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    void api<Page<Booking>>(`/bookings?page=${page}`, { headers: authorization(token), signal: controller.signal })
      .then(setResult)
      .catch(error => { if (!controller.signal.aborted) setError(errorText(error)) })
    return () => controller.abort()
  }, [page, token])

  async function cancel(id: string) {
    if (!token || pending) return
    setPending(id)
    setError('')
    try {
      const booking = await api<Booking>(`/bookings/${id}/cancel`, { method: 'POST', headers: authorization(token) })
      setResult(previous => previous && ({ ...previous, items: previous.items.map(item => item.id === id ? booking : item) }))
      setConfirm('')
    } catch (problem) {
      setError(errorText(problem))
    } finally {
      setPending('')
    }
  }

  return <section className="shell collection">
    <p className="kicker"><span /> Your trips</p><h1>Booking history</h1>
    <div className="history-list">
      {error && <p role="alert">{error} <a className="text-link" href={accountLink('/bookings')}>My account</a></p>}
      {!token ? <a className="button" href={accountLink('/bookings')}>Sign in to view bookings</a>
        : !result && !error ? <p role="status">Loading reservations…</p>
        : result?.items.length === 0 ? <p>No reservations yet. <a className="text-link" href="/boats">Browse boats</a></p>
        : result?.items.map(item => {
          const canCancel = item.status === 'RESERVED' && new Date(item.slot.startAt).getTime() > Date.now()
          return <article className="booking-notice" key={item.id}>
            <p className="kicker" role="status">{item.status === 'CANCELLED' ? 'Cancelled' : canCancel ? (item.holdExpiresAt ? 'Held' : 'Reserved') : Date.parse(item.slot.endAt) <= Date.now() ? 'Completed' : 'Departed'}{item.slot.boat.demo ? ' · Demo' : ''}</p>
            <h2>{item.slot.boat.name}</h2>
            {item.status === 'RESERVED' && Date.parse(item.slot.endAt) <= Date.now() &&
              (item.reviewed ? <p>Review published.</p> : <ReviewForm id={item.id} />)}
            <p>{date(item.slot.startAt)} IST · {item.guests} {item.guests === 1 ? 'guest' : 'guests'} · {money.format(Number(item.total))}</p>
            {item.status === 'RESERVED' && item.holdExpiresAt && <p>Hold expires {date(item.holdExpiresAt)} IST.</p>}
            {item.paymentStatus && <p>{item.paymentStatus === 'PAID' ? 'Test payment received' : item.paymentStatus === 'REVIEW' ? 'Test payment requires reconciliation' : 'Test payment pending'}</p>}
            {item.status === 'RESERVED' && <div className="booking-actions">
              {canCancel && Number(item.total) >= 1 && (!item.paymentStatus || item.paymentStatus === 'OPEN') &&
                <a className="text-link" href={`/checkout/${item.id}`}>Razorpay test checkout</a>}
              {Date.parse(item.slot.endAt) > Date.now() && (item.paymentStatus === 'PAID' || (!item.paymentStatus && (item.slot.boat.demo || Number(item.total) === 0))) &&
                <a className="text-link" href={`/booking-ticket/${item.id}`}>Digital ticket</a>}
            </div>}
            {canCancel && <div className="booking-actions">
              {confirm === item.id ? <>
                <span>Release this reservation?</span>
                <button className="button" type="button" disabled={Boolean(pending)} onClick={() => void cancel(item.id)}>Confirm cancellation</button>
                <button className="text-link" type="button" disabled={Boolean(pending)} onClick={() => setConfirm('')}>Keep reservation</button>
              </> : <button className="text-link" type="button" disabled={Boolean(pending)} onClick={() => setConfirm(item.id)}>Cancel reservation</button>}
            </div>}
          </article>
        })}
    </div>
    {result && <PageLinks page={page} hasMore={result.hasMore} path="/bookings" />}
  </section>
}
