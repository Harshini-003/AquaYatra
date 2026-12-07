import { useEffect, useRef, useState } from 'react'
import { circleMarker, map, tileLayer } from 'leaflet'
import 'leaflet/dist/leaflet.css'

const places = {
  kerala: { name: 'Alappuzha', position: [9.50, 76.34] },
  'jammu-and-kashmir': { name: 'Dal Lake', position: [34.11, 74.86] },
  'andaman-and-nicobar-islands': { name: 'Swaraj Dweep', position: [11.98, 92.96] },
  'uttar-pradesh': { name: 'Varanasi', position: [25.31, 83.01] },
} as const

export default function DestinationMap({ region }: { region: string }) {
  const container = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const place = places[region as keyof typeof places]
  useEffect(() => {
    if (!place || !container.current) return
    const [latitude, longitude] = place.position
    const instance = map(container.current, { scrollWheelZoom: false }).setView([latitude, longitude], 11)
    const tiles = tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    })
    tiles.on('tileerror', () => setFailed(true)).addTo(instance)
    circleMarker([latitude, longitude], { radius: 9, color: '#203623', fillColor: '#A8C77C', fillOpacity: 0.9 })
      .bindTooltip(place.name).addTo(instance)
    return () => { instance.remove() }
  }, [place])

  if (!place) return <p>Map coordinates are unavailable for this destination.</p>
  const [latitude, longitude] = place.position
  return <div className="destination-map">
    <div ref={container} className="leaflet-frame" aria-label={`Map of ${place.name}`} role="region" />
    {failed && <p role="status">Map tiles are temporarily unavailable.</p>}
    <p className="map-links"><a className="text-link" href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=11/${latitude}/${longitude}`}>Open in OpenStreetMap</a>
      <a className="text-link" href="https://www.openstreetmap.org/fixthemap">Report a map issue</a></p>
  </div>
}
