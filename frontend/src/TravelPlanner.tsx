import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { ApiError, api } from './api'
import { destinations } from './destinations'

const DestinationMap = lazy(() => import('./DestinationMap'))
type Guide = { regionSlug: string; name: string }
type Plan = { title: string; source: 'local' | 'groq'; days: { title: string; activities: string[] }[] }
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function MapPreview({ region }: { region: string }) {
  const [open, setOpen] = useState(false)
  return <div className="map-preview">
    {open ? <Suspense fallback={<p role="status">Loading map…</p>}><DestinationMap key={region} region={region} /></Suspense>
      : <button type="button" className="text-link" onClick={() => setOpen(true)}>Open destination map</button>}
  </div>
}

function CostSplit() {
  const [total, setTotal] = useState('')
  const [people, setPeople] = useState('2')
  const amount = /^(0|[1-9]\d{0,8})(\.\d{1,2})?$/.test(total) ? total.split('.') : null
  const count = /^[1-9]\d?$|^100$/.test(people) ? BigInt(people) : null
  const minor = amount && (BigInt(amount[0]) * 100n + BigInt((amount[1] ?? '').padEnd(2, '0')))
  const base = minor !== null && count ? minor / count : null
  const extra = minor !== null && count ? minor % count : 0n
  const format = (paise: bigint) => rupees.format(Number(paise) / 100)
  return <section className="dashboard-panel">
    <h2>Split the group cost</h2>
    <p>Enter the total for the group, including any extras you want to share.</p>
    <div className="account-form">
      <label>Total group cost (INR)<input value={total} onChange={event => setTotal(event.target.value)} inputMode="decimal" maxLength={12} placeholder="6400.00" /></label>
      <label>People sharing<input value={people} onChange={event => setPeople(event.target.value)} inputMode="numeric" maxLength={3} /></label>
    </div>
    <p role="status">{base === null || !count ? 'Enter an INR amount and a group size from 1 to 100.'
      : extra ? `${count - extra} ${count - extra === 1n ? 'pays' : 'pay'} ${format(base)} and ${extra} ${extra === 1n ? 'pays' : 'pay'} ${format(base + 1n)}.`
        : `${format(base)} per person.`}</p>
  </section>
}

export function TravelPlanner() {
  const initial = new URLSearchParams(location.search).get('region')
  const [guides, setGuides] = useState<Guide[]>(destinations)
  const [region, setRegion] = useState(initial && destinations.some(guide => guide.regionSlug === initial) ? initial : destinations[0].regionSlug)
  const [result, setResult] = useState<Plan>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    void api<{ items: Guide[] }>('/catalog/destinations', { signal: controller.signal }).then(({ items }) => {
      const firstGuideByRegion = new Map<string, Guide>()
      for (const item of items) {
        if (!firstGuideByRegion.has(item.regionSlug)) firstGuideByRegion.set(item.regionSlug, item)
      }
      const unique = [...firstGuideByRegion.values()]
      if (unique.length && !controller.signal.aborted) {
        setGuides(unique)
        setRegion(current => unique.some(guide => guide.regionSlug === current) ? current : unique[0].regionSlug)
      }
    }).catch(() => {})
    return () => controller.abort()
  }, [])

  async function plan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      setResult(await api<Plan>('/planner', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region, days: Number(form.get('days')), guests: Number(form.get('guests')), pace: form.get('pace') }),
      }))
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'Could not generate an itinerary. Try again shortly.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="shell collection dashboard">
    <p className="kicker"><span /> Your itinerary</p><h1>Plan a <em>water escape.</em></h1>
    <section className="dashboard-panel">
      <h2>Build an itinerary</h2>
      <form onSubmit={plan} className="account-form">
        <label>Destination<select value={region} onChange={event => setRegion(event.target.value)} disabled={busy}>
          {guides.map(guide => <option key={guide.regionSlug} value={guide.regionSlug}>{guide.name}</option>)}
        </select></label>
        <label>Days<input name="days" type="number" min={1} max={5} defaultValue={2} required /></label>
        <label>Guests<input name="guests" type="number" min={1} max={100} defaultValue={2} required /></label>
        <label>Pace<select name="pace" defaultValue="balanced"><option value="relaxed">Relaxed</option><option value="balanced">Balanced</option><option value="active">Active</option></select></label>
        <button className="button" disabled={busy}>{busy ? 'Planning…' : 'Create itinerary'}</button>
      </form>
      {error && <p role="alert" className="account-error">{error}</p>}
      {result && <div className="travel-itinerary" aria-live="polite">
        <h3>{result.title}</h3><p>{result.source === 'groq' ? 'Groq AI itinerary' : 'Local guide itinerary'}</p>
        <ol>{result.days.map((day, index) => <li key={index}><h4>Day {index + 1} · {day.title}</h4><ul>{day.activities.map((activity, item) => <li key={item}>{activity}</li>)}</ul></li>)}</ol>
      </div>}
      <MapPreview region={region} />
    </section>
    <CostSplit />
  </section>
}
