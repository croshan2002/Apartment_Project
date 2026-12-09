'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { PROJECT, UNITS, TYPES } from '@/lib/content'
import { prefersReducedMotion } from '@/lib/store'
import { boxGeo, crownGeometry, facadeGeometry, groundFloorGeometry, merge, useFacadeMaterials } from './Facade'
import { cityGlow, cityWindows, glow, groundFade, helipad, nameBoard, poolWater } from './textures'

const S = 0.25 // metres → world units on the floor plate
const FH = 0.46 // floor to floor
const BASE = 0.7 // podium height
export const floorY = (f) => BASE + (f - 1) * FH
const COLORS = {
  light: { available: '#2e9e6a', hold: '#e0a43a', sold: '#c9ccd1', off: '#e6e7ea', slab: '#f4f4f2', core: '#a7abb2', wall: '#1b1d22' },
  dark: { available: '#3fbf84', hold: '#f0b24a', sold: '#3b4049', off: '#25282e', slab: '#5a5f6a', core: '#4a4f58', wall: '#e8eaee' },
}
// the warm glow of each flat's windows varies a little, like real lamps
const WARM = ['#ffae52', '#ffbf6a', '#ffa448', '#ffd08a', '#ffb860']
const ease = (k, dt) => (prefersReducedMotion ? 1 : 1 - Math.exp(-dt * k))

/* room partitions inside a unit, as fractions of its box (drawn only in plan view) */
const PARTITIONS = {
  '3bhk': [
    ['v', 0.42, 0, 1],
    ['h', 0.5, 0.42, 1],
    ['v', 0.71, 0.5, 1],
    ['v', 0.71, 0, 0.5],
  ],
  '2bhk': [
    ['v', 0.45, 0, 1],
    ['h', 0.55, 0.45, 1],
  ],
}

function Unit({ home, theme, match, plan, selected, onPick }) {
  const box = useRef()
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7, transparent: true }), [])
  const wallMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true }), [])
  const target = useMemo(() => new THREE.Color(), [])
  const [x1, x2] = home.x
  const [z1, z2] = home.z
  const w = (x2 - x1) * S - 0.04
  const d = (z2 - z1) * S - 0.04
  const cx = ((x1 + x2) / 2) * S
  const cz = ((z1 + z2) / 2) * S
  const h = FH - 0.1
  const parts = PARTITIONS[home.type]

  useFrame((_, dt) => {
    const c = COLORS[theme]
    target.set(match ? c[home.status] : c.off)
    if (selected) target.offsetHSL(0, 0, theme === 'dark' ? 0.12 : -0.08)
    mat.color.lerp(target, ease(10, dt))
    mat.opacity = THREE.MathUtils.lerp(mat.opacity, match ? 1 : 0.55, ease(10, dt))
    // in plan view the box flattens to a floor colour and the walls stand up
    const sy = THREE.MathUtils.lerp(1, 0.1, plan.current)
    if (box.current) {
      box.current.scale.y = sy
      box.current.position.y = (h * sy) / 2
    }
    wallMat.color.set(c.wall)
    wallMat.opacity = plan.current
  })

  return (
    <group position={[cx, 0.03, cz]}>
      <mesh
        ref={box}
        material={mat}
        castShadow
        receiveShadow
        onClick={(e) => {
          if (plan.current < 0.5) return
          e.stopPropagation()
          onPick(home.id)
        }}
      >
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* outline walls and partitions for the plan */}
      {[
        [0, -d / 2, w, 0.012],
        [0, d / 2, w, 0.012],
        [-w / 2, 0, 0.012, d],
        [w / 2, 0, 0.012, d],
      ].map(([px, pz, sw, sd], i) => (
        <mesh key={i} material={wallMat} position={[px, 0.06, pz]}>
          <boxGeometry args={[sw, 0.02, sd]} />
        </mesh>
      ))}
      {parts.map(([o, at, a, b], i) =>
        o === 'v' ? (
          <mesh key={`p${i}`} material={wallMat} position={[-w / 2 + at * w, 0.06, -d / 2 + ((a + b) / 2) * d]}>
            <boxGeometry args={[0.008, 0.02, (b - a) * d]} />
          </mesh>
        ) : (
          <mesh key={`p${i}`} material={wallMat} position={[-w / 2 + ((a + b) / 2) * w, 0.06, -d / 2 + at * d]}>
            <boxGeometry args={[(b - a) * w, 0.02, 0.008]} />
          </mesh>
        )
      )}
    </group>
  )
}

