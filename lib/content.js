// Every fact on the page, in the JSON-LD and in llms.txt comes from this file.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.example.com').replace(/\/$/, '')
export const LAST_UPDATED = '2026-12-02'

export const PROJECT = {
  name: 'Parkline Residences',
  developer: 'Kalpa Developers',
  developerLegal: 'Kalpa Developers Pvt. Ltd.',
  summary:
    'Parkline Residences is an 18-storey residential tower in Thane West, Mumbai, with 72 homes: 2 BHK flats of 760 sq ft carpet and 3 BHK flats of 1,080 sq ft carpet, four to a floor. Prices start at ₹1.33 crore. Possession is due in December 2028.',
  street: 'Pokhran Road No. 2, near Upvan Lake, Thane West',
  city: 'Thane',
  region: 'Maharashtra',
  postcode: '400610',
  country: 'IN',
  geo: { lat: 19.2232, lng: 72.9706 },
  phone: '+91 22 4500 1800',
  phoneDisplay: '022 4500 1800',
  email: 'sales@parkline.example',
  rera: 'P51700099999 (demo)',
  floors: 18,
  possession: 'December 2028',
  rate: 17500, // ₹ per sq ft carpet, floors 1–4
  floorRise: 60, // ₹ per sq ft per floor above the 4th
}

// Four homes per floor. Plan coordinates are metres on a 24 × 14 m floor plate (x east, z south).
export const TYPES = {
  '3bhk': { id: '3bhk', name: '3 BHK', carpet: 1080, beds: 3, baths: 3, balcony: 2, text: 'Living and dining across the front, three bedrooms with attached baths, a utility balcony off the kitchen.' },
  '2bhk': { id: '2bhk', name: '2 BHK', carpet: 760, beds: 2, baths: 2, balcony: 1, text: 'An L-shaped living and dining room, two bedrooms with attached baths and a deck off the living room.' },
}
export const UNITS = [
  { code: 'A', type: '3bhk', facing: 'North, park view', x: [-12, 0], z: [-7, -1] },
  { code: 'B', type: '3bhk', facing: 'North, park and lake view', x: [0, 12], z: [-7, -1] },
  { code: 'C', type: '2bhk', facing: 'South', x: [-12, -3], z: [1, 7] },
  { code: 'D', type: '2bhk', facing: 'South, lake view', x: [3, 12], z: [1, 7] },
]

// Demo availability: a fixed pattern so it reads the same on every visit.
export function statusOf(floor, code) {
  let h = 7
  for (const ch of `${floor}${code}parkline`) h = (h * 33 + ch.charCodeAt(0)) >>> 0
  const r = h % 10
  if (floor <= 3 && r < 7) return 'sold'
  return r < 4 ? 'sold' : r < 5 ? 'hold' : 'available'
}
export function priceOf(floor, type) {
  const t = TYPES[type]
  const rise = Math.max(0, floor - 4) * PROJECT.floorRise
  return t.carpet * (PROJECT.rate + rise)
}
export function allHomes() {
  const out = []
  for (let f = 1; f <= PROJECT.floors; f++)
    UNITS.forEach((u) => out.push({ id: `${f}${u.code}`, floor: f, ...u, status: statusOf(f, u.code), price: priceOf(f, u.type) }))
  return out
}
export const crore = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : `₹${(n / 1e5).toFixed(1)} lakh`)

export const AMENITIES = [
  'Rooftop pool and deck on the 19th level',
  'Gym and yoga studio',
  'Children’s play area and a 600 m jogging track',
  'Two-level covered parking, one space per home (two for 3 BHK)',
  'EV charging points in every parking level',
  'Rainwater harvesting and a sewage treatment plant',
]

export const NEARBY = [
  ['Upvan Lake', '400 m'],
  ['Thane railway station', '5.5 km'],
  ['Eastern Express Highway', '3 km'],
  ['Viviana Mall', '4 km'],
  ['Hiranandani Hospital, Thane', '3.5 km'],
]

export const PAYMENT = [
  { title: 'Booking', share: 10, text: 'Paid when you sign the booking form and the allotment letter is issued.' },
  { title: 'Agreement for sale', share: 20, text: 'Within 30 days, when the agreement is registered.' },
  { title: 'Slabs', share: 45, text: 'In instalments as the floor slabs are cast, about every six weeks.' },
  { title: 'Finishing', share: 20, text: 'When plaster, flooring and plumbing are complete.' },
  { title: 'Possession', share: 5, text: 'With the occupancy certificate, when you take the keys.' },
]

export const FAQ = [
  {
    q: 'What is the price of a flat at Parkline Residences?',
    a: '2 BHK flats (760 sq ft carpet) start at ₹1.33 crore and 3 BHK flats (1,080 sq ft carpet) at ₹1.89 crore, on floors 1 to 4. Higher floors add ₹60 per sq ft per floor. Stamp duty, registration and GST are extra.',
  },
  {
    q: 'When is possession at Parkline Residences?',
    a: 'Possession is scheduled for December 2028, as registered with MahaRERA. The payment plan is linked to construction, so you pay as the building rises.',
  },
  {
    q: 'Is Parkline Residences RERA registered?',
    a: 'Yes. The MahaRERA number is shown on this page. Check it on the MahaRERA website before you pay anything.',
  },
  {
    q: 'How many flats are there on each floor?',
    a: 'Four: two 3 BHK flats facing north towards the park and two 2 BHK flats facing south. Every flat is a corner flat with windows on two sides.',
  },
  {
    q: 'How far is it from Thane station?',
    a: 'About 5.5 km, around 20 minutes by road outside peak hours. Upvan Lake is a five-minute walk.',
  },
  {
    q: 'Can I get a home loan?',
    a: 'Yes. The project is approved by major banks, which lend against construction-linked plans. Most buyers fund 75 to 80% of the agreement value with a loan.',
  },
  {
    q: 'Can I see a sample flat?',
    a: 'Yes. A furnished 3 BHK sample flat is open at the site office every day from 10 am to 7 pm.',
  },
]
