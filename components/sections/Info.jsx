import { AMENITIES, NEARBY, PAYMENT, PROJECT, TYPES, crore, priceOf } from '@/lib/content'

export default function Info() {
  return (
    <>
      <section id="homes" className="band" aria-labelledby="types-title">
        <div className="band__head">
          <h2 id="types-title" className="h2">
            Two kinds of home
          </h2>
          <p className="lede">Carpet areas as registered with MahaRERA. Every flat is on a corner, with windows on two sides.</p>
        </div>
        <div className="types">
          {Object.values(TYPES).map((t) => (
            <article key={t.id} className="type">
              <h3 className="type__name">{t.name}</h3>
              <p className="type__price">
                {crore(priceOf(1, t.id))} to {crore(priceOf(PROJECT.floors, t.id))}
              </p>
              <dl className="type__facts">
                <div>
                  <dt>Carpet</dt>
                  <dd>{t.carpet} sq ft</dd>
                </div>
                <div>
                  <dt>Bedrooms</dt>
                  <dd>{t.beds}</dd>
                </div>
                <div>
                  <dt>Bathrooms</dt>
                  <dd>{t.baths}</dd>
                </div>
                <div>
                  <dt>Balconies</dt>
                  <dd>{t.balcony}</dd>
                </div>
              </dl>
              <p>{t.text}</p>
            </article>
          ))}
        </div>
        <p className="small">
          Price = carpet area × ₹{PROJECT.rate.toLocaleString('en-IN')} per sq ft, plus ₹{PROJECT.floorRise} per sq ft for each floor above the 4th. Stamp duty, registration and GST are extra.
        </p>
      </section>

      <section id="plan" className="band band--split" aria-labelledby="pay-title">
        <div className="band__head">
          <h2 id="pay-title" className="h2">
            Pay as it is built
          </h2>
          <p className="lede">A construction-linked plan. Possession {PROJECT.possession}. MahaRERA {PROJECT.rera}.</p>
        </div>
        <ol className="pay">
          {PAYMENT.map((p) => (
            <li key={p.title}>
              <span className="pay__share" style={{ '--share': p.share }}>
                {p.share}%
              </span>
              <div>
                <h3 className="pay__title">{p.title}</h3>
                <p>{p.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="location" className="band band--split" aria-labelledby="loc-title">
        <div className="band__head">
          <h2 id="loc-title" className="h2">
            Near the lake
          </h2>
          <address className="addr">
            {PROJECT.street}
            <br />
            {PROJECT.city} {PROJECT.postcode}, {PROJECT.region}
          </address>
          <a className="link" href={`https://www.openstreetmap.org/?mlat=${PROJECT.geo.lat}&mlon=${PROJECT.geo.lng}#map=16/${PROJECT.geo.lat}/${PROJECT.geo.lng}`} target="_blank" rel="noopener">
            Open in a map
          </a>
        </div>
        <div>
          <table className="dist">
            <caption className="sr-only">Distances</caption>
            <tbody>
              {NEARBY.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="h3 amen__title">In the building</h3>
          <ul className="amen">
            {AMENITIES.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
