import Experience from '@/components/Experience'
import { SITE_URL, PROJECT, TYPES, AMENITIES, PAYMENT, FAQ, LAST_UPDATED, allHomes, priceOf } from '@/lib/content'

function jsonLd() {
  const dev = { '@id': `${SITE_URL}/#developer` }
  const homes = allHomes()
  const address = { '@type': 'PostalAddress', streetAddress: PROJECT.street, addressLocality: PROJECT.city, addressRegion: PROJECT.region, postalCode: PROJECT.postcode, addressCountry: PROJECT.country }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateAgent',
        '@id': `${SITE_URL}/#developer`,
        name: PROJECT.developer,
        legalName: PROJECT.developerLegal,
        url: SITE_URL,
        telephone: PROJECT.phone,
        email: PROJECT.email,
        address,
      },
      {
        '@type': 'ApartmentComplex',
        '@id': `${SITE_URL}/#project`,
        name: PROJECT.name,
        description: PROJECT.summary,
        url: SITE_URL,
        address,
        geo: { '@type': 'GeoCoordinates', latitude: PROJECT.geo.lat, longitude: PROJECT.geo.lng },
        numberOfAccommodationUnits: homes.length,
        numberOfAvailableAccommodationUnits: homes.filter((h) => h.status === 'available').length,
        amenityFeature: AMENITIES.map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })),
        containsPlace: Object.values(TYPES).map((t) => ({
          '@type': 'Apartment',
          name: `${t.name} at ${PROJECT.name}`,
          numberOfBedrooms: t.beds,
          numberOfBathroomsTotal: t.baths,
          floorSize: { '@type': 'QuantitativeValue', value: t.carpet, unitCode: 'FTK', description: 'Carpet area' },
        })),
      },
      {
        '@type': 'RealEstateListing',
        '@id': `${SITE_URL}/#listing`,
        name: `${PROJECT.name}: 2 and 3 BHK flats in Thane West`,
        url: SITE_URL,
        datePosted: LAST_UPDATED,
        image: [`${SITE_URL}/opengraph-image`],
        about: { '@id': `${SITE_URL}/#project` },
        offers: Object.values(TYPES).map((t) => ({
          '@type': 'AggregateOffer',
          name: t.name,
          priceCurrency: 'INR',
          lowPrice: priceOf(1, t.id),
          highPrice: priceOf(PROJECT.floors, t.id),
          offerCount: homes.filter((h) => h.type === t.id && h.status === 'available').length,
          seller: dev,
        })),
      },
      {
        '@type': 'HowTo',
        '@id': `${SITE_URL}/#payment`,
        name: `How the payment plan works at ${PROJECT.name}`,
        step: PAYMENT.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, name: `${p.title} (${p.share}%)`, text: p.text })),
      },
      { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: SITE_URL, name: PROJECT.name, publisher: dev, inLanguage: 'en-IN' },
      { '@type': 'WebPage', '@id': `${SITE_URL}/#webpage`, url: SITE_URL, name: `${PROJECT.name}, Thane West`, isPartOf: { '@id': `${SITE_URL}/#website` }, about: { '@id': `${SITE_URL}/#project` }, dateModified: LAST_UPDATED, inLanguage: 'en-IN' },
      { '@type': 'FAQPage', '@id': `${SITE_URL}/#faq`, mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    ],
  }
}

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()).replace(/</g, '\\u003c') }} />
      <Experience />
    </>
  )
}
