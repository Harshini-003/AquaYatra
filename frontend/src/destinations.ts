export const destinations = [
  { slug: 'alappuzha', regionSlug: 'kerala', name: 'Alappuzha', region: 'Kerala', type: 'Houseboats', image: 'kerala', alt: 'Traditional houseboats moored in Alappuzha', description: 'Drift past coconut groves and villages on the backwaters of Kerala.', detail: 'Follow the palm-lined canals of Alappuzha into the wide waters of Vembanad Lake. A traditional kettuvallam is a spacious way to spend an afternoon on the water.' },
  { slug: 'dal-lake', regionSlug: 'jammu-and-kashmir', name: 'Dal Lake', region: 'Jammu and Kashmir', type: 'Shikara rides', image: 'kashmir', alt: 'A shikara on Dal Lake at sunset', description: 'Glide across Srinagar’s still waters in a traditional shikara.', detail: 'Start on Srinagar’s lakefront and paddle past houseboats and floating gardens. Late afternoon often brings soft light across the lake and its mountain backdrop.' },
  { slug: 'swaraj-dweep', regionSlug: 'andaman-and-nicobar-islands', name: 'Swaraj Dweep', region: 'Andaman and Nicobar Islands', type: 'Island cruises', image: 'andaman', alt: 'Turquoise water at Radhanagar Beach on Swaraj Dweep', description: 'Explore clear waters and forest-lined shores in the Bay of Bengal.', detail: 'Swaraj Dweep, also known as Havelock Island, is a base for exploring the archipelago. Radhanagar Beach offers a wide stretch of sand framed by tropical forest.' },
  { slug: 'varanasi', regionSlug: 'uttar-pradesh', name: 'Varanasi', region: 'Uttar Pradesh', type: 'River cruises', image: 'varanasi', alt: 'Boats on the Ganges in Varanasi', description: 'See the historic ghats from the Ganges as the city comes to life.', detail: 'The river offers a view of the stone steps and temples along Varanasi’s waterfront. Dawn and dusk give the ghats two distinctly different rhythms.' },
]

export const photos = [
  ['Ooty Lake', 'torilaure', 'Ooty_Lake.jpg', 'by/2.0'],
  ['Serene Kerala', 'Pratikbhope', 'Serene_Kerala.jpg', 'by-sa/4.0'],
  ['Alappuzha Houseboats', 'BgbwikiV4', 'Alappuzha_Houseboats.jpg', 'zero/1.0'],
  ['Dal Lake sunset tour', 'Fulvio Spada', "Dal_Lake's_sunset_tour_on_a_shikara_-_Srinagar_(9967176373).jpg", 'by-sa/2.0'],
  ['Radhanagar Beach', 'Amey Ghule', 'Radhanagar_Beach,_Havelock_Island,Andaman.jpg', 'by-sa/4.0'],
  ['Varanasi ganga', 'Prashant Kharote', 'Varanasi_ganga.jpg', 'by-sa/4.0'],
]

export function photo(name: string) {
  return `/photos/${name}.jpg`
}
