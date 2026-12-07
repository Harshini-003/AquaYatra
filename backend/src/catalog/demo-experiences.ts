const waters = [
  ['kerala', 'alappuzha', 'Alappuzha Houseboat', 4500],
  ['jammu-and-kashmir', 'dal-lake', 'Srinagar Shikara', 1200],
  ['goa', 'mandovi-river', 'Panaji River Cruise', 3400],
  ['rajasthan', 'lake-pichola', 'Udaipur Lake Boat', 2000],
  ['uttarakhand', 'naini-lake', 'Nainital Lake Boat', 1500],
  ['tamil-nadu', 'ooty-lake', 'Nilgiri Lake Boat', 1100],
  ['telangana', 'hussain-sagar', 'Hyderabad Lake Boat', 1800],
] as const

const formats = [
  ['Short Outing', 2, 1, 0, 'Life jackets'],
  ['Small Group', 4, 1, 500, 'Life jackets, seating'],
  ['Family Outing', 5, 2, 1100, 'Life jackets, shaded seating'],
  ['Photography Outing', 3, 2, 1300, 'Life jackets, equipment space'],
  ['Private Charter', 6, 3, 2300, 'Life jackets, private seating'],
  ['Scenic Loop', 4, 2, 900, 'Life jackets, seating'],
  ['Extended Outing', 5, 3, 1800, 'Life jackets, shaded seating'],
] as const

export const demoExperiences = waters.flatMap(([regionSlug, destinationSlug, title, basePrice]) =>
  formats.map(([format, capacity, hours, extraPrice, amenities]) => ({
    regionSlug, destinationSlug, capacity, hours, amenities, demo: true,
    slug: `demo-${destinationSlug}-${format.toLowerCase().replaceAll(' ', '-')}`,
    name: `${title} · ${format}`,
    price: `${basePrice + extraPrice}.00`,
    description: `Synthetic ${hours}-hour demonstration for up to ${capacity} guests. Demo reservations can be cancelled before departure. No real operator or departure is represented.`,
  })),
)
