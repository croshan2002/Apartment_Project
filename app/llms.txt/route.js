import { SITE_URL, PROJECT, TYPES, AMENITIES, NEARBY, PAYMENT, FAQ, LAST_UPDATED, allHomes, crore, priceOf } from '@/lib/content'

export const dynamic = 'force-static'

export function GET() {
  const homes = allHomes()
  const avail = (t) => homes.filter((h) => h.type === t && h.status === 'available').length
  const body = `# ${PROJECT.name}

> ${PROJECT.summary}

Address: ${PROJECT.street}, ${PROJECT.city} ${PROJECT.postcode}, ${PROJECT.region}, India
Developer: ${PROJECT.developer}, ${PROJECT.phoneDisplay}
MahaRERA: ${PROJECT.rera}
Possession: ${PROJECT.possession}
Last updated: ${LAST_UPDATED}

## Homes

${Object.values(TYPES).map((t) => `- ${t.name}: ${t.carpet} sq ft carpet, ${t.beds} bedrooms, ${t.baths} bathrooms. ${crore(priceOf(1, t.id))} to ${crore(priceOf(PROJECT.floors, t.id))}. ${avail(t.id)} available. ${t.text}`).join('\n')}

Pricing: carpet area × ₹${PROJECT.rate} per sq ft, plus ₹${PROJECT.floorRise} per sq ft per floor above the 4th. Stamp duty, registration and GST extra.

## Payment plan

${PAYMENT.map((p, i) => `${i + 1}. ${p.title}, ${p.share}%: ${p.text}`).join('\n')}

## Amenities

${AMENITIES.map((a) => `- ${a}`).join('\n')}

## Distances

${NEARBY.map(([k, v]) => `- ${k}: ${v}`).join('\n')}

## Frequently asked questions

${FAQ.map((f) => `### ${f.q}\n${f.a}`).join('\n\n')}

## Links

- [Tower and floor plans](${SITE_URL}/)
- [Home types](${SITE_URL}/#homes)
- [Payment plan](${SITE_URL}/#plan)
- [Location](${SITE_URL}/#location)
`
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