function Floor({ f, homes, theme, matches, hovered, setHovered, selectedFloor, onFloor, selectedHome, onPick, plan, facade, fmats }) {
  const g = useRef()
  const skin = useRef()
  const glass = useMemo(
    () =>
      Object.fromEntries(
        ['A', 'B', 'C', 'D'].map((k, i) => [
          k,
          new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.12, metalness: 0.5, emissive: WARM[(f * 3 + i * 7) % WARM.length], emissiveIntensity: 0 }),
        ])
      ),
    [f]
  )
  const strip = useMemo(() => Object.fromEntries(['A', 'B', 'C', 'D'].map((k) => [k, new THREE.MeshBasicMaterial({ toneMapped: false })])), [])
  const tint = useMemo(() => new THREE.Color(), [])
  const byCode = useMemo(() => Object.fromEntries(homes.map((h) => [h.code, h])), [homes])
  const slabMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8, transparent: true }), [])
  const coreMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8, transparent: true }), [])
  const y0 = floorY(f)
  useFrame((_, dt) => {
    const o = g.current
    if (!o) return
    const c = COLORS[theme]
    slabMat.color.set(c.slab)
    coreMat.color.set(c.core)
    const isSel = selectedFloor === f
    const above = selectedFloor && f > selectedFloor
    // drawer: a hovered floor slides out; floors above the chosen one lift away and fade
    const x = !selectedFloor && hovered === f ? 1.1 : 0
    const y = y0 + (above ? 7 + (f - selectedFloor) * 0.25 : 0)
    o.position.x = THREE.MathUtils.lerp(o.position.x, x, ease(9, dt))
    o.position.y = THREE.MathUtils.lerp(o.position.y, y, ease(above ? 5 : 8, dt))
    const fade = above ? 0 : selectedFloor && !isSel ? 0.35 : 1
    slabMat.opacity = coreMat.opacity = THREE.MathUtils.lerp(slabMat.opacity, fade, ease(8, dt))
    // floors above the chosen one disappear once they have lifted clear
    o.visible = !(above && o.position.y > y0 + 2.5)
    // the outside of the chosen floor comes away so its plan shows
    if (skin.current) skin.current.visible = !(isSel && plan.current > 0.04)
    // each flat's windows glow when it matches the filters; its balcony strip shows its status
    Object.entries(glass).forEach(([code, m]) => {
      const h = byCode[code]
      if (!h) return
      const ok = matches.has(h.id)
      let want = ok ? (h.status === 'sold' ? 0.35 : 0.85) : 0.03
      if (selectedHome === h.id) want = 1.8
      m.emissiveIntensity = THREE.MathUtils.lerp(m.emissiveIntensity, want, ease(6, dt))
      tint.set(ok ? c[h.status] : '#3a3d44')
      strip[code].color.lerp(tint, ease(8, dt))
    })
  })
  return (
    <group
      ref={g}
      position={[0, y0, 0]}
      onPointerOver={(e) => {
        if (selectedFloor) return
        e.stopPropagation()
        setHovered(f)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered((h) => (h === f ? null : h))
        document.body.style.cursor = ''
      }}
      onClick={(e) => {
        if (selectedFloor) return
        e.stopPropagation()
        onFloor(f)
      }}
    >
      <mesh material={slabMat} position={[0, 0, 0]} receiveShadow castShadow>
        <boxGeometry args={[24 * S + 0.12, 0.06, 14 * S + 0.12]} />
      </mesh>
      <mesh material={coreMat} position={[0, (FH - 0.06) / 2, 4 * S]}>
        <boxGeometry args={[6 * S - 0.04, FH - 0.08, 6 * S - 0.04]} />
      </mesh>
      {homes.map((h) => (
        <Unit key={h.id} home={h} theme={theme} match={matches.has(h.id)} plan={plan} selected={selectedHome === h.id} onPick={onPick} />
      ))}
      {/* the building's outside: lit glass, balconies, stone pilasters with light lines */}
      <group ref={skin}>
        <mesh geometry={facade.stone} material={fmats.stone} castShadow receiveShadow />
        <mesh geometry={facade.white} material={fmats.white} castShadow receiveShadow />
        <mesh geometry={facade.dark} material={fmats.dark} />
        <mesh geometry={facade.rail} material={fmats.rail} />
        <mesh geometry={facade.led} material={fmats.led} />
        <mesh geometry={facade.plant} material={fmats.plant} />
        {Object.entries(facade.glass).map(([k, geo]) => (
          <mesh key={k} geometry={geo} material={glass[k]} />
        ))}
        {Object.entries(facade.strip).map(([k, geo]) => (
          <mesh key={`s${k}`} geometry={geo} material={strip[k]} />
        ))}
      </group>
    </group>
  )
}

