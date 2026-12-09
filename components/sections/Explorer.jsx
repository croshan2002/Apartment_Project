'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import useSteady from '@/lib/useSteady'
import { AnimatePresence, motion } from 'motion/react'
import { PROJECT, TYPES, UNITS, allHomes, crore } from '@/lib/content'
import SceneBoundary from './SceneBoundary'
import { lockScroll } from '@/lib/smooth'

const Scene = dynamic(() => import('../three/Scene'), { ssr: false })
const Interior = dynamic(() => import('../three/Interior'), { ssr: false, loading: () => <div className="viz viz--loading">Opening the flat…</div> })
const HOMES = allHomes()
const BY_FLOOR = HOMES.reduce((m, h) => ((m[h.floor] ||= []).push(h), m), {})
const STATUS = { available: 'Available', hold: 'On hold', sold: 'Sold' }
const ease = [0.23, 1, 0.32, 1]
const MIN = Math.floor(Math.min(...HOMES.map((h) => h.price)) / 1e5) / 100
const MAX = Math.ceil(Math.max(...HOMES.map((h) => h.price)) / 1e5) / 100

export default function Explorer({ theme, mounted }) {
  const [bhk, setBhk] = useState('all')
  const [onlyFree, setOnlyFree] = useState(false)
  const [budget, setBudget] = useState(MAX)
  const [hovered, setHovered] = useSteady(null)
  const [floor, setFloor] = useState(null)
  const [homeId, setHomeId] = useState(null)
  const [running, setRunning] = useState(true)
  const [webgl, setWebgl] = useState(true)
  // Visualize V2: the walk-through of one flat (or a sample of a type)
  const [tour, setTour] = useState(null)
  // the rooftop: a closer view of the pool and helipad, and a button to fly the helicopter
  const [roof, setRoof] = useState(false)
  const [heliGo, setHeliGo] = useState(0)
  const stage = useRef()
  const labels = useRef({})

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setRunning(e.isIntersecting), { rootMargin: '100px' })
    io.observe(stage.current)
    return () => io.disconnect()
  }, [])

  const match = (h) => (bhk === 'all' || h.type === bhk) && (!onlyFree || h.status === 'available') && h.price <= budget * 1e7 + 1
  const matches = useMemo(() => new Set(HOMES.filter(match).map((h) => h.id)), [bhk, onlyFree, budget]) // eslint-disable-line react-hooks/exhaustive-deps
  const freeCount = HOMES.filter((h) => matches.has(h.id) && h.status === 'available').length
  const home = HOMES.find((h) => h.id === homeId)
  const floorHomes = floor ? BY_FLOOR[floor] : []

  const pickFloor = (f) => {
    setRoof(false)
    setFloor(f)
    setHomeId(null)
    setHovered(null)
  }
  const openTour = (h) => webgl && setTour(h ? { type: h.type, home: h } : null)
  // choosing a flat (in the list, on the plan or by its label) opens it
  const pickHome = (id) => {
    setHomeId(id)
    const h = HOMES.find((x) => x.id === id)
    if (h) openTour(h)
  }
  const sampleOf = (type) => HOMES.find((h) => h.type === type && matches.has(h.id) && h.status === 'available') || HOMES.find((h) => h.type === type)
  const closeTour = useCallback(() => setTour(null), [])
  useEffect(() => (tour ? lockScroll() : undefined), [tour])

  const back = () => {
    setFloor(null)
    setHomeId(null)
  }

  return (
    <section id="top" className="explorer" aria-labelledby="hero-title">
      <div className="panel">
        <h1 id="hero-title" className="h1">
          2 and 3 BHK flats in Thane West, from ₹1.33 crore
        </h1>
        <p className="summary">{PROJECT.summary}</p>

        <AnimatePresence mode="popLayout" initial={false}>
          {!floor ? (
            <motion.div
              key="filters"
              className="filters"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.22, ease }}
            >
              <div className="seg" role="radiogroup" aria-label="Home type">
                {[
                  ['all', 'All'],
                  ['2bhk', '2 BHK'],
                  ['3bhk', '3 BHK'],
                ].map(([id, label]) => (
                  <label key={id} className="seg__opt">
                    <input type="radio" name="bhk" checked={bhk === id} onChange={() => setBhk(id)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <label className="range-in">
                <span>
                  Budget up to <output>₹{budget.toFixed(2)} crore</output>
                </span>
                <input type="range" min={MIN} max={MAX} step="0.01" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
              </label>
              <label className="toggle">
                <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
                <span>Only show available homes</span>
              </label>
              {bhk !== 'all' && webgl && (
                <button className="btn btn--sm viz-open" onClick={() => openTour(sampleOf(bhk))}>
                  Visualize V2: walk inside a {TYPES[bhk].name}
                </button>
              )}
              <p className="count" aria-live="polite">
                <b>{freeCount}</b> available {freeCount === 1 ? 'home matches' : 'homes match'}. Tap a floor to open its plan.
              </p>
              <ul className="legend" aria-label="Colours">
                <li className="is-available">Available</li>
                <li className="is-hold">On hold</li>
                <li className="is-sold">Sold</li>
              </ul>
              <label className="field floor-jump">
                <span>Or pick a floor</span>
                <select value="" onChange={(e) => e.target.value && pickFloor(Number(e.target.value))}>
                  <option value="">Floor…</option>
                  {Array.from({ length: PROJECT.floors }, (_, i) => PROJECT.floors - i).map((f) => (
                    <option key={f} value={f}>
                      Floor {f} ({BY_FLOOR[f].filter((h) => h.status === 'available').length} available)
                    </option>
                  ))}
                </select>
              </label>
            </motion.div>
          ) : (
            <motion.div
              key={`floor${floor}`}
              className="floorinfo"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.22, ease }}
            >
              <div className="floorinfo__head">
                <h2 className="h3">Floor {floor}</h2>
                <div className="floorinfo__nav">
                  <button className="icon-btn" aria-label="Floor below" disabled={floor <= 1} onClick={() => pickFloor(floor - 1)}>
                    ↓
                  </button>
                  <button className="icon-btn" aria-label="Floor above" disabled={floor >= PROJECT.floors} onClick={() => pickFloor(floor + 1)}>
                    ↑
                  </button>
                </div>
              </div>
              <ul className="homes">
                {floorHomes.map((h) => (
                  <li key={h.id}>
                    <button className={`home is-${h.status} ${matches.has(h.id) ? '' : 'is-off'}`} aria-pressed={homeId === h.id} onClick={() => pickHome(h.id)}>
                      <span className="home__code">{h.id}</span>
                      <span className="home__type">
                        {TYPES[h.type].name}, {TYPES[h.type].carpet} sq ft
                      </span>
                      <span className="home__status">{STATUS[h.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <AnimatePresence mode="popLayout" initial={false}>
                {home && (
                  <motion.div
                    key={home.id}
                    className="card"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.1 } }}
                    transition={{ duration: 0.2, ease }}
                  >
                    <p className="card__title">
                      Flat {home.id}, {TYPES[home.type].name}
                    </p>
                    <p className="card__price">{crore(home.price)}</p>
                    <p className="card__meta">
                      {TYPES[home.type].carpet} sq ft carpet, {home.facing}. {STATUS[home.status]}.
                    </p>
                    <p className="card__text">{TYPES[home.type].text}</p>
                    {webgl && (
                      <button className="btn btn--sm btn--line" onClick={() => openTour(home)}>
                        Visualize V2: walk inside {home.id}
                      </button>
                    )}
                    {home.status === 'available' ? (
                      <a className="btn btn--sm" href={`tel:${PROJECT.phone.replace(/\s/g, '')}`}>
                        Call to reserve {home.id}
                      </a>
                    ) : (
                      <p className="card__note">{home.status === 'hold' ? 'Reserved for 7 days. Ask to be next in line.' : 'Already sold.'}</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              <button className="link" onClick={back}>
                Back to the tower
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="tower" ref={stage}>
        <div className="tower__stage" ref={(el) => (labels.current.wrap = el)}>
          {mounted && webgl && (
            <SceneBoundary onFail={() => setWebgl(false)}>
              <Scene
                theme={theme}
                homesByFloor={BY_FLOOR}
                matches={matches}
                hovered={hovered}
                setHovered={setHovered}
                selectedFloor={floor}
                onFloor={pickFloor}
                selectedHome={homeId}
                onPick={pickHome}
                labelRefs={labels}
                running={running && !tour}
                roofView={roof}
                heliGo={heliGo}
              />
            </SceneBoundary>
          )}
          {!webgl && <div className="tower__fallback" aria-hidden="true" />}
          {mounted &&
            webgl &&
            UNITS.map((u) => {
              const h = floor ? BY_FLOOR[floor].find((x) => x.code === u.code) : null
              return (
                <button
                  key={u.code}
                  ref={(el) => (labels.current[u.code] = el)}
                  className={`tag ${h ? `is-${h.status}` : ''}`}
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={() => h && pickHome(h.id)}
                >
                  {h ? (
                    <>
                      <b>{h.id}</b> {TYPES[h.type].name}
                      <small>{h.status === 'sold' ? 'Sold' : crore(h.price)}</small>
                    </>
                  ) : null}
                </button>
              )
            })}
          {mounted && webgl && !floor && (
            <div className="roofbar">
              <button className="roofbar__btn" aria-pressed={roof} onClick={() => setRoof((v) => !v)}>
                {roof ? '← Back to the tower' : '🏊 Rooftop pool & helipad'}
              </button>
              {roof && (
                <button className="roofbar__btn" onClick={() => setHeliGo((n) => n + 1)}>
                  🚁 Fly the helicopter
                </button>
              )}
            </div>
          )}
          {hovered && !floor && !roof && (
            <p className="hover-tag" aria-hidden="true">
              Floor {hovered}: {BY_FLOOR[hovered].filter((h) => h.status === 'available').length} of 4 available
            </p>
          )}
        </div>
      </div>
      {tour &&
        createPortal(
          <SceneBoundary onFail={closeTour} fallback={null}>
            <Interior
              type={tour.type}
              theme={theme}
              floor={tour.home ? tour.home.floor : 8}
              title={tour.home ? `Flat ${tour.home.id}, ${TYPES[tour.type].name}` : `${TYPES[tour.type].name} sample flat`}
              subtitle={tour.home ? `Floor ${tour.home.floor}, ${tour.home.facing}. ${TYPES[tour.type].carpet} sq ft carpet, ${crore(tour.home.price)}. ${STATUS[tour.home.status]}.` : null}
              onClose={closeTour}
            />
          </SceneBoundary>,
          document.body
        )}
    </section>
  )
}
