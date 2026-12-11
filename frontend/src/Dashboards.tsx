import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, api, apiUrl } from './api'
import { sessionToken } from './Account'

type Role = 'CUSTOMER' | 'OPERATOR' | 'ADMIN'
type Profile = { userId: string; business: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' }
type Application = Profile & { user: { name: string; email: string } }
type Metrics = { startAt: string; endAt: string; reservations: number; reservedValue: string; demoReservedValue: string; capturedFrom: string; capturedUntil: string; capturedTestValue: string; occupancyPercent: number | null; offeredHours: number; reservedHours: number }
type Fleet = { id: number; slug: string; name: string; description: string; capacity: number; amenities: string; archived: boolean; destination: { name: string }; photo: { updatedAt: string } | null }
type Departure = { id: number; startAt: string; endAt: string; price: string; _count: { bookings: number } }
type Trip = { id: string; status: string; customer: string; guests: number; total: string; slot: { startAt: string; boat: { name: string; demo: boolean } } }
type Guide = { id: number; name: string; regionSlug: string; description: string; detail: string }
type StaffUser = { id: string; name: string; email: string; role: Role; suspendedAt: string | null }
type StaffBoat = Pick<Fleet, 'id' | 'slug' | 'name' | 'description' | 'capacity' | 'amenities' | 'destination'> & { archived: boolean; operator: { business: string } | null }
type StaffReview = {
  bookingId: string; rating: number; comment: string; hiddenAt: string | null; operatorReply: string | null
  booking: { slot: { boat: { name: string } } }
}
type Audit = { id: number; actor: { name: string }; action: string; subject: string; createdAt: string }
type Payment = { bookingId: string; orderId: string; paymentId: string | null; amountMinor: number; status: 'OPEN' | 'PAID' | 'REVIEW'; booking: { slot: { boat: { name: string } } } }
type Page<T> = { items: T[]; hasMore: boolean }
type Change = (path: string, method: string, input?: object) => Promise<boolean>
type Controls = { revision: number; change: Change; pending: boolean }

const ist = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const utc = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const money = (amount: string) => currency.format(Number(amount))
const date = (value: string) => ist.format(new Date(value))
const errorText = (error: unknown) => error instanceof ApiError ? error.message : 'The dashboard could not reach AquaYatra.'

function dashboardApi<T>(path: string, method = 'GET', body?: object, signal?: AbortSignal) {
  const file = body instanceof File ? body : undefined
  return api<T>(`/dashboard${path}`, {
    method, signal, headers: { Authorization: `Bearer ${sessionToken() ?? ''}`, 'Content-Type': file?.type || 'application/json' },
    body: file ?? (body ? JSON.stringify(body) : undefined),
  })
}

function useData<T>(path: string, revision = 0) {
  const key = `${path}/${revision}`
  const [data, setData] = useState<{ key: string; value?: T; error?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    dashboardApi<T>(path, 'GET', undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData({ key, value }) })
      .catch(error => { if (!controller.signal.aborted) setData({ key, error: errorText(error) }) })
    return () => controller.abort()
  }, [key, path])
  return data?.key === key ? data : undefined
}

function Status({ data }: { data?: { error?: string } }) {
  return data?.error ? <p role="alert" className="account-error">{data.error}</p> : !data ? <p role="status">Loading…</p> : null
}