/* camera: isometric ortho view of the tower ↔ straight-down plan of the chosen floor */
function Rig({ selectedFloor, plan, homes, labelRefs, roofView }) {
  const roofT = useRef(0)
  const { camera, size } = useThree()
  const qIso = useMemo(() => {
    const c = new THREE.PerspectiveCamera()
    c.position.set(10, 8.5, 12)
    c.lookAt(0, 0, 0)
    return c.quaternion.clone()
  }, [])
  const qRoof = useMemo(() => {
    const c = new THREE.PerspectiveCamera()
    c.position.set(9, 11, 12)
    c.lookAt(0, 0, 0)
    return c.quaternion.clone()
  }, [])
  const qMix = useMemo(() => new THREE.Quaternion(), [])
  const qTop = useMemo(() => {
    const c = new THREE.PerspectiveCamera()
    c.position.set(0, 10, 0)
    c.up.set(0, 0, -1)
    c.lookAt(0, 0, 0)
    return c.quaternion.clone()
  }, [])
  const target = useMemo(() => new THREE.Vector3(0, 4, 0), [])
  const goal = useMemo(() => new THREE.Vector3(), [])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const towerH = BASE + PROJECT.floors * FH

  useFrame((_, dt) => {
    const want = selectedFloor ? 1 : 0
    plan.current = THREE.MathUtils.lerp(plan.current, want, ease(3.2, dt))
    if (Math.abs(plan.current - want) < 0.002) plan.current = want
    const m = plan.current
    const narrow = size.width < 760
    goal.set(narrow ? 0 : -1.2 * (1 - m), selectedFloor ? floorY(selectedFloor) + 0.1 : towerH / 2, 0)
    if (!selectedFloor) goal.y = towerH / 2 - 0.3
    // rooftop view: close in on the pool and helipad
    roofT.current = THREE.MathUtils.lerp(roofT.current, roofView && !selectedFloor ? 1 : 0, ease(2.6, dt))
    const r = roofT.current
    goal.x *= 1 - r
    goal.y = THREE.MathUtils.lerp(goal.y, towerH + 0.7, r)
    target.lerp(goal, ease(5, dt))
    qMix.slerpQuaternions(qIso, qRoof, r)
    camera.quaternion.slerpQuaternions(qMix, qTop, m)
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion)
    camera.position.copy(target).addScaledVector(fwd, -40)
    const zIso = Math.min(size.width / 12, size.height / (towerH * 1.35))
    const zPlan = Math.min(size.width / (24 * S * 1.15), size.height / (14 * S * 1.5))
    const zRoof = Math.min(size.width / 9.5, size.height / 6.5)
    camera.zoom = THREE.MathUtils.lerp(THREE.MathUtils.lerp(zIso, zRoof, r), zPlan, m * m)
    camera.updateProjectionMatrix()

    // unit labels follow their units on screen in plan view (no React renders)
    const el = labelRefs.current
    if (!el.wrap) return
    const W = el.wrap.clientWidth
    const H = el.wrap.clientHeight
    homes.forEach((h) => {
      const b = el[h.code]
      if (!b) return
      v.set((((h.x[0] + h.x[1]) / 2) * S), selectedFloor ? floorY(selectedFloor) + 0.1 : 0, ((h.z[0] + h.z[1]) / 2) * S).project(camera)
      b.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px)`
      b.style.opacity = m > 0.7 ? String((m - 0.7) / 0.3) : '0'
      b.style.visibility = m > 0.7 ? 'visible' : 'hidden'
    })
  })
  return null
}

function rng(seed) {
  let x = seed
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0
    return x / 4294967296
  }
}

function Tree({ at, s = 1 }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={s}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.05, 0.6, 6]} />
        <meshStandardMaterial color="#4a3a2c" />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <icosahedronGeometry args={[0.34, 1]} />
        <meshStandardMaterial color="#3f6e3a" roughness={0.9} flatShading />
      </mesh>
    </group>
  )
}

function Palm({ at, s = 1, lean = 0 }) {
  const fronds = 8
  return (
    <group position={[at[0], 0, at[1]]} scale={s} rotation-y={lean * 3}>
      <mesh position={[0, 0.55, 0]} rotation-z={lean * 0.12} castShadow>
        <cylinderGeometry args={[0.03, 0.045, 1.1, 6]} />
        <meshStandardMaterial color="#7a6249" roughness={0.9} />
      </mesh>
      <group position={[-lean * 0.07, 1.1, 0]}>
        {Array.from({ length: fronds }, (_, i) => {
          const a = (i / fronds) * Math.PI * 2
          return (
            <group key={i} rotation-y={a}>
              <mesh position={[0.2, -0.05, 0]} rotation-z={-0.45} scale={[0.26, 0.018, 0.07]} castShadow>
                <sphereGeometry args={[1, 8, 4]} />
                <meshStandardMaterial color={i % 2 ? '#3f7a3c' : '#4d8a44'} roughness={0.85} />
              </mesh>
            </group>
          )
        })}
      </group>
    </group>
  )
}

/* soft pools of light on the ground under lamps */
function Glows({ spots, size = 0.9, opacity = 0.8 }) {
  const map = glow()
  return spots.map(([x, z], i) => (
    <mesh key={i} position={[x, 0.004, z]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={map} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  ))
}

function Lamp({ at }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.012, 0.016, 0.6, 6]} />
        <meshStandardMaterial color="#2a2a2c" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.61, 0]}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshBasicMaterial color="#ffe0aa" toneMapped={false} />
      </mesh>
    </group>
  )
}

/* the fountain in the forecourt: a basin, lit water and jets that rise and fall */
function Fountain({ at }) {
  const jets = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    jets.current.forEach((m, i) => {
      if (m) m.scale.y = 0.75 + Math.sin(t * 2.2 + i * 0.9) * 0.25
    })
  })
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.62, 0.66, 0.08, 40]} />
        <meshStandardMaterial color="#e2dbcf" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.082, 0]}>
        <cylinderGeometry args={[0.56, 0.56, 0.01, 40]} />
        <meshStandardMaterial color="#5fb4d8" emissive="#3e9fd0" emissiveIntensity={0.9} roughness={0.1} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.16, 0.2, 0.08, 24]} />
        <meshStandardMaterial color="#e2dbcf" roughness={0.6} />
      </mesh>
      {[0, ...Array.from({ length: 8 }, (_, i) => i + 1)].map((i) => {
        const a = (i / 8) * Math.PI * 2
        const r = i ? 0.38 : 0
        const h = i ? 0.16 : 0.42
        return (
          <group key={i} position={[Math.cos(a) * r, 0.085, Math.sin(a) * r]}>
            <mesh ref={(m) => (jets.current[i] = m)} position={[0, 0, 0]}>
              <cylinderGeometry args={[0.008, i ? 0.02 : 0.045, h, 8]} />
              <meshBasicMaterial color="#eaf7ff" transparent opacity={0.75} toneMapped={false} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/* cars driving past on the road, headlights in front, red lights behind */
function Cars() {
  const cars = useRef([])
  const list = useMemo(
    () => [
      { lane: 5.55, dir: 1, speed: 1.6, x: -6, c: '#2b2e35' },
      { lane: 5.55, dir: 1, speed: 1.3, x: 5, c: '#8a1f24' },
      { lane: 6.25, dir: -1, speed: 1.5, x: 2, c: '#d8d8da' },
      { lane: 6.25, dir: -1, speed: 1.8, x: -9, c: '#1f2a3d' },
    ],
    []
  )
  useFrame((_, dt) => {
    cars.current.forEach((g, i) => {
      if (!g) return
      const c = list[i]
      g.position.x += c.dir * c.speed * Math.min(dt, 0.1)
      if (g.position.x > 13) g.position.x = -13
      if (g.position.x < -13) g.position.x = 13
    })
  })
  return list.map((c, i) => (
    <group key={i} ref={(g) => (cars.current[i] = g)} position={[c.x, 0, c.lane]} rotation-y={c.dir > 0 ? 0 : Math.PI}>
      <mesh position={[0, 0.07, 0]} castShadow>
        <boxGeometry args={[0.46, 0.09, 0.2]} />
        <meshStandardMaterial color={c.c} roughness={0.3} metalness={0.5} />
      </mesh>
      <mesh position={[-0.03, 0.14, 0]}>
        <boxGeometry args={[0.24, 0.06, 0.18]} />
        <meshStandardMaterial color="#1b1f26" roughness={0.1} metalness={0.6} />
      </mesh>
      {[-0.06, 0.06].map((z) => (
        <group key={z}>
          <mesh position={[0.232, 0.07, z]}>
            <boxGeometry args={[0.01, 0.025, 0.04]} />
            <meshBasicMaterial color="#fff6dc" toneMapped={false} />
          </mesh>
          <mesh position={[-0.232, 0.07, z]}>
            <boxGeometry args={[0.01, 0.025, 0.04]} />
            <meshBasicMaterial color="#ff3a2e" toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.55, 0.004, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.6, 0.3]} />
        <meshBasicMaterial map={glow()} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  ))
}

/* the city behind the tower: blocks with lit windows, dark roofs and a few red aviation lights */
function City({ theme }) {
  const geo = useMemo(() => {
    const r = rng(11)
    const body = []
    const roofs = []
    const reds = []
    const back = Math.atan2(-12, -10)
    // in this straight-on (orthographic) view, blocks further back sit higher on screen, so
    // their height is capped to keep a band of evening sky above the skyline
    for (let i = 0; i < 64; i++) {
      const a = back + (r() - 0.5) * Math.PI * 1.3
      const rad = 7.5 + r() * 5
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad
      const w = 0.9 + r() * 1.4
      const d = 0.9 + r() * 1.4
      const cap = Math.max(0.5, 8.6 - 0.62 * rad)
      const h = Math.min(cap, 0.4 + r() * cap * 1.1)
      body.push(boxGeo(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2))
      roofs.push(boxGeo(x - w / 2 - 0.02, x + w / 2 + 0.02, h, h + 0.06, z - d / 2 - 0.02, z + d / 2 + 0.02))
      if (h > cap * 0.8 && h > 2) reds.push([x, h + 0.1, z])
    }
    return { body: merge(body, 1.3), roofs: merge(roofs), reds }
  }, [])
  const mats = useMemo(() => {
    const map = cityWindows()
    const em = cityGlow()
    return {
      body: new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: theme === 'dark' ? 0.75 : 0.85, roughness: 0.35, metalness: 0.3 }),
      roof: new THREE.MeshStandardMaterial({ color: '#1c2236', roughness: 0.8 }),
    }
  }, [theme])
  return (
    <group>
      <mesh geometry={geo.body} material={mats.body} />
      <mesh geometry={geo.roofs} material={mats.roof} />
      {geo.reds.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.05, 8, 6]} />
          <meshBasicMaterial color="#ff4a3a" toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/* the rooftop pool: lit water that shimmers, a timber deck, loungers and umbrellas */
function PoolDeck({ night }) {
  const water = useMemo(() => {
    const t = poolWater().clone()
    t.repeat.set(2.4, 1.6)
    t.needsUpdate = true
    return t
  }, [])
  const mat = useRef()
  useFrame(({ clock }, dt) => {
    water.offset.x += dt * 0.04
    water.offset.y += dt * 0.025
    if (mat.current) mat.current.emissiveIntensity = (night ? 0.9 : 0.45) + Math.sin(clock.elapsedTime * 1.3) * 0.06
  })
  const y = 0.03
  return (
    <group position={[0, y, 0]}>
      {/* timber deck and the pool's white stone edge */}
      <mesh position={[-1.5, 0.01, 0]} receiveShadow>
        <boxGeometry args={[2.9, 0.02, 3.0]} />
        <meshStandardMaterial color="#9a7454" roughness={0.8} />
      </mesh>
      <mesh position={[-1.55, 0.035, -0.45]} receiveShadow>
        <boxGeometry args={[2.5, 0.03, 1.5]} />
        <meshStandardMaterial color="#eeeae3" roughness={0.6} />
      </mesh>
      <mesh position={[-1.55, 0.052, -0.45]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.36, 1.36]} />
        <meshStandardMaterial ref={mat} map={water} emissiveMap={water} emissive="#4cc3e6" emissiveIntensity={0.5} roughness={0.05} metalness={0.1} />
      </mesh>
      {/* loungers facing the pool */}
      {[-2.5, -1.95, -1.4, -0.85].map((x, i) => (
        <group key={i} position={[x, 0.02, 0.85]}>
          <mesh position={[0, 0.04, 0]} castShadow>
            <boxGeometry args={[0.2, 0.03, 0.46]} />
            <meshStandardMaterial color="#f4f1ea" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.08, 0.2]} rotation-x={0.7} castShadow>
            <boxGeometry args={[0.2, 0.03, 0.16]} />
            <meshStandardMaterial color="#f4f1ea" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[0.18, 0.03, 0.42]} />
            <meshStandardMaterial color="#5a4636" />
          </mesh>
        </group>
      ))}
      {/* umbrellas */}
      {[-2.25, -1.1].map((x, i) => (
        <group key={i} position={[x, 0.02, 1.25]}>
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.4, 6]} />
            <meshStandardMaterial color="#d9d4ca" />
          </mesh>
          <mesh position={[0, 0.4, 0]} castShadow>
            <coneGeometry args={[0.32, 0.12, 8]} />
            <meshStandardMaterial color={i ? '#e8dcc6' : '#f1e8d8'} roughness={0.9} />
          </mesh>
        </group>
      ))}
      {/* planters along the deck */}
      {[-2.75, -0.25].map((x, i) => (
        <mesh key={i} position={[x, 0.1, 1.45]} castShadow>
          <icosahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial color="#4f8a46" flatShading roughness={0.9} />
        </mesh>
      ))}
      {night && <pointLight position={[-1.55, 0.3, -0.45]} color="#7fdcff" intensity={2.5} distance={3} />}
    </group>
  )
}

/* the helipad: a marked pad with edge lights, and a helicopter that takes off, circles the tower
   and lands again. It flies on its own every so often, and whenever someone presses the button. */
const PAD = [1.55, 0]
const T = { spin: 2, up: 2.6, fly: 11, down: 2.8, stop: 2.5, rest: 12 }
function flightPos(s, out) {
  // out and round the tower, back to the pad: radius and height rise and fall with sin(πs)
  const a = Math.atan2(PAD[1], PAD[0]) + s * Math.PI * 2
  const r = Math.hypot(PAD[0], PAD[1]) + 3.4 * Math.sin(Math.PI * s)
  out.set(Math.cos(a) * r, 1.4 + 0.9 * Math.sin(Math.PI * s), Math.sin(a) * r)
  return out
}

function Helipad({ night, heliGo }) {
  const map = helipad()
  const heli = useRef()
  const rotor = useRef()
  const tail = useRef()
  const lights = useRef([])
  const strobe = useRef()
  const st = useRef({ phase: 'rest', t: 8, rpm: 0, go: heliGo })
  const p = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    const s = st.current
    // a press of the button starts a flight straight away if it's parked
    if (s.go !== heliGo) {
      s.go = heliGo
      if (s.phase === 'rest') {
        s.phase = 'spin'
        s.t = 0
      }
    }
    s.t += dt
    const next = (ph) => {
      s.phase = ph
      s.t = 0
    }
    if (s.phase === 'rest' && s.t > T.rest) next('spin')
    else if (s.phase === 'spin' && s.t > T.spin) next('up')
    else if (s.phase === 'up' && s.t > T.up) next('fly')
    else if (s.phase === 'fly' && s.t > T.fly) next('down')
    else if (s.phase === 'down' && s.t > T.down) next('stop')
    else if (s.phase === 'stop' && s.t > T.stop) next('rest')
    const wantRpm = s.phase === 'rest' || s.phase === 'stop' ? 0 : 32
    s.rpm = THREE.MathUtils.lerp(s.rpm, wantRpm, 1 - Math.exp(-dt * (s.phase === 'stop' ? 1.2 : 1.6)))
    if (rotor.current) rotor.current.rotation.y += s.rpm * dt
    if (tail.current) tail.current.rotation.z += s.rpm * 1.6 * dt
    const h = heli.current
    if (!h) return
    const smooth = (x) => x * x * (3 - 2 * x)
    let heading = Math.PI / 2
    let pitch = 0
    let roll = 0
    if (s.phase === 'up' || s.phase === 'down') {
      const k = smooth(Math.min(1, s.t / (s.phase === 'up' ? T.up : T.down)))
      const y = s.phase === 'up' ? k * 1.4 : (1 - k) * 1.4
      h.position.set(PAD[0], y, PAD[1])
      flightPos(0.001, q)
      heading = Math.atan2(-(q.z - PAD[1]), q.x - PAD[0])
      pitch = s.phase === 'up' ? -0.08 * k : -0.08 * (1 - k)
    } else if (s.phase === 'fly') {
      const k = smooth(Math.min(1, s.t / T.fly))
      flightPos(k, p)
      flightPos(Math.min(1, k + 0.01), q)
      h.position.copy(p)
      heading = Math.atan2(-(q.z - p.z), q.x - p.x)
      pitch = -0.18 * Math.sin(Math.PI * k)
      roll = 0.3 * Math.sin(Math.PI * k)
    } else {
      h.position.set(PAD[0], 0, PAD[1])
    }
    h.rotation.set(0, heading, 0)
    h.rotateZ(pitch)
    h.rotateX(roll)
    // the pad's edge lights blink in turn; the helicopter's strobe flashes
    const t = clock.elapsedTime
    lights.current.forEach((m, i) => {
      if (m) m.color.set((Math.floor(t * 3) + i) % 6 === 0 ? '#ffffff' : '#46e07a')
    })
    if (strobe.current) strobe.current.visible = Math.floor(t * 2.5) % 3 === 0
  })
  const white = '#f3f2ee'
  const accent = '#b8322f'
  return (
    <group position={[0, 0.03, 0]}>
      <mesh position={[PAD[0], 0.02, PAD[1]]} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[1.05, 48]} />
        <meshStandardMaterial map={map} roughness={0.8} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2
        return (
          <mesh key={i} position={[PAD[0] + Math.cos(a) * 1.08, 0.04, PAD[1] + Math.sin(a) * 1.08]}>
            <sphereGeometry args={[0.025, 8, 6]} />
            <meshBasicMaterial ref={(m) => (lights.current[i] = m)} color="#46e07a" toneMapped={false} />
          </mesh>
        )
      })}
      {night && <pointLight position={[PAD[0], 0.4, PAD[1]]} color="#a8ffc8" intensity={1.2} distance={2.5} />}
      {/* the helicopter: nose along local +x */}
      <group ref={heli} position={[PAD[0], 0, PAD[1]]}>
        <group position={[0, 0.03, 0]}>
          {/* skids */}
          {[-0.14, 0.14].map((z) => (
            <group key={z}>
              <mesh position={[0, 0.02, z]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.012, 0.012, 0.62, 6]} />
                <meshStandardMaterial color="#2b2d31" metalness={0.6} roughness={0.4} />
              </mesh>
              {[-0.13, 0.13].map((x) => (
                <mesh key={x} position={[x, 0.07, z * 0.8]} rotation-x={z > 0 ? 0.35 : -0.35}>
                  <cylinderGeometry args={[0.008, 0.008, 0.11, 5]} />
                  <meshStandardMaterial color="#2b2d31" />
                </mesh>
              ))}
            </group>
          ))}
          {/* body, cabin glass, tail */}
          <mesh position={[0, 0.2, 0]} scale={[0.36, 0.17, 0.17]} castShadow>
            <sphereGeometry args={[1, 20, 14]} />
            <meshStandardMaterial color={white} roughness={0.35} metalness={0.2} />
          </mesh>
          <mesh position={[0.17, 0.24, 0]} scale={[0.2, 0.12, 0.15]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshStandardMaterial color="#1d2a38" roughness={0.05} metalness={0.6} emissive={night ? '#203040' : '#000'} />
          </mesh>
          <mesh position={[0, 0.16, 0]} scale={[0.365, 0.03, 0.172]}>
            <sphereGeometry args={[1, 20, 8]} />
            <meshStandardMaterial color={accent} roughness={0.4} />
          </mesh>
          <mesh position={[-0.55, 0.25, 0]} rotation-z={Math.PI / 2 - 0.08}>
            <cylinderGeometry args={[0.025, 0.05, 0.5, 10]} />
            <meshStandardMaterial color={white} roughness={0.35} />
          </mesh>
          <mesh position={[-0.8, 0.33, 0]}>
            <boxGeometry args={[0.1, 0.16, 0.015]} />
            <meshStandardMaterial color={accent} roughness={0.4} />
          </mesh>
          <group ref={tail} position={[-0.8, 0.32, 0.03]}>
            {[0, Math.PI / 2].map((a) => (
              <mesh key={a} rotation-z={a}>
                <boxGeometry args={[0.16, 0.015, 0.005]} />
                <meshStandardMaterial color="#3a3c40" />
              </mesh>
            ))}
          </group>
          {/* mast and main rotor */}
          <mesh position={[0, 0.38, 0]}>
            <cylinderGeometry args={[0.018, 0.025, 0.06, 8]} />
            <meshStandardMaterial color="#3a3c40" metalness={0.6} />
          </mesh>
          <group ref={rotor} position={[0, 0.41, 0]}>
            {[0, 1, 2, 3].map((i) => (
              <mesh key={i} rotation-y={(i * Math.PI) / 2} position={[0, 0, 0]}>
                <boxGeometry args={[1.3, 0.008, 0.045]} />
                <meshStandardMaterial color="#2f3236" roughness={0.5} />
              </mesh>
            ))}
          </group>
          {/* navigation lights and a strobe */}
          <mesh position={[0, 0.22, 0.17]}>
            <sphereGeometry args={[0.015, 6, 4]} />
            <meshBasicMaterial color="#38ff6a" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.22, -0.17]}>
            <sphereGeometry args={[0.015, 6, 4]} />
            <meshBasicMaterial color="#ff3a3a" toneMapped={false} />
          </mesh>
          <mesh ref={strobe} position={[-0.85, 0.42, 0]}>
            <sphereGeometry args={[0.02, 6, 4]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function Podium({ theme, open, fmats, heliGo }) {
  const c = COLORS[theme]
  const towerH = BASE + PROJECT.floors * FH
  const roof = useRef()
  const ground = useMemo(() => groundFloorGeometry(BASE), [])
  const crown = useMemo(() => crownGeometry(), [])
  const board = nameBoard(PROJECT.name)
  const fade = groundFade()
  const night = theme === 'dark'
  useFrame((_, dt) => {
    if (!roof.current) return
    const y = towerH + 0.02 + (open ? 9 : 0)
    roof.current.position.y = THREE.MathUtils.lerp(roof.current.position.y, y, ease(5, dt))
    roof.current.visible = roof.current.position.y < towerH + 3
  })
  const lamps = [-10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10].map((x) => [x, 4.95])
  const wallLights = [-8, -6, -4, -2, 3.2, 5.2, 7.2].map((x) => [x, 4.62])
  return (
    <group>
      {/* the lobby: warm glass between the pilasters, an entrance canopy */}
      <mesh geometry={ground.stone} material={fmats.stone} castShadow receiveShadow />
      <mesh geometry={ground.white} material={fmats.white} castShadow receiveShadow />
      <mesh geometry={ground.dark} material={fmats.dark} />
      <mesh geometry={ground.led} material={fmats.led} />
      <mesh geometry={ground.lobby} material={fmats.lobby} />
      {/* forecourt paving, driveway and fountain */}
      <mesh rotation-x={-Math.PI / 2} position={[0.4, -0.006, 2.6]} receiveShadow>
        <planeGeometry args={[11, 4.2]} />
        <meshStandardMaterial color={night ? '#5a5048' : '#b9aa98'} roughness={0.35} metalness={0.1} />
      </mesh>
      <Fountain at={[0.6, 3.3]} />
      <Glows spots={[[0.6, 3.3]]} size={2.2} opacity={0.5} />
      {/* boundary wall with lit pillars, the gate and the name board */}
      {[
        [-11, -0.4],
        [1.6, 11],
      ].map(([a, b], i) => (
        <mesh key={i} position={[(a + b) / 2, 0.14, 4.62]} castShadow receiveShadow>
          <boxGeometry args={[b - a, 0.28, 0.1]} />
          <meshStandardMaterial color={night ? '#b9b0a4' : '#d9cfc0'} roughness={0.7} />
        </mesh>
      ))}
      {[-0.4, 1.6].map((x) => (
        <mesh key={x} position={[x, 0.22, 4.62]} castShadow>
          <boxGeometry args={[0.16, 0.44, 0.16]} />
          <meshStandardMaterial color="#3a3532" roughness={0.5} />
        </mesh>
      ))}
      {wallLights.map(([x, z], i) => (
        <mesh key={`w${i}`} position={[x, 0.2, z + 0.055]}>
          <boxGeometry args={[0.06, 0.12, 0.01]} />
          <meshBasicMaterial color="#ffd8a0" toneMapped={false} />
        </mesh>
      ))}
      <Glows spots={wallLights.map(([x, z]) => [x, z + 0.35])} size={0.8} opacity={0.6} />
      <group position={[3.4, 0, 4.4]}>
        <mesh position={[0, 0.5, 0]} castShadow>
          <boxGeometry args={[1.5, 0.95, 0.12]} />
          <meshStandardMaterial color="#2a2829" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.5, 0.061]}>
          <planeGeometry args={[1.36, 0.68]} />
          <meshStandardMaterial map={board} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.98, 0.06]}>
          <boxGeometry args={[1.5, 0.012, 0.02]} />
          <meshBasicMaterial color="#ffd8a0" toneMapped={false} />
        </mesh>
      </group>
      {/* road, street lamps and passing cars */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.004, 5.9]} receiveShadow>
        <planeGeometry args={[30, 1.6]} />
        <meshStandardMaterial color="#1d1f24" roughness={0.25} metalness={0.2} />
      </mesh>
      {Array.from({ length: 24 }, (_, i) => (
        <mesh key={`d${i}`} rotation-x={-Math.PI / 2} position={[-14 + i * 1.2, 0.002, 5.9]}>
          <planeGeometry args={[0.5, 0.03]} />
          <meshBasicMaterial color="#d8d4c8" />
        </mesh>
      ))}
      {lamps.map((p, i) => (
        <Lamp key={i} at={p} />
      ))}
      <Glows spots={lamps} size={1.3} opacity={0.7} />
      <Cars />
      {/* palms and trees round the garden */}
      {[
        [-4.2, 3.4, 1.1, 0.2],
        [-2.6, 4.1, 0.9, -0.3],
        [2.4, 4.0, 1.0, 0.4],
        [4.9, 3.6, 1.2, -0.2],
        [5.3, 1.1, 1.0, 0.3],
        [5.2, -1.4, 0.9, -0.4],
        [-4.6, 1.3, 1.0, 0.1],
      ].map(([x, z, s, l], i) => (
        <Palm key={i} at={[x, z]} s={s} lean={l} />
      ))}
      <Tree at={[6.6, 2.8]} s={1.1} />
      <Tree at={[7.2, -0.2]} s={0.9} />
      <Tree at={[-6.2, 3.6]} s={1} />
      <Tree at={[-5.4, -2.6]} s={0.9} />
      {/* rooftop: pool deck under the crown */}
      <group ref={roof} position={[0, towerH + 0.02, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[24 * S + 0.12, 0.06, 14 * S + 0.12]} />
          <meshStandardMaterial color={c.slab} roughness={0.8} />
        </mesh>
        <mesh geometry={crown.stone} material={fmats.stone} position={[0, 0.03, 0]} castShadow />
        <mesh geometry={crown.white} material={fmats.white} position={[0, 0.03, 0]} castShadow />
        <mesh geometry={crown.led} material={fmats.led} position={[0, 0.03, 0]} />
        <PoolDeck night={night} />
        <Helipad night={night} heliGo={heliGo} />
      </group>
      {/* ground: dusk-lit lawns round the plot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[15, 64]} />
        <meshStandardMaterial color={night ? '#1a2328' : '#2e3b33'} roughness={1} alphaMap={fade} transparent depthWrite={false} />
      </mesh>
      <City theme={theme} />
    </group>
  )
}

export default function Scene({ theme, homesByFloor, matches, hovered, setHovered, selectedFloor, onFloor, selectedHome, onPick, labelRefs, running, roofView, heliGo }) {
  const plan = useRef(0)
  const facade = useMemo(() => facadeGeometry(), [])
  const fmats = useFacadeMaterials(theme)
  const selHomes = selectedFloor ? homesByFloor[selectedFloor] : UNITS
  return (
    <Canvas
      className="tower__canvas"
      orthographic
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [10, 12, 12], zoom: 60, near: -100, far: 200 }}
      gl={{ alpha: true, antialias: true }}
      frameloop={running ? 'always' : 'never'}
      onPointerMissed={() => setHovered(null)}
    >
      <ambientLight intensity={theme === 'dark' ? 0.4 : 0.45} color={theme === 'dark' ? '#aab4e8' : '#d4d6ea'} />
      <hemisphereLight args={['#8f9ee0', '#3a2d28', theme === 'dark' ? 0.35 : 0.35]} />
      {/* at night: haze over the far city, and warm floodlights washing the tower from the street */}
      {theme === 'dark' && <fog attach="fog" args={['#141c44', 46, 66]} />}
      {theme === 'dark' && <pointLight position={[3, 0.6, 7]} color="#ffbf80" intensity={18} distance={16} decay={1.4} />}
      {theme === 'dark' && <pointLight position={[8, 0.6, 1]} color="#ffbf80" intensity={12} distance={14} decay={1.4} />}
      <directionalLight position={[9, 10, 10]} color={theme === 'dark' ? '#c4d0ff' : '#ffd9b8'} intensity={theme === 'dark' ? 0.75 : 1.3} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={14} shadow-camera-bottom={-12} shadow-camera-far={60} />
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={0.8} position={[0, 8, 4]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} color="#9fb0ff" />
        <Lightformer form="rect" intensity={1.2} position={[6, 1, 8]} scale={[10, 2, 1]} color="#ffb48a" />
      </Environment>
      <Podium theme={theme} open={!!selectedFloor} fmats={fmats} heliGo={heliGo} />
      {Array.from({ length: PROJECT.floors }, (_, i) => i + 1).map((f) => (
        <Floor
          key={f}
          f={f}
          homes={homesByFloor[f]}
          theme={theme}
          matches={matches}
          hovered={hovered}
          setHovered={setHovered}
          selectedFloor={selectedFloor}
          onFloor={onFloor}
          selectedHome={selectedHome}
          onPick={onPick}
          plan={plan}
          facade={facade}
          fmats={fmats}
        />
      ))}
      <Rig selectedFloor={selectedFloor} plan={plan} homes={selHomes} labelRefs={labelRefs} roofView={roofView} />
    </Canvas>
  )
}

export { TYPES }
