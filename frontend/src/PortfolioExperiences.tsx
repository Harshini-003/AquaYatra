import { useEffect, useState } from 'react'
import { portfolioCatalog, type PortfolioExperience } from './portfolio'

export function PortfolioExperiences({ slug }: { slug?: string }) {
  const [items, setItems] = useState<PortfolioExperience[]>()
  const [error, setError] = useState(false)
  const [simulated, setSimulated] = useState(false)
  const [query, setQuery] = useState('')
  const region = new URLSearchParams(location.search).get('region')
  useEffect(() => {
    let active = true
    void portfolioCatalog().then(data => { if (active) setItems(data.experiences) })
      .catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [])

  if (error) return <section className="shell collection"><h1>Demo experiences</h1><p role="alert">The catalog is unavailable.</p></section>
  if (!items) return <section className="shell collection"><h1>Demo experiences</h1><p role="status">Loading experiences…</p></section>
  const selected = items.find(item => item.slug === slug)
  return <section className="shell collection">
    <h1>{selected?.name ?? 'Demo experiences'}</h1>
    <p>Sample prices and trips for a browser simulation. The demo does not collect traveler details or payment.</p>
    {selected ? <article className="dashboard-panel">
      <p>{selected.destination.name} · Up to {selected.capacity} guests · {selected.hours} hours</p>
      <p>{selected.description}</p>
      <p>Sample total ₹{selected.price}{selected.amenities && ` · ${selected.amenities}`}</p>
      <button className="button" type="button" onClick={() => setSimulated(true)}>Simulate booking</button>
      {simulated && <p role="status">Simulation complete. No reservation was saved and no payment was taken.</p>}
      <p><a className="text-link" href="/boats">Browse all demo experiences</a></p>
    </article> : slug ? <p>Experience unavailable. <a className="text-link" href="/boats">Browse demos</a></p> : <>
      <label className="region-label">Search demo experiences<input value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className="cards">
        {items.filter(item => (!region || item.destination.regionSlug === region) &&
          `${item.name} ${item.destination.name}`.toLowerCase().includes(query.trim().toLowerCase())).map(item =>
          <article key={item.slug} className="dashboard-panel">
            <h2>{item.name}</h2><p>{item.destination.name} · Up to {item.capacity} guests</p>
            <a className="text-link" href={`/boats/${item.slug}`}>View demo experience</a>
          </article>)}
      </div>
      {region && <a className="text-link" href="/boats">Browse demos in all regions</a>}
    </>}
  </section>
}