function Panel({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return <section id={id} className="dashboard-panel"><h2>{title}</h2>{children}</section>
}

function Pages({ page, more, onChange }: { page: number; more: boolean; onChange: (page: number) => void }) {
  return (page > 1 || more) && <div className="booking-actions">
    {page > 1 && <button type="button" className="text-link" onClick={() => onChange(page - 1)}>Previous page</button>}
    {more && <button type="button" className="text-link" onClick={() => onChange(page + 1)}>Next page</button>}
  </div>
}

function Rows<T>({ path, revision, render }: { path: string; revision: number; render: (item: T) => ReactNode }) {
  const [page, setPage] = useState(1)
  const data = useData<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}page=${page}`, revision)
  return <>
    <Status data={data} />
    {data?.value && <>
      {data.value.items.length ? <div className="dashboard-rows">{data.value.items.map(render)}</div> : <p>No records to display.</p>}
      <Pages page={page} more={data.value.hasMore} onChange={setPage} />
    </>}
  </>
}

function formData(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return new FormData(event.currentTarget)
}

function AccountProfile({ change, pending, viewer }: Pick<Controls, 'change' | 'pending'> & { viewer: { name: string; email: string } }) {
  return <Panel title="Your profile"><form className="account-form" onSubmit={event => {
      const target = event.currentTarget
      const data = formData(event)
      void change('/account/profile', 'PATCH', {
        name: data.get('name'), email: data.get('email'), currentPassword: data.get('currentPassword') || undefined,
      }).then(saved => { if (saved) { const password = target.elements.namedItem('currentPassword') as HTMLInputElement; password.value = '' } })
    }}>
      <label>Name<input name="name" defaultValue={viewer.name} minLength={2} maxLength={100} autoComplete="name" required /></label>
      <label>Email<input name="email" type="email" defaultValue={viewer.email} maxLength={254} autoComplete="email" required /></label>
      <label>Current password for email changes<input name="currentPassword" type="password" autoComplete="current-password" maxLength={72} /></label>
      <button className="button" disabled={pending}>Save profile</button>
    </form></Panel>
}

function Customer({ revision, change, pending, viewer }: Controls & { viewer: { name: string; email: string } }) {
  const profile = useData<Profile | null>('/application', revision)
  return <>
    <AccountProfile change={change} pending={pending} viewer={viewer} />
    <Panel title="Your reservations"><p>Review departure times or cancel upcoming bookings.</p><div className="booking-actions"><a className="button" href="/bookings">Open booking history</a><a className="text-link" href="/wishlist">View wishlist</a><a className="text-link" href="/notifications">Booking notifications</a></div></Panel>
    <Panel title="Become a boat operator">
      <Status data={profile} />
      {profile?.value && <p>{profile.value.business} · <strong>{profile.value.status}</strong></p>}
      {(profile?.value === null || profile?.value?.status === 'REJECTED') && <form className="account-form" onSubmit={event => {
        void change('/application', 'POST', { business: formData(event).get('business') })
      }}>
        <label>Business name<input name="business" minLength={2} maxLength={120} required /></label>
        <button className="button" disabled={pending}>Submit application</button>
      </form>}
    </Panel>
  </>
}

function Analytics({ scope, revision }: { scope: string; revision: number }) {
  const data = useData<Metrics>(`/${scope}/analytics`, revision)
  const value = data?.value
  return <Panel id="dashboard-analytics" title="Revenue and occupancy">
    <Status data={data} />
    {value && <>
      <p>{utc.format(new Date(value.startAt))} to {utc.format(new Date(value.endAt))} (exclusive, UTC)</p>
      <dl className="dashboard-metrics">
        <div><dt>Captured Razorpay test payments</dt><dd>{money(value.capturedTestValue)}</dd></div>
        <div><dt>Non-demo reservation value</dt><dd>{money(value.reservedValue)}</dd></div>
        <div><dt>Demo booking value</dt><dd>{money(value.demoReservedValue)}</dd></div>
        <div><dt>Occupancy</dt><dd>{value.occupancyPercent === null ? '—' : `${value.occupancyPercent}%`}</dd></div>
        <div><dt>Reservations</dt><dd>{value.reservations}</dd></div>
      </dl>
      {value.occupancyPercent !== null && <meter className="occupancy-meter" min={0} max={100} value={value.occupancyPercent} aria-label="Fleet occupancy percentage" />}
      <p>{value.reservedHours} of {value.offeredHours} scheduled boat-hours reserved. Confirmed test payments cover the last 30 days.</p>
    </>}
  </Panel>
}

function StaffBookings({ scope, revision, change, pending }: Controls & { scope: string }) {
  return <Panel id="dashboard-bookings" title="Booking management"><Rows<Trip> path={`/${scope}/bookings`} revision={revision} render={trip =>
    <article key={trip.id}>
      <h3>{trip.slot.boat.name}</h3><p>{trip.customer} · {date(trip.slot.startAt)} IST · {trip.guests} guests · {money(trip.total)}</p>
      <p>{trip.status}{trip.slot.boat.demo ? ' · Demo' : ''}</p>
      {trip.status === 'RESERVED' && Date.parse(trip.slot.startAt) > Date.now() &&
        <button className="text-link" disabled={pending} onClick={() => {
          if (window.confirm('Cancel this reservation and release its departure?')) void change(`/${scope}/bookings/${trip.id}/cancel`, 'POST')
        }}>Cancel reservation</button>}
    </article>
  } /></Panel>
}

function Schedule({ boat, revision, change, pending }: Controls & { boat: Fleet }) {
  const path = `/operator/fleet/${boat.id}/schedule`
  const departures = useData<Departure[]>(path, revision)
  return <>
    <h4>Departures</h4><Status data={departures} />
    {departures?.value?.map(slot => <div className="dashboard-departure" key={slot.id}>
      <p>{date(slot.startAt)} to {date(slot.endAt)} IST · {money(slot.price)}</p>
      {!slot._count.bookings && <button className="text-link" disabled={pending} onClick={() => void change(`${path}/${slot.id}`, 'DELETE')}>Remove departure</button>}
      {!slot._count.bookings && <details><summary>Edit departure price</summary>
        <form className="account-form" onSubmit={event => void change(`${path}/${slot.id}/price`, 'PATCH', { price: formData(event).get('price') })}>
          <label>New price (INR)<input name="price" inputMode="decimal" defaultValue={slot.price} required /></label>
          <button className="button" disabled={pending}>Save price</button>
        </form>
      </details>}
    </div>)}
    <form className="account-form" onSubmit={event => {
      const form = formData(event)
      void change(path, 'POST', { startAt: `${form.get('startAt')}:00+05:30`, endAt: `${form.get('endAt')}:00+05:30`, price: form.get('price') })
    }}>
      <label>Start (IST)<input name="startAt" type="datetime-local" required /></label>
      <label>End (IST)<input name="endAt" type="datetime-local" required /></label>
      <label>Price per private trip (INR)<input name="price" inputMode="decimal" required pattern="(0|[1-9][0-9]{0,9})([.][0-9]{1,2})?" /></label>
      <button className="button" disabled={pending}>Add departure</button>
    </form>
  </>
}

function boatPayload(form: FormData) {
  return { name: form.get('name'), description: form.get('description'), capacity: Number(form.get('capacity')), amenities: form.get('amenities') }
}

function BoatFields({ boat }: { boat?: Pick<Fleet, 'name' | 'description' | 'capacity' | 'amenities'> }) {
  return <>
    <label>Boat name<input name="name" required minLength={2} maxLength={100} defaultValue={boat?.name} /></label>
    <label>Description<textarea name="description" required minLength={5} maxLength={500} defaultValue={boat?.description} /></label>
    <label>Guest capacity<input name="capacity" type="number" min={1} max={100} required defaultValue={boat?.capacity ?? 4} /></label>
    <label>Amenities<input name="amenities" maxLength={300} defaultValue={boat?.amenities} /></label>
  </>
}

function BoatPhoto({ boat, change, pending }: { boat: Fleet; change: Change; pending: boolean }) {
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const source = file ? preview : boat.photo && apiUrl(`/dashboard/boat-photos/${boat.slug}?v=${encodeURIComponent(boat.photo.updatedAt)}`)
  const path = `/operator/fleet/${boat.id}/photo`
  return <section className="dashboard-photo"><h4>Boat photo</h4>
    {source && <img src={source} alt={file ? 'Selected boat photo preview' : boat.name} onError={() => setError('This image could not be previewed.')} />}
    <form className="account-form" onSubmit={event => {
      event.preventDefault()
      if (file) void change(path, 'PUT', file)
    }}>
      <label>Choose photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
        const selected = event.target.files?.[0]
        setError('')
        setPreview('')
        if (selected && (!['image/png', 'image/jpeg', 'image/webp'].includes(selected.type) || selected.size > 2 * 1024 * 1024)) {
          setFile(undefined)
          setError('Choose a PNG, JPEG or WebP image up to 2 MB.')
          return
        }
        setFile(selected)
      }} /></label>
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={!file || pending || Boolean(error)}>{boat.photo ? 'Replace photo' : 'Upload photo'}</button>
    </form>
    {boat.photo && <button className="text-link" type="button" disabled={pending} onClick={() => void change(path, 'DELETE')}>Delete photo</button>}
  </section>
}

function StaffReviews({ scope, revision, change, pending }: Controls & { scope: 'operator' | 'admin' }) {
  return <Rows<StaffReview> path={`/${scope}/reviews`} revision={revision} render={review => <article key={review.bookingId}>
    <h3>{review.booking.slot.boat.name}</h3>
    <p>{review.rating} / 5 · {review.hiddenAt ? 'Hidden' : 'Visible'}</p><p>{review.comment}</p>
    {review.operatorReply && <p>Operator reply: {review.operatorReply}</p>}
    {scope === 'admin' ? <button className="text-link" disabled={pending} onClick={() =>
      void change(`/admin/reviews/${review.bookingId}`, 'PATCH', { hidden: !review.hiddenAt })}>{review.hiddenAt ? 'Restore review' : 'Hide review'}</button>
      : <form className="account-form" onSubmit={event => {
        const reply = String(formData(event).get('reply') ?? '').trim()
        void change(`/operator/reviews/${review.bookingId}`, 'PATCH', { reply: reply || null })
      }}>
        <label>Reply<textarea name="reply" defaultValue={review.operatorReply ?? ''} maxLength={1000} /></label>
        <button className="button" disabled={pending}>Save reply</button>
      </form>}
  </article>} />
}

function Operator({ revision, change, pending }: Controls) {
  const [destinationPage, setDestinationPage] = useState(1)
  const destinations = useData<Page<Guide>>(`/operator/destinations?page=${destinationPage}`)
  const [opened, setOpened] = useState<number>()
  return <Panel id="dashboard-fleet" title="Fleet and departures">
    <details><summary>Add a boat</summary><Status data={destinations} />
      {destinations?.value && <>
        <form className="account-form" onSubmit={event => {
          const target = event.currentTarget
          const form = formData(event)
          void change('/operator/fleet', 'POST', { ...boatPayload(form), destinationId: Number(form.get('destinationId')) })
            .then(saved => { if (saved) target.reset() })
        }}>
          <BoatFields />
          <label htmlFor="operator-destination">Destination</label>
          <select id="operator-destination" name="destinationId" required defaultValue="">
            <option value="">Select a destination</option>
            {destinations.value.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <button className="button" disabled={pending}>Create boat</button>
        </form>
        <Pages page={destinationPage} more={destinations.value.hasMore} onChange={setDestinationPage} />
      </>}
    </details>
    <Rows<Fleet> path="/operator/fleet" revision={revision} render={boat => <article key={boat.id}>
      <h3>{boat.name}</h3><p>{boat.destination.name} · Up to {boat.capacity} guests</p>
      <div className="booking-actions"><button className="text-link" aria-expanded={opened === boat.id} onClick={() => setOpened(opened === boat.id ? undefined : boat.id)}>Manage boat</button>
        {boat.archived ? <span>Archived</span> : <a className="text-link" href={`/boats/${boat.slug}`}>View public listing</a>}</div>
      {opened === boat.id && <>
        <form className="account-form" onSubmit={event => void change(`/operator/fleet/${boat.id}`, 'PATCH', boatPayload(formData(event)))}>
          <BoatFields boat={boat} /><button className="button" disabled={pending}>Save boat details</button>
        </form>
        <BoatPhoto boat={boat} change={change} pending={pending} />
        <Schedule boat={boat} revision={revision} change={change} pending={pending} />
        {!boat.archived && <button className="text-link" disabled={pending} onClick={() => {
          if (window.confirm('Archive this boat and close it to new bookings? Existing reservations will be kept.')) {
            void change(`/operator/fleet/${boat.id}/archive`, 'POST')
          }
        }}>Archive boat</button>}
      </>}
    </article>} />
  </Panel>
}

function UserDirectory({ revision, change, pending }: Controls) {
  const [filter, setFilter] = useState('')
  return <>
    <form className="account-form" onSubmit={event => {
      const values = formData(event)
      const params = new URLSearchParams()
      for (const field of ['q', 'role', 'status']) { const value = String(values.get(field) ?? '').trim(); if (value) params.set(field, value) }
      setFilter(params.toString())
    }}>
      <label>Search users<input name="q" maxLength={120} placeholder="Name or email" /></label>
      <label>Role<select name="role"><option value="">All roles</option><option>CUSTOMER</option><option>OPERATOR</option><option>ADMIN</option></select></label>
      <label>Account status<select name="status"><option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select></label>
      <button className="button">Apply filters</button>
    </form>
    <Rows<StaffUser> key={filter} path={filter ? `/admin/users?${filter}` : '/admin/users'} revision={revision} render={item =>
      <article key={item.id}><h3>{item.name}</h3><p>{item.email} · {item.role} · {item.suspendedAt ? 'Suspended' : 'Active'}</p>
        {item.role !== 'ADMIN' && <button className="text-link" disabled={pending} onClick={() => {
          if (window.confirm(item.suspendedAt ? 'Activate this account?' : 'Suspend this account?')) {
            void change(`/admin/users/${item.id}/status`, 'PATCH', { suspended: !item.suspendedAt })
          }
        }}>{item.suspendedAt ? 'Activate user' : 'Suspend user'}</button>}
      </article>
    } />
  </>
}

function Administration({ revision, change, pending }: Controls) {
  const [tab, setTab] = useState('Operators')
  return <Panel id="dashboard-administration" title="Administration">
    <div className="chips" aria-label="Administration views">{['Operators', 'Users', 'Destinations', 'Boats', 'Reviews', 'Payments', 'Audit log'].map(value =>
      <button type="button" key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>{value}</button>,
    )}</div>
    {tab === 'Operators' && <Rows<Application> path="/admin/applications" revision={revision} render={item => <article key={item.userId}>
      <h3>{item.business}</h3><p>{item.user.name} · {item.user.email}</p><p>{item.status}</p>
      {item.status === 'PENDING' && <div className="booking-actions">
        <button className="button" disabled={pending} onClick={() => void change(`/admin/applications/${item.userId}`, 'PATCH', { status: 'APPROVED' })}>Approve operator</button>
        <button className="text-link" disabled={pending} onClick={() => void change(`/admin/applications/${item.userId}`, 'PATCH', { status: 'REJECTED' })}>Reject application</button>
      </div>}
    </article>} />}
    {tab === 'Users' && <UserDirectory revision={revision} change={change} pending={pending} />}
    {tab === 'Reviews' && <StaffReviews scope="admin" revision={revision} change={change} pending={pending} />}
    {tab === 'Boats' && <Rows<StaffBoat> path="/admin/boats" revision={revision} render={boat =>
      <article key={boat.id}><h3>{boat.name}</h3><p>{boat.destination.name} · {boat.operator?.business ?? 'Unassigned'} · {boat.archived ? 'Archived' : 'Listed'}</p>
        <details><summary>Edit boat details</summary>
          <form className="account-form" onSubmit={event => void change(`/admin/boats/${boat.id}`, 'PATCH', boatPayload(formData(event)))}>
            <BoatFields boat={boat} /><button className="button" disabled={pending}>Save boat details</button>
          </form>
        </details>
        <button className="text-link" disabled={pending} onClick={() => {
          if (window.confirm(boat.archived ? 'Restore this boat to public discovery?' : 'Archive this boat and close it to new bookings?')) {
            void change(`/admin/boats/${boat.id}/status`, 'PATCH', { archived: !boat.archived })
          }
        }}>{boat.archived ? 'Restore boat' : 'Archive boat'}</button>
      </article>
    } />}
    {tab === 'Destinations' && <Rows<Guide> path="/admin/destinations" revision={revision} render={item =>
      <article key={item.id}><h3>{item.name}</h3><p>{item.regionSlug}</p><details><summary>Edit guide</summary>
        <form className="account-form" onSubmit={event => {
          const form = formData(event)
          void change(`/admin/destinations/${item.id}`, 'PATCH', { name: form.get('name'), description: form.get('description'), detail: form.get('detail') })
        }}>
          <label>Name<input name="name" defaultValue={item.name} minLength={2} maxLength={100} required /></label>
          <label>Summary<textarea name="description" defaultValue={item.description} minLength={5} maxLength={300} required /></label>
          <label>Guide<textarea name="detail" defaultValue={item.detail} minLength={5} maxLength={5000} required /></label>
          <button className="button" disabled={pending}>Save guide</button>
        </form>
      </details></article>
    } />}
    {tab === 'Audit log' && <Rows<Audit> path="/admin/audit" revision={revision} render={item =>
      <article key={item.id}><h3>{item.action.toLowerCase().replaceAll('_', ' ')}</h3><p>{item.actor.name} · {date(item.createdAt)} IST</p><p>Record {item.subject}</p></article>
    } />}
    {tab === 'Payments' && <Rows<Payment> path="/admin/payments" revision={revision} render={item =>
      <article key={item.bookingId}><h3>{item.booking.slot.boat.name}</h3>
        <p>{currency.format(item.amountMinor / 100)} · {item.status === 'REVIEW' ? 'Needs reconciliation' : item.status === 'PAID' ? 'Captured' : 'Pending'}</p>
        <p>Test order {item.orderId}{item.paymentId && ` · Capture ${item.paymentId}`}</p>
      </article>
    } />}
  </Panel>
}

export function Dashboards() {
  const token = sessionToken()
  const [viewer, setViewer] = useState<{ name: string; email: string; role: Role }>()
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    api<{ name: string; email: string; role: Role }>('/auth/me', { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setViewer(result) })
      .catch(problem => { if (!controller.signal.aborted) setLoadError(errorText(problem)) })
    return () => controller.abort()
  }, [token])

  const change: Change = async (path, method, input) => {
    if (pending) return false
    setPending(true)
    setError('')
    setSaved(false)
    try {
      if (path === '/account/profile') {
        setViewer(await dashboardApi<{ name: string; email: string; role: Role }>(path, method, input))
      } else await dashboardApi(path, method, input)
      setRevision(value => value + 1)
      setSaved(true)
      return true
    } catch (problem) {
      setError(errorText(problem))
      return false
    } finally {
      setPending(false)
    }
  }

  const heading = viewer?.role === 'ADMIN' ? 'Admin dashboard' : viewer?.role === 'OPERATOR' ? 'Operator dashboard' : 'Customer dashboard'
  const scope = viewer?.role === 'ADMIN' ? 'admin' : 'operator'
  const props = { revision, change, pending }
  return <div className="shell collection dashboard-layout">
    <nav className="dashboard-navigation" aria-label="Dashboard navigation">
      <a href="/dashboard" aria-current="page">Overview</a>
      <a href="/account">My account</a>
      {viewer?.role === 'CUSTOMER' && <>
        <a href="/bookings">Booking history</a>
        <a href="/wishlist">Wishlist</a>
        <a href="/notifications">Notifications</a>
      </>}
      {viewer && viewer.role !== 'CUSTOMER' && <>
        <a href="#dashboard-analytics">Revenue and occupancy</a>
        {viewer.role === 'OPERATOR' ? <>
          <a href="#dashboard-fleet">Fleet and departures</a>
          <a href="#dashboard-reviews">Customer reviews</a>
        </> : <a href="#dashboard-administration">Administration</a>}
        <a href="#dashboard-bookings">Booking management</a>
      </>}
    </nav>
    <section className="dashboard">
    <p className="dashboard-breadcrumb"><a href="/">Home</a> / Dashboard</p>
    <p className="kicker"><span /> Your AquaYatra</p><h1>{heading}</h1>
    {!token || loadError ? <><p role={loadError ? 'alert' : undefined}>{loadError || 'Sign in to open your dashboard.'}</p><a className="button" href="/account">My account</a></>
      : !viewer ? <p role="status">Loading your dashboard…</p>
      : <>
        <p>Welcome, {viewer.name}. <a className="text-link" href="/account">My account</a></p>
        <div className="dashboard-feedback">
          {error && <p className="account-error" role="alert">{error}</p>}
          <p role="status">{saved ? 'Changes saved.' : ''}</p>
        </div>
        {viewer.role === 'CUSTOMER' ? <Customer {...props} viewer={viewer} /> : <>
          <Analytics scope={scope} revision={revision} />
          {viewer.role === 'OPERATOR' ? <><AccountProfile {...props} viewer={viewer} /><Operator {...props} /><Panel id="dashboard-reviews" title="Customer reviews"><StaffReviews scope="operator" {...props} /></Panel></> : <Administration {...props} />}
          <StaffBookings scope={scope} {...props} />
        </>}
      </>}
  </section>
  </div>
}
