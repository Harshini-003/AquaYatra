import { useEffect, useState, type FormEvent } from 'react'
import { sessionToken } from './Account'
import { api } from './api'
import { authenticatedApi } from './travel-api'

type Saved = { boat: { slug: string; name: string } }
type Ratings = { average: number | null; count: number; items: { createdAt: string; rating: number; comment: string; operatorReply: string | null }[] }
type Availability = { boat: { name: string; capacity: number; amenities: string; demo: boolean }; slots: { startAt: string; price: string; available: boolean }[] }
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const message = (error: unknown) => error instanceof Error ? error.message : 'Please try again.'

function useData<T>(path: string, privateRequest = false, enabled = true) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const request = privateRequest ? authenticatedApi<T>(path, 'GET', undefined, controller.signal) : api<T>(path, { signal: controller.signal })
    request.then(result => { if (!controller.signal.aborted) setData(result) })
      .catch(problem => { if (!controller.signal.aborted) setError(message(problem)) })
    return () => controller.abort()
  }, [path, privateRequest, enabled])
  return { data, error, setData, setError }
}

function rating(result: Ratings) {
  return result.average === null ? 'No reviews yet' : `${result.average.toFixed(1)} / 5 · ${result.count} verified ${result.count === 1 ? 'review' : 'reviews'}`
}

export function BoatReviews({ slug }: { slug: string }) {
  const { data, error } = useData<Ratings>(`/boats/${slug}/reviews`)
  return <section className="shell collection"><h2>Verified reviews</h2>
    {error ? <p role="alert">{error}</p> : data ? <>
      <p>{rating(data)}</p>
      {data.items.map((item, index) => <article className="booking-notice review-card" key={`${item.createdAt}/${index}`}>
        <strong>{item.rating} / 5 · Verified booking</strong><p>{item.comment}</p>
        {item.operatorReply && <p><strong>Operator reply</strong> {item.operatorReply}</p>}
      </article>)}
    </> : <p role="status">Loading reviews…</p>}
  </section>
}

export function ReviewForm({ id }: { id: string }) {
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      await authenticatedApi(`/bookings/${id}/review`, 'POST', { rating: Number(form.get('rating')), comment: form.get('comment') })
      setSaved(true)
    } catch (problem) { setError(message(problem)) }
    finally { setPending(false) }
  }
  return saved ? <p role="status">Review published.</p> : <details><summary>Review this trip</summary>
    <form className="account-form" onSubmit={submit}>
      <label>Rating<select name="rating" defaultValue="" required><option value="">Choose a rating</option>
        {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} / 5</option>)}
      </select></label>
      <label>Your review<textarea name="comment" required maxLength={1000} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={pending}>{pending ? 'Publishing…' : 'Publish review'}</button>
    </form>
  </details>
}

function useWishlist() {
  const signedIn = Boolean(sessionToken())
  const state = useData<{ items: Saved[] }>('/wishlist', true, signedIn)
  const [pending, setPending] = useState('')
  const [status, setStatus] = useState('')
  async function save(slug: string, saved: boolean) {
    setPending(slug)
    setStatus('')
    state.setError('')
    try {
      await authenticatedApi(`/wishlist/${slug}`, saved ? 'PUT' : 'DELETE')
      state.setData(await authenticatedApi('/wishlist'))
      setStatus(saved ? 'Added to wishlist.' : 'Removed from wishlist.')
    } catch (problem) { state.setError(message(problem)) }
    finally { setPending('') }
  }
  return { ...state, signedIn, status, pending, save }
}

export function WishlistButton({ slug }: { slug: string }) {
  const { data, error, pending, signedIn, status, save } = useWishlist()
  const saved = data?.items.some(item => item.boat.slug === slug) ?? false
  if (!signedIn) return <a className="text-link" href={`/account?next=/boats/${slug}`}>Sign in to save</a>
  return <div className="booking-actions">
    <button type="button" className="text-link" disabled={!data || Boolean(pending)} onClick={() => void save(slug, !saved)}>
      {pending ? 'Updating…' : saved ? 'Remove from wishlist' : 'Add to wishlist'}
    </button>
    <a className="text-link" href="/wishlist">View wishlist</a>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
  </div>
}

export function Wishlist() {
  const { data, error, pending, signedIn, status, save } = useWishlist()
  return <section className="shell collection"><h1>Your wishlist</h1>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {!signedIn ? <a className="button" href="/account?next=/wishlist">Sign in to view wishlist</a> :
      data ? data.items.length ? <div className="history-list">{data.items.map(({ boat }) => <article className="booking-notice" key={boat.slug}>
        <h2>{boat.name}</h2>
        <div className="booking-actions"><a className="text-link" href={`/boats/${boat.slug}`}>View boat</a>
          <button type="button" className="text-link" disabled={Boolean(pending)} onClick={() => void save(boat.slug, false)}>Remove from wishlist</button></div>
      </article>)}</div> : <p>Your wishlist is empty.</p> : !error && <p role="status">Loading wishlist…</p>}
    <a className="text-link" href="/boats">Browse boats</a>
  </section>
}

export function Comparison({ slugs }: { slugs: string[] }) {
  return <section className="shell collection"><h2>Compare boats</h2>
    <p>Prices cover the entire boat. Times shown in IST.</p>
    {!slugs.length && <p>Select up to three boats from the results.</p>}
    <div className="comparison-grid">{slugs.map(slug => <ComparisonBoat key={slug} slug={slug} />)}</div>
  </section>
}

function ComparisonBoat({ slug }: { slug: string }) {
  const { data, error } = useData<Availability>(`/boats/${slug}/availability`)
  const ratings = useData<Ratings>(`/boats/${slug}/reviews`)
  if (!data) return <article className="booking-notice"><p role={error ? 'alert' : 'status'}>{error || 'Loading boat…'}</p></article>
  const next = data.slots.find(slot => slot.available)
  return <article className="booking-notice">
    <h3>{data.boat.name}</h3>{data.boat.demo && <p>Demo boat</p>}
    <dl className="comparison-data">
      <dt>Next departure price</dt><dd>{next ? money.format(Number(next.price)) : 'Unavailable'}</dd>
      <dt>Capacity</dt><dd>{data.boat.capacity} guests</dd>
      <dt>Amenities</dt><dd>{data.boat.amenities || 'None listed'}</dd>
      <dt>Rating</dt><dd>{ratings.error || (ratings.data ? rating(ratings.data) : 'Loading rating…')}</dd>
      <dt>Availability</dt><dd>{next ? date.format(new Date(next.startAt)) + ' IST' : 'No open departure'}</dd>
    </dl>
    <a className="text-link" href={`/boats/${slug}`}>Check all departures</a>
  </article>
}
