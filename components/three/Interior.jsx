'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { BALCONY_DOOR_H, DOOR_H, WALL_H, WALL_T, colliders, layoutFor, paintRoomAt, roomAt, route } from '@/lib/interiors'
import LiveCity from './LiveCity'
import { fabric, grain, marble, painting, panorama, plaster, tiled, tiles, view, woodFloor } from './textures'
import { prefersReducedMotion } from '@/lib/store'

/*
  Visualize V2: a first-person walk through one flat.
  Drag to look, WASD / arrow keys or tap the floor to walk, pick a room to go there.
  Doors, wardrobes, kitchen cabinets, the shoe cupboard, the fridge, windows and curtains open with a click;
  the TV turns on.
*/

const EYE = 1.6
const RADIUS = 0.3
const ease = (k, dt) => (prefersReducedMotion ? 1 : 1 - Math.exp(-dt * k))
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

const Ctx = createContext(null)
const useInterior = () => useContext(Ctx)

/* ---------- finishes the visitor can change ---------- */

export const WALL_SWATCHES = [
  ['#ece6dc', 'Ivory'],
  ['#f7f6f2', 'White'],
  ['#e6d6bf', 'Beige'],
  ['#d3e1e8', 'Sky'],
  ['#d9e5d2', 'Mint'],
  ['#f0d8cf', 'Blush'],
  ['#efe0a6', 'Butter'],
  ['#cdbfe0', 'Lavender'],
  ['#9fb4c7', 'Blue grey'],
  ['#a9b89c', 'Olive'],
  ['#d28f73', 'Terracotta'],
  ['#5e6876', 'Charcoal'],
]
export const SOFA_SWATCHES = [
  ['#5b6b7a', 'Slate'],
  ['#2f3f57', 'Navy'],
  ['#8a3b3b', 'Maroon'],
  ['#c89a52', 'Mustard'],
  ['#2f5d50', 'Bottle green'],
  ['#d9cfbe', 'Cream'],
  ['#6b4f7a', 'Plum'],
  ['#2a2c30', 'Black'],
]
export const BED_SWATCHES = [
  ['#7d9cc0', 'Denim'],
  ['#c08a6a', 'Rust'],
  ['#8fb08a', 'Sage'],
  ['#ebe6dc', 'White'],
  ['#d7a7a7', 'Rose'],
  ['#3e4a61', 'Midnight'],
  ['#e3c36d', 'Marigold'],
  ['#9b7bb0', 'Lilac'],
]
export const CABINET_SWATCHES = [
  ['#f3efe7', 'White'],
  ['#ddd4c5', 'Linen'],
  ['#9aa89a', 'Sage'],
  ['#5d6873', 'Slate'],
  ['#2e3a4b', 'Navy'],
  ['#c99c6c', 'Oak', true],
  ['#7a5235', 'Walnut', true],
]
export const FLOOR_OPTIONS = [
  ['classic', 'Tiles + wood'],
  ['oak', 'Oak wood'],
  ['walnut', 'Walnut wood'],
  ['marble', 'White marble'],
  ['grey', 'Grey tiles'],
]
export const DEFAULT_FINISH = { wallAll: '#ece6dc', walls: {}, sofa: '#5b6b7a', bed: {}, cabinet: { c: '#f3efe7', grain: false }, floor: 'classic' }

/* cupboard fronts follow the chosen cabinet finish */
function useCabinet() {
  const { finish } = useInterior()
  const map = finish.cabinet.grain ? grain() : null
  return { c: finish.cabinet.c, map, inner: finish.cabinet.grain ? finish.cabinet.c : '#e9e3d8' }
}

/* ---------- small building blocks ---------- */

function B({ p, s, c = '#ddd', r = 0.7, m = 0, e, ei = 0, map = null, shadow = true, ...rest }) {
  return (
    <mesh position={p} castShadow={shadow} receiveShadow {...rest}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e || '#000'} emissiveIntensity={ei} map={map} />
    </mesh>
  )
}

function Place({ at, rot = 0, y = 0, children }) {
  return (
    <group position={[at[0], y, at[1]]} rotation-y={(rot * Math.PI) / 180}>
      {children}
    </group>
  )
}

/* things you can click: report hover, toggle on click (ignoring drags) */
function useClickable(id, label, state) {
  const { open, toggle, setHover } = useInterior()
  const isOpen = state ? state.on : !!open[id]
  return {
    isOpen,
    handlers: {
      onPointerOver: (e) => {
        e.stopPropagation()
        setHover({ id, label, state: state?.key })
      },
      onPointerOut: () => setHover(null),
      onClick: (e) => {
        e.stopPropagation()
        if (e.delta > 6) return
        if (state) state.toggle()
        else toggle(id)
      },
    },
  }
}

/* a door panel hinged on a vertical edge; it swings toward local +z */
function Hinged({ id, label, pos, rotY = 0, s = 1, w, h, t = 0.03, c = '#f3efe7', map = null, handle = '#9aa0a8', amount = 0.92 }) {
  const g = useRef()
  const { isOpen, handlers } = useClickable(id, (o) => `${o ? 'Close' : 'Open'} ${label}`)
  useFrame((_, dt) => {
    if (!g.current) return
    const want = isOpen ? -s * (Math.PI / 2) * amount : 0
    g.current.rotation.y = THREE.MathUtils.lerp(g.current.rotation.y, want, ease(7, dt))
  })
  return (
    <group position={pos} rotation-y={rotY}>
      <group ref={g}>
        <mesh position={[(s * w) / 2, h / 2, t / 2]} castShadow receiveShadow {...handlers}>
          <boxGeometry args={[w - 0.004, h, t]} />
          <meshStandardMaterial color={c} roughness={0.5} map={map} />
        </mesh>
        <mesh position={[s * (w - 0.07), h / 2, t + 0.015]} {...handlers}>
          <boxGeometry args={[0.018, Math.min(0.22, h * 0.4), 0.025]} />
          <meshStandardMaterial color={handle} roughness={0.3} metalness={0.8} />
        </mesh>
      </group>
    </group>
  )
}

/* an open-fronted box (cupboard carcass) so you can see inside once the doors swing */
function Carcass({ w, h, d, c = '#efe9df', inner = '#e6dfd3', y = 0, map = null }) {
  const t = 0.025
  return (
    <group position={[0, y, 0]}>
      <B p={[0, h / 2, -d / 2 + t / 2]} s={[w, h, t]} c={inner} map={map} />
      <B p={[-w / 2 + t / 2, h / 2, 0]} s={[t, h, d]} c={c} map={map} />
      <B p={[w / 2 - t / 2, h / 2, 0]} s={[t, h, d]} c={c} map={map} />
      <B p={[0, h - t / 2, 0]} s={[w, t, d]} c={c} map={map} />
      <B p={[0, t / 2, 0]} s={[w, t, d]} c={c} map={map} />
    </group>
  )
}

/* ---------- furniture ---------- */

function Bed({ color = '#7d9cc0', room }) {
  const { finish } = useInterior()
  const cover = finish.bed[room] || color
  const f = fabric()
  const wood = grain()
  return (
    <group>
      <B p={[0, 0.16, 0]} s={[1.5, 0.3, 2.0]} c="#7a5a40" r={0.55} map={wood} />
      <B p={[0, 0.41, 0.02]} s={[1.42, 0.2, 1.92]} c="#f5f3ef" r={0.95} map={f} />
      <B p={[0, 0.62, -0.97]} s={[1.56, 1.24, 0.08]} c={cover} r={0.95} map={f} />
      <B p={[-0.35, 0.56, -0.72]} s={[0.55, 0.12, 0.34]} c="#ffffff" r={0.95} map={f} />
      <B p={[0.35, 0.56, -0.72]} s={[0.55, 0.12, 0.34]} c="#ffffff" r={0.95} map={f} />
      <B p={[0, 0.53, 0.35]} s={[1.48, 0.07, 1.28]} c={cover} r={0.95} map={f} />
      <B p={[0, 0.58, 0.85]} s={[1.5, 0.04, 0.3]} c="#ffffff" r={0.95} map={f} />
    </group>
  )
}

function Wardrobe({ id, w = 1.2, label = 'wardrobe' }) {
  const h = 2.15
  const d = 0.6
  const hangers = useMemo(() => {
    const cols = ['#3d5a80', '#ee6c4d', '#e0fbfc', '#293241', '#98c1d9', '#c9ada7', '#6d597a', '#b56576']
    const n = Math.floor((w - 0.12) / 0.09)
    return Array.from({ length: n }, (_, i) => ({ x: -w / 2 + 0.09 + i * 0.09, c: cols[(i * 5) % cols.length], len: 0.75 + ((i * 7) % 4) * 0.08 }))
  }, [w])
  const cab = useCabinet()
  return (
    <group>
      <Carcass w={w} h={h} d={d} c={cab.c} inner={cab.inner} map={cab.map} />
      <B p={[0, 1.72, 0]} s={[w - 0.05, 0.025, d - 0.04]} c={cab.inner} map={cab.map} />
      <mesh position={[0, 1.6, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.012, 0.012, w - 0.06, 8]} />
        <meshStandardMaterial color="#b9bec6" metalness={0.8} roughness={0.3} />
      </mesh>
      {hangers.map((hg, i) => (
        <B key={i} p={[hg.x, 1.58 - hg.len / 2, 0]} s={[0.035, hg.len, 0.42]} c={hg.c} r={0.95} />
      ))}
      {/* folded clothes on the top shelf, drawers below */}
      <B p={[-w / 4, 1.8, 0]} s={[0.3, 0.12, 0.35]} c="#d8c3a5" r={0.95} />
      <B p={[w / 4, 1.8, 0]} s={[0.3, 0.16, 0.35]} c="#8e8d8a" r={0.95} />
      <B p={[0, 0.2, 0.02]} s={[w - 0.06, 0.34, d - 0.06]} c="#d9d1c3" />
      <Hinged id={id} label={label} pos={[-w / 2, 0.02, d / 2]} s={1} w={w / 2} h={h - 0.04} c={cab.c} map={cab.map} />
      <Hinged id={id} label={label} pos={[w / 2, 0.02, d / 2]} s={-1} w={w / 2} h={h - 0.04} c={cab.c} map={cab.map} />
    </group>
  )
}

function Sofa() {
  const { finish } = useInterior()
  const c = finish.sofa
  const seat = useMemo(() => '#' + new THREE.Color(c).offsetHSL(0, 0, 0.05).getHexString(), [c])
  const f = fabric()
  return (
    <group>
      <B p={[0, 0.06, 0.05]} s={[2.1, 0.1, 0.72]} c="#2b2622" r={0.6} />
      <B p={[0, 0.25, 0.05]} s={[2.2, 0.3, 0.8]} c={c} r={0.95} map={f} />
      <B p={[0, 0.64, -0.33]} s={[2.2, 0.52, 0.22]} c={c} r={0.95} map={f} />
      <B p={[-1.02, 0.5, 0.05]} s={[0.16, 0.32, 0.8]} c={c} r={0.95} map={f} />
      <B p={[1.02, 0.5, 0.05]} s={[0.16, 0.32, 0.8]} c={c} r={0.95} map={f} />
      <B p={[-0.47, 0.46, 0.1]} s={[0.9, 0.12, 0.62]} c={seat} r={0.95} map={f} />
      <B p={[0.47, 0.46, 0.1]} s={[0.9, 0.12, 0.62]} c={seat} r={0.95} map={f} />
      <B p={[-0.7, 0.64, -0.15]} s={[0.4, 0.34, 0.12]} c="#e2b04a" r={0.95} map={f} rotation-x={-0.2} />
      <B p={[0.75, 0.64, -0.15]} s={[0.4, 0.34, 0.12]} c="#e9e4da" r={0.95} map={f} rotation-x={-0.2} />
    </group>
  )
}

function Coffee() {
  return (
    <group>
      <B p={[0, 0.38, 0]} s={[1.0, 0.04, 0.55]} c="#8a6a4f" r={0.5} />
      <B p={[0, 0.18, 0]} s={[0.9, 0.03, 0.45]} c="#8a6a4f" r={0.5} />
      {[
        [-0.46, -0.24],
        [0.46, -0.24],
        [-0.46, 0.24],
        [0.46, 0.24],
      ].map(([x, z], i) => (
        <B key={i} p={[x, 0.18, z]} s={[0.04, 0.36, 0.04]} c="#3a2c22" />
      ))}
      <B p={[0.2, 0.42, 0.05]} s={[0.24, 0.03, 0.18]} c="#c94f4f" />
      <mesh position={[-0.25, 0.45, 0]}>
        <cylinderGeometry args={[0.05, 0.04, 0.1, 16]} />
        <meshStandardMaterial color="#f1efe9" />
      </mesh>
    </group>
  )
}

function Rug() {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.006, 0]}>
      <planeGeometry args={[2.4, 1.6]} />
      <meshStandardMaterial color="#b9a58a" roughness={1} />
    </mesh>
  )
}

function Dining({ w = 1.4, chairs = 4 }) {
  const per = chairs / 2
  const xs = Array.from({ length: per }, (_, i) => (per === 1 ? 0 : -w / 2 + 0.35 + (i * (w - 0.7)) / (per - 1)))
  const chair = (x, z, flip) => (
    <group key={`${x}${z}`} position={[x, 0, z]} rotation-y={flip ? Math.PI : 0}>
      <B p={[0, 0.45, 0]} s={[0.42, 0.05, 0.42]} c="#a07c5a" />
      <B p={[0, 0.75, -0.19]} s={[0.42, 0.55, 0.04]} c="#a07c5a" />
      {[
        [-0.18, -0.18],
        [0.18, -0.18],
        [-0.18, 0.18],
        [0.18, 0.18],
      ].map(([a, b], i) => (
        <B key={i} p={[a, 0.22, b]} s={[0.035, 0.44, 0.035]} c="#5c4532" />
      ))}
    </group>
  )
  return (
    <group>
      <B p={[0, 0.75, 0]} s={[w, 0.05, 0.85]} c="#c9a77c" r={0.45} />
      {[
        [-w / 2 + 0.06, -0.36],
        [w / 2 - 0.06, -0.36],
        [-w / 2 + 0.06, 0.36],
        [w / 2 - 0.06, 0.36],
      ].map(([x, z], i) => (
        <B key={i} p={[x, 0.37, z]} s={[0.05, 0.74, 0.05]} c="#5c4532" />
      ))}
      {xs.map((x) => chair(x, -0.72, false))}
      {xs.map((x) => chair(x, 0.72, true))}
      <mesh position={[0, 0.85, 0]}>
        <cylinderGeometry args={[0.12, 0.08, 0.14, 20]} />
        <meshStandardMaterial color="#e7e2d8" />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.12, 16, 12]} />
        <meshStandardMaterial color="#e5a33a" roughness={0.6} />
      </mesh>
    </group>
  )
}

/* leaves move: indoors a faint drift in the air, outside a breeze that now and then gusts.
   The pivot is the top of the pot, so the foliage bends rather than slides. */
function Sway({ y, amp = 0.03, children }) {
  const g = useRef()
  const seed = useMemo(() => Math.random() * 100, [])
  useFrame(({ clock }) => {
    if (!g.current || prefersReducedMotion) return
    const t = clock.elapsedTime + seed
    const gust = Math.pow(Math.max(0, Math.sin(t * 0.31)), 8)
    g.current.rotation.z = amp * (Math.sin(t * 1.3) * 0.6 + Math.sin(t * 2.9) * 0.25 + gust * 1.6)
    g.current.rotation.x = amp * (Math.sin(t * 1.07 + 2) * 0.5 + gust * 0.6)
  })
  return (
    <group ref={g} position-y={y}>
      <group position-y={-y}>{children}</group>
    </group>
  )
}

function Plant() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.16, 0.12, 0.4, 16]} />
        <meshStandardMaterial color="#d8cfc2" />
      </mesh>
      <Sway y={0.4} amp={0.012}>
      <mesh position={[0, 0.75, 0]}>
        <sphereGeometry args={[0.32, 14, 10]} />
        <meshStandardMaterial color="#4f7a4a" roughness={0.9} />
      </mesh>
      <mesh position={[0.1, 1.05, 0.05]}>
        <sphereGeometry args={[0.2, 12, 8]} />
        <meshStandardMaterial color="#5f8f58" roughness={0.9} />
      </mesh>
      </Sway>
    </group>
  )
}

function SideTable() {
  return (
    <group>
      <B p={[0, 0.25, 0]} s={[0.42, 0.5, 0.4]} c="#6b4f3a" r={0.6} />
      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 0.24, 12]} />
        <meshStandardMaterial color="#d9d4ca" />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.1, 0.15, 0.18, 16, 1, true]} />
        <meshStandardMaterial color="#fff6e0" emissive="#ffd99a" emissiveIntensity={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/* a wicker lounge chair with a deep cushion, for the balcony */
function Lounge() {
  const f = fabric()
  const weave = '#5b4633'
  return (
    <group>
      <mesh position={[0, 0.36, -0.02]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.33, 0.56, 24, 1, true, Math.PI * 0.62, Math.PI * 1.76]} />
        <meshStandardMaterial color={weave} roughness={1} map={f} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.34, 0.3, 0.3, 24]} />
        <meshStandardMaterial color={weave} roughness={1} map={f} />
      </mesh>
      <mesh position={[0, 0.38, 0.03]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.12, 24]} />
        <meshStandardMaterial color="#cfc9c1" roughness={1} map={f} />
      </mesh>
      <B p={[0, 0.58, -0.2]} s={[0.46, 0.34, 0.12]} c="#bdb6ad" r={1} map={f} rotation-x={-0.25} />
    </group>
  )
}

/* round black-marble drum table with a candle */
function Drum() {
  const m = marble()
  const flame = useRef()
  const lamp = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // a candle never burns steadily: layered wobbles, and now and then a gust
    const f = 0.82 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23 + 1) * 0.05 + Math.sin(t * 3.1) * 0.07
    if (flame.current) {
      flame.current.scale.set(1, f, 1)
      flame.current.rotation.z = Math.sin(t * 2.3) * 0.12
    }
    if (lamp.current) lamp.current.intensity = 0.55 * f
  })
  return (
    <group>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.5, 28]} />
        <meshStandardMaterial color="#2a2a2e" roughness={0.15} metalness={0.1} map={m} />
      </mesh>
      <mesh position={[0, 0.56, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.1, 16]} />
        <meshStandardMaterial color="#d8a85a" transparent opacity={0.6} emissive="#ffb54d" emissiveIntensity={2.2} />
      </mesh>
      <mesh ref={flame} position={[0, 0.63, 0]}>
        <sphereGeometry args={[0.012, 8, 6]} />
        <meshBasicMaterial color={[2, 1.3, 0.45]} toneMapped={false} />
        <mesh position={[0, 0.018, 0]} scale={[0.6, 1.8, 0.6]}>
          <sphereGeometry args={[0.012, 8, 6]} />
          <meshBasicMaterial color={[2.2, 2, 1.5]} toneMapped={false} />
        </mesh>
      </mesh>
      <pointLight ref={lamp} position={[0, 0.7, 0]} intensity={0.5} distance={1.6} color="#ffb060" />
    </group>
  )
}

/* tall dark planter with long leaves */
function Planter({ small }) {
  const k = small ? 0.7 : 1
  return (
    <group scale={k}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.17, 0.6, 20]} />
        <meshStandardMaterial color="#2f2d2b" roughness={0.5} />
      </mesh>
      <Sway y={0.6} amp={0.05}>
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + 0.3
        return (
          <mesh key={`l${i}`} position={[Math.cos(a) * 0.14, 0.92, Math.sin(a) * 0.14]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]} scale={[0.07, 0.42, 0.025]} castShadow>
            <sphereGeometry args={[1, 8, 6]} />
            <meshStandardMaterial color={i % 2 ? '#3f7a3a' : '#5f9a4e'} roughness={0.85} />
          </mesh>
        )
      })}
      </Sway>
    </group>
  )
}

function ShoeCabinet({ id }) {
  const w = 1.0
  const h = 1.0
  const d = 0.4
  const cab = useCabinet()
  return (
    <group>
      <Carcass w={w} h={h} d={d} c={cab.c} inner={cab.inner} map={cab.map} />
      <B p={[0, 0.5, 0]} s={[w - 0.05, 0.02, d - 0.04]} c="#cfc2ad" />
      {[-0.3, 0, 0.3].map((x, i) => (
        <group key={i}>
          <B p={[x - 0.06, 0.1, 0.02]} s={[0.09, 0.08, 0.26]} c={['#2b2d42', '#8d99ae', '#ef233c'][i]} />
          <B p={[x + 0.06, 0.1, 0.02]} s={[0.09, 0.08, 0.26]} c={['#2b2d42', '#8d99ae', '#ef233c'][i]} />
          <B p={[x - 0.06, 0.56, 0.02]} s={[0.09, 0.1, 0.26]} c={['#6b705c', '#a5a58d', '#3d405b'][i]} />
          <B p={[x + 0.06, 0.56, 0.02]} s={[0.09, 0.1, 0.26]} c={['#6b705c', '#a5a58d', '#3d405b'][i]} />
        </group>
      ))}
      <mesh position={[0.25, h + 0.1, 0]}>
        <cylinderGeometry args={[0.07, 0.06, 0.2, 14]} />
        <meshStandardMaterial color="#3e6259" />
      </mesh>
      <Hinged id={id} label="shoe cupboard" pos={[-w / 2, 0.02, d / 2]} s={1} w={w / 2} h={h - 0.04} c={cab.c} map={cab.map} />
      <Hinged id={id} label="shoe cupboard" pos={[w / 2, 0.02, d / 2]} s={-1} w={w / 2} h={h - 0.04} c={cab.c} map={cab.map} />
    </group>
  )
}

/* kitchen counter with sink, hob and wall cabinets */
function Counter({ id, w = 2, n = 3 }) {
  const doorW = w / n
  const cab = useCabinet()
  return (
    <group>
      <B p={[0, 0.05, 0.03]} s={[w, 0.1, 0.54]} c="#2b2622" />
      <B p={[0, 0.48, 0]} s={[w, 0.78, 0.6]} c={cab.c} map={cab.map} />
      {Array.from({ length: n }, (_, i) => (
        <group key={i}>
          <B p={[-w / 2 + doorW * (i + 0.5), 0.48, 0.302]} s={[doorW - 0.02, 0.74, 0.006]} c={cab.c} map={cab.map} />
          <B p={[-w / 2 + doorW * (i + 0.5), 0.8, 0.31]} s={[0.16, 0.015, 0.02]} c="#8b9097" m={0.8} r={0.3} />
        </group>
      ))}
      <B p={[0, 0.89, 0.01]} s={[w + 0.02, 0.04, 0.62]} c="#2f3236" r={0.18} m={0.1} />
      {/* sink */}
      <B p={[-w / 2 + 0.45, 0.905, 0.02]} s={[0.5, 0.012, 0.38]} c="#a9b0b8" m={0.8} r={0.3} />
      <mesh position={[-w / 2 + 0.45, 1.05, -0.2]}>
        <cylinderGeometry args={[0.015, 0.015, 0.28, 8]} />
        <meshStandardMaterial color="#c4c9cf" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* hob */}
      <B p={[w / 2 - 0.5, 0.915, 0.02]} s={[0.6, 0.012, 0.45]} c="#111214" r={0.2} />
      {[
        [-0.14, -0.1],
        [0.14, -0.1],
        [-0.14, 0.12],
        [0.14, 0.12],
      ].map(([x, z], i) => (
        <mesh key={i} position={[w / 2 - 0.5 + x, 0.923, 0.02 + z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.05, 0.075, 24]} />
          <meshStandardMaterial color="#3a3d42" />
        </mesh>
      ))}
      {/* backsplash */}
      <B p={[0, 1.2, -0.295]} s={[w, 0.56, 0.01]} c="#cfe0e3" r={0.3} />
      {/* wall cabinets: open each door to see the dishes */}
      <group position={[0, 1.48, -0.125]}>
        <Carcass w={w} h={0.72} d={0.35} c={cab.c} inner={cab.inner} map={cab.map} />
        <B p={[0, 0.36, 0]} s={[w - 0.05, 0.02, 0.31]} c="#e9e3d8" />
        {Array.from({ length: n }, (_, i) => {
          const cx = -w / 2 + doorW * (i + 0.5)
          return (
            <group key={i} position={[cx, 0, 0]}>
              {[0, 1, 2, 3, 4].map((k) => (
                <mesh key={k} position={[-doorW / 4, 0.05 + k * 0.018, 0]}>
                  <cylinderGeometry args={[0.11, 0.09, 0.014, 20]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.3} />
                </mesh>
              ))}
              {[0, 1, 2].map((k) => (
                <mesh key={k} position={[doorW / 6 + k * 0.09 - 0.05, 0.08, 0.02]}>
                  <cylinderGeometry args={[0.035, 0.03, 0.12, 12]} />
                  <meshStandardMaterial color={['#9ad1d4', '#f3c178', '#c3a1d1'][(i + k) % 3]} roughness={0.2} transparent opacity={0.85} />
                </mesh>
              ))}
              {[0, 1].map((k) => (
                <B key={k} p={[-doorW / 6 + k * 0.16, 0.45, 0]} s={[0.12, 0.16 - k * 0.03, 0.12]} c={['#d65f4c', '#5d8a66'][(i + k) % 2]} />
              ))}
              <Hinged id={`${id}-${i}`} label="kitchen cabinet" pos={[i % 2 ? doorW / 2 : -doorW / 2, 0.01, 0.175]} s={i % 2 ? -1 : 1} w={doorW} h={0.7} c={cab.c} map={cab.map} />
            </group>
          )
        })}
      </group>
    </group>
  )
}

function Fridge({ id }) {
  const w = 0.7
  const h = 1.85
  const d = 0.66
  const glow = useRef()
  const { open } = useInterior()
  useFrame((_, dt) => {
    const k = open[id] ? 1 : 0
    if (glow.current) glow.current.emissiveIntensity = THREE.MathUtils.lerp(glow.current.emissiveIntensity, k * 0.9, ease(6, dt))
  })
  const steel = '#a9b0b8'
  const t = 0.03
  return (
    <group position={[0, 0, -0.01]}>
      <mesh position={[0, h / 2, -d / 2 + t / 2]}>
        <boxGeometry args={[w, h, t]} />
        <meshStandardMaterial ref={glow} color="#f4f8fb" emissive="#dff1ff" emissiveIntensity={0} />
      </mesh>
      <B p={[-w / 2 + t / 2, h / 2, 0]} s={[t, h, d]} c={steel} m={0.5} r={0.35} />
      <B p={[w / 2 - t / 2, h / 2, 0]} s={[t, h, d]} c={steel} m={0.5} r={0.35} />
      <B p={[0, h - t / 2, 0]} s={[w, t, d]} c={steel} m={0.5} r={0.35} />
      <B p={[0, 0.06, 0]} s={[w, 0.12, d]} c="#9aa1a9" m={0.5} r={0.4} />
      <B p={[0, 1.28, 0]} s={[w - 0.06, 0.02, d - 0.05]} c="#eef4f8" />
      {[0.45, 0.85, 1.6].map((y) => (
        <B key={y} p={[0, y, 0]} s={[w - 0.06, 0.015, d - 0.06]} c="#dfeaf2" r={0.1} />
      ))}
      {/* food */}
      {[
        [-0.18, '#e9473b'],
        [-0.06, '#f2c14e'],
        [0.07, '#3b9d6a'],
      ].map(([x, c], i) => (
        <mesh key={i} position={[x, 0.98, 0.02]}>
          <cylinderGeometry args={[0.035, 0.035, 0.24, 12]} />
          <meshStandardMaterial color={c} roughness={0.3} />
        </mesh>
      ))}
      <B p={[0.18, 0.55, 0]} s={[0.18, 0.16, 0.2]} c="#f2efe8" />
      <B p={[-0.12, 0.53, 0.02]} s={[0.22, 0.1, 0.16]} c="#89b04a" />
      <mesh position={[0.05, 1.37, 0]}>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshStandardMaterial color="#f08a24" />
      </mesh>
      <mesh position={[-0.12, 1.36, 0.04]}>
        <sphereGeometry args={[0.06, 12, 10]} />
        <meshStandardMaterial color="#c7262f" />
      </mesh>
      <B p={[0.1, 1.7, 0]} s={[0.3, 0.12, 0.25]} c="#6db3d6" />
      <Hinged id={id} label="fridge" pos={[-w / 2, 0.12, d / 2]} s={1} w={w} h={h - 0.12} t={0.05} c="#b7bec6" handle="#5d636b" amount={0.85} />
    </group>
  )
}

/* television: click the screen to switch it on or off */
function makeTvTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 288
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return { canvas: c, ctx: c.getContext('2d'), tex }
}

function drawTv(ctx, t, on, since) {
  const W = 512
  const H = 288
  if (!on) {
    ctx.fillStyle = '#050607'
    ctx.fillRect(0, 0, W, H)
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, 'rgba(255,255,255,0.06)')
    g.addColorStop(0.5, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    return
  }
  const age = t - since
  const hue = (t * 14) % 360
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, `hsl(${hue}, 65%, 62%)`)
  g.addColorStop(1, `hsl(${(hue + 40) % 360}, 70%, 30%)`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // sun and rolling hills
  ctx.fillStyle = 'rgba(255, 236, 180, 0.9)'
  ctx.beginPath()
  ctx.arc(380, 110 + Math.sin(t * 0.6) * 10, 34, 0, Math.PI * 2)
  ctx.fill()
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = `rgba(20, 40, 30, ${0.25 + k * 0.2})`
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let x = 0; x <= W; x += 16) ctx.lineTo(x, 190 + k * 30 + Math.sin(x * 0.012 + t * (0.6 + k * 0.3) + k) * 18)
    ctx.lineTo(W, H)
    ctx.fill()
  }
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 22px system-ui, sans-serif'
  ctx.fillText('PARKLINE TV', 22, 38)
  ctx.font = 'bold 40px system-ui, sans-serif'
  ctx.fillText('Welcome home', 22, 150)
  const d = new Date()
  ctx.font = '20px system-ui, sans-serif'
  ctx.fillText(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), W - 82, 38)
  // switch-on flash: a bright line opening up
  if (age < 0.35) {
    const k = age / 0.35
    ctx.fillStyle = `rgba(255,255,255,${1 - k})`
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#000'
    const open = (H / 2) * k
    ctx.fillRect(0, 0, W, H / 2 - open)
    ctx.fillRect(0, H / 2 + open, W, H / 2 - open)
  }
}

function Tv({ id }) {
  const { isOpen: on, handlers } = useClickable(id, (o) => (o ? 'Turn the TV off' : 'Turn the TV on'))
  const tv = useMemo(makeTvTexture, [])
  const since = useRef(0)
  const last = useRef(-1)
  const led = useRef()
  const clock = useThree((s) => s.clock)
  useEffect(() => {
    since.current = clock.elapsedTime
    last.current = -1
  }, [on, clock])
  useEffect(() => () => tv.tex.dispose(), [tv])
  useFrame(({ clock: c }) => {
    const t = c.elapsedTime
    if (t - last.current > 1 / 20 || last.current < 0) {
      if (on || last.current < 0) {
        drawTv(tv.ctx, t, on, since.current)
        tv.tex.needsUpdate = true
      }
      last.current = t
    }
    if (led.current) led.current.color.set(on ? '#33dd77' : '#dd3333')
  })
  return (
    <group>
      <B p={[0, 0, -0.025]} s={[1.42, 0.82, 0.04]} c="#121316" r={0.3} />
      <mesh position={[0, 0, 0.0]} {...handlers}>
        <planeGeometry args={[1.36, 0.765]} />
        <meshBasicMaterial map={tv.tex} toneMapped={false} />
      </mesh>
      <mesh position={[0.66, -0.4, 0.0]}>
        <sphereGeometry args={[0.008, 8, 6]} />
        <meshBasicMaterial ref={led} color="#dd3333" />
      </mesh>
    </group>
  )
}

function TvUnit({ id }) {
  const w = 1.8
  const d = 0.42
  return (
    <group>
      <Carcass w={w} h={0.48} d={d} c="#5a4636" inner="#4a392c" y={0.08} />
      <B p={[0, 0.04, 0]} s={[w - 0.1, 0.08, d - 0.06]} c="#2c241d" />
      {/* inside the unit: a set-top box and some books */}
      <B p={[-0.45, 0.16, 0]} s={[0.3, 0.06, 0.22]} c="#1d1f22" />
      {[0, 1, 2, 3].map((k) => (
        <B key={k} p={[0.25 + k * 0.06, 0.25, 0]} s={[0.045, 0.3 - (k % 2) * 0.05, 0.22]} c={['#355c7d', '#c06c84', '#f67280', '#6c5b7b'][k]} />
      ))}
      <Hinged id={`${id}-cab`} label="TV cabinet" pos={[-w / 2, 0.1, d / 2]} s={1} w={w / 2} h={0.44} c="#6b5442" handle="#c9b79c" />
      <Hinged id={`${id}-cab`} label="TV cabinet" pos={[w / 2, 0.1, d / 2]} s={-1} w={w / 2} h={0.44} c="#6b5442" handle="#c9b79c" />
      {/* a marble feature wall behind the TV, with warm light strips either side */}
      <B p={[0, 1.4, -d / 2 + 0.012]} s={[2.5, 2.8 - 0.14, 0.02]} c="#f1ece4" r={0.15} map={marble()} shadow={false} />
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 1.27, 1.4, -d / 2 + 0.02]}>
          <boxGeometry args={[0.03, 2.6, 0.02]} />
          <meshBasicMaterial color="#ffd39a" toneMapped={false} />
        </mesh>
      ))}
      {/* a soundbar and the TV on the wall behind */}
      <B p={[0, 0.62, -0.05]} s={[0.9, 0.08, 0.1]} c="#1b1c1f" />
      <group position={[0, 1.3, -d / 2 + 0.06]}>
        <Tv id={id} />
      </group>
    </group>
  )
}

function Art({ seed = 1, w = 0.9 }) {
  const h = w * 0.68
  return (
    <group position={[0, 1.75, 0.02]}>
      <B p={[0, 0, -0.01]} s={[w + 0.06, h + 0.06, 0.03]} c="#2a2420" r={0.5} />
      <mesh position={[0, 0, 0.006]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={painting(seed)} roughness={0.8} />
      </mesh>
    </group>
  )
}

const KINDS = {
  bed: (it) => <Bed color={it.color} room={it.room} />,
  wardrobe: (it) => <Wardrobe id={it.id} w={it.w} />,
  sofa: () => <Sofa />,
  coffee: () => <Coffee />,
  rug: () => <Rug />,
  tvunit: (it) => <TvUnit id={it.id} />,
  dining: (it) => <Dining w={it.w} chairs={it.chairs} />,
  counter: (it) => <Counter id={it.id} w={it.w} n={it.n} />,
  fridge: (it) => <Fridge id={it.id} />,
  shoe: (it) => <ShoeCabinet id={it.id} />,
  side: () => <SideTable />,
  plant: () => <Plant />,
  lounge: () => <Lounge />,
  drum: () => <Drum />,
  planter: (it) => <Planter small={it.small} />,
  art: (it) => <Art seed={it.seed} w={it.w} />,
}

/* ---------- the shell: floors, walls, doors, windows ---------- */

function floorLook(room, style) {
  if (room.id === 'balcony') return { tex: marble(), m: 1.2, r: 0.12 }
  const pick = style === 'classic' ? (room.floor === 'wood' ? 'oak' : 'warmtile') : style
  switch (pick) {
    case 'oak':
      return { tex: woodFloor('oak'), m: 2, r: 0.5 }
    case 'walnut':
      return { tex: woodFloor('walnut'), m: 2, r: 0.45 }
    case 'marble':
      return { tex: marble(), m: 1.2, r: 0.12 }
    case 'grey':
      return { tex: tiles('grey'), m: 1.2, r: 0.3 }
    default:
      return { tex: tiles('warm'), m: 1.2, r: 0.28 }
  }
}

function Floor({ room, style, onFloor }) {
  const [x0, z0, x1, z1] = room.rect
  const look = floorLook(room, style)
  const map = useMemo(() => tiled(look.tex, x1 - x0, z1 - z0, look.m), [look.tex, look.m, x0, x1, z0, z1])
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh rotation-x={-Math.PI / 2} position={[(x0 + x1) / 2, 0, (z0 + z1) / 2]} receiveShadow onClick={onFloor}>
      <planeGeometry args={[x1 - x0, z1 - z0]} />
      <meshStandardMaterial map={map} roughness={look.r} />
    </mesh>
  )
}

/* one material per room, so each room's walls can take their own paint */
function useWallMaterials(layout, finish) {
  const mats = useMemo(() => {
    const m = {}
    const map = plaster().clone()
    map.repeat.set(4, 3)
    map.needsUpdate = true
    layout.rooms.forEach((r) => {
      if (!r.nook) m[r.id] = new THREE.MeshStandardMaterial({ roughness: 0.92, map })
    })
    return m
  }, [layout])
  Object.entries(mats).forEach(([id, mat]) => mat.color.set(finish.walls[id] || finish.wallAll))
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  return mats
}

function wallFaces(layout, mats, s) {
  const alongX = s.z0 === s.z1
  const cx = (s.x0 + s.x1) / 2
  const cz = (s.z0 + s.z1) / 2
  if (alongX) {
    const plus = mats[paintRoomAt(layout, cx, cz + 0.2)]
    const minus = mats[paintRoomAt(layout, cx, cz - 0.2)]
    return [plus, plus, plus, plus, plus, minus]
  }
  const plus = mats[paintRoomAt(layout, cx + 0.2, cz)]
  const minus = mats[paintRoomAt(layout, cx - 0.2, cz)]
  return [plus, minus, plus, plus, plus, plus]
}

/* walls, lintels and the ceiling catch the mouse, so things behind them can't be pointed at */
const SOLID = {
  onPointerOver: (e) => e.stopPropagation(),
  onPointerMove: (e) => e.stopPropagation(),
  onClick: (e) => e.stopPropagation(),
}

/* the lift lobby outside the main door: enclosed on every side, so opening the door shows a
   finished corridor (lift, floor number, warm downlights) rather than the city through gaps */
const LOBBY_DEPTH = 2.4
function Lobby({ W, D }) {
  const x0 = -0.05
  const x1 = Math.min(W, 6)
  const L = x1 - x0
  const cx = (x0 + x1) / 2
  const z1 = D + LOBBY_DEPTH
  const cz = D + LOBBY_DEPTH / 2
  const floorMap = useMemo(() => tiled(tiles('grey'), L, LOBBY_DEPTH, 1.2), [L])
  const liftX = Math.min(x1 - 1.0, 3.6)
  const wall = '#e4ddd1'
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.001, cz]} receiveShadow>
        <planeGeometry args={[L, LOBBY_DEPTH]} />
        <meshStandardMaterial map={floorMap} roughness={0.35} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[cx, WALL_H, cz]} {...SOLID}>
        <planeGeometry args={[L, LOBBY_DEPTH]} />
        <meshStandardMaterial color="#f6f3ee" roughness={1} />
      </mesh>
      {/* back wall and both ends */}
      <B p={[cx, WALL_H / 2, z1 + 0.05]} s={[L + 0.2, WALL_H, 0.1]} c={wall} {...SOLID} />
      <B p={[x0 - 0.05, WALL_H / 2, cz]} s={[0.1, WALL_H, LOBBY_DEPTH + 0.2]} c={wall} {...SOLID} />
      <B p={[x1 + 0.05, WALL_H / 2, cz]} s={[0.1, WALL_H, LOBBY_DEPTH + 0.2]} c={wall} {...SOLID} />
      <B p={[cx, 0.045, z1 - 0.012]} s={[L, 0.09, 0.025]} c="#8a8178" shadow={false} />
      {/* the lift: brushed steel doors in a stone surround, with the floor display above */}
      <B p={[liftX, 1.2, z1 - 0.02]} s={[1.5, 2.4, 0.04]} c="#cfc6b8" r={0.5} shadow={false} />
      <B p={[liftX - 0.26, 1.05, z1 - 0.045]} s={[0.5, 2.1, 0.02]} c="#b9bcc0" m={0.9} r={0.28} shadow={false} />
      <B p={[liftX + 0.26, 1.05, z1 - 0.045]} s={[0.5, 2.1, 0.02]} c="#b9bcc0" m={0.9} r={0.28} shadow={false} />
      <mesh position={[liftX, 2.28, z1 - 0.045]}>
        <planeGeometry args={[0.36, 0.12]} />
        <meshBasicMaterial color="#ff9b3d" toneMapped={false} />
      </mesh>
      <B p={[liftX + 0.95, 1.1, z1 - 0.03]} s={[0.08, 0.16, 0.02]} c="#3b3b3d" m={0.6} r={0.4} shadow={false} />
      <mesh position={[liftX + 0.95, 1.13, z1 - 0.042]}>
        <circleGeometry args={[0.018, 12]} />
        <meshBasicMaterial color="#9fd8ff" toneMapped={false} />
      </mesh>
      {/* downlights and the light they give */}
      {[cx - L / 4, cx + L / 4].map((x, i) => (
        <mesh key={i} position={[x, WALL_H - 0.003, cz]} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.06, 16]} />
          <meshBasicMaterial color="#fff1d8" toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[cx, WALL_H - 0.3, cz]} intensity={3.2} distance={6} decay={1.6} color="#ffe2bd" />
    </group>
  )
}

function Shell({ layout, onFloor }) {
  const { W, D } = layout
  const { finish, night } = useInterior()
  const mats = useWallMaterials(layout, finish)
  const skirt = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f8f6f1', roughness: 0.5 }), [])
  return (
    <group>
      {layout.rooms.map((r) => (r.nook ? null : <Floor key={r.id} room={r} style={finish.floor} onFloor={onFloor} />))}
      {/* under the whole flat so there are no gaps under walls */}
      <mesh rotation-x={-Math.PI / 2} position={[W / 2, -0.002, D / 2]}>
        <planeGeometry args={[W + 0.2, D + 0.2]} />
        <meshStandardMaterial color="#cdbfae" />
      </mesh>
      <Lobby W={W} D={D} />
      <mesh rotation-x={Math.PI / 2} position={[W / 2, WALL_H, D / 2]} receiveShadow {...SOLID}>
        <planeGeometry args={[W + 0.2, D + 0.2]} />
        <meshStandardMaterial color="#fbfaf7" roughness={1} />
      </mesh>
      {layout.walls.map((s, i) => {
        const along = s.z0 === s.z1
        const len = along ? s.x1 - s.x0 : s.z1 - s.z0
        const pos = [(s.x0 + s.x1) / 2, WALL_H / 2, (s.z0 + s.z1) / 2]
        return (
          <group key={i}>
            <mesh material={wallFaces(layout, mats, s)} position={pos} castShadow receiveShadow {...SOLID}>
              <boxGeometry args={along ? [len + WALL_T, WALL_H, WALL_T] : [WALL_T, WALL_H, len + WALL_T]} />
            </mesh>
            {/* skirting board on both faces */}
            <mesh material={skirt} position={[pos[0], 0.045, pos[2]]} receiveShadow>
              <boxGeometry args={along ? [len + WALL_T, 0.09, WALL_T + 0.026] : [WALL_T + 0.026, 0.09, len + WALL_T]} />
            </mesh>
          </group>
        )
      })}
      {layout.lintels.map((s, i) => {
        const along = s.z0 === s.z1
        const len = along ? s.x1 - s.x0 : s.z1 - s.z0
        const y0 = s.y0 || DOOR_H
        const h = WALL_H - y0
        return (
          <mesh key={`l${i}`} material={wallFaces(layout, mats, s)} position={[(s.x0 + s.x1) / 2, y0 + h / 2, (s.z0 + s.z1) / 2]} castShadow receiveShadow {...SOLID}>
            <boxGeometry args={along ? [len, h, WALL_T] : [WALL_T, h, len]} />
          </mesh>
        )
      })}
      {layout.doors.map((d) => {
        if (d.slide) return <Slider key={d.id} d={d} />
        // local +z of the hinge group points into the room the door swings into
        const rotY = Math.atan2(d.into[0], d.into[1])
        const localX = [d.into[1], -d.into[0]]
        const s = localX[0] * d.dir[0] + localX[1] * d.dir[1] > 0 ? 1 : -1
        return (
          <Hinged
            key={d.id}
            id={d.id}
            label={d.label.toLowerCase()}
            pos={[d.hinge[0], 0, d.hinge[1]]}
            rotY={rotY}
            s={s}
            w={d.w}
            h={DOOR_H - 0.01}
            t={0.045}
            c={d.main ? '#7a5537' : '#f6f3ee'}
            map={d.main ? grain() : null}
            handle={d.main ? '#d6b56d' : '#9aa0a8'}
          />
        )
      })}
      {layout.windows.map((w, i) => (
        <Window key={i} i={i} w={w} night={night} />
      ))}
      {layout.balcony && <Balcony layout={layout} />}
      {layout.rooms.map((r) => (r.nook ? null : <Ceiling key={`c${r.id}`} room={r} />))}
    </group>
  )
}

/* sliding glass doors onto the balcony: two fixed panels at the ends, two that slide over them */
const frameMat = new THREE.MeshStandardMaterial({ color: '#3a3532', roughness: 0.35, metalness: 0.6 })
function SlidePanel({ x, w, h, z, handlers }) {
  const f = 0.05
  return (
    <group position={[x, 0, z]}>
      <mesh material={glassMat} position={[0, h / 2, 0]} {...handlers}>
        <boxGeometry args={[w - f, h - f, 0.008]} />
      </mesh>
      <mesh material={frameMat} position={[0, h - f / 2, 0]} {...handlers}>
        <boxGeometry args={[w, f, 0.04]} />
      </mesh>
      <mesh material={frameMat} position={[0, f / 2, 0]} {...handlers}>
        <boxGeometry args={[w, f, 0.04]} />
      </mesh>
      <mesh material={frameMat} position={[-w / 2 + f / 2, h / 2, 0]} {...handlers}>
        <boxGeometry args={[f, h, 0.04]} />
      </mesh>
      <mesh material={frameMat} position={[w / 2 - f / 2, h / 2, 0]} {...handlers}>
        <boxGeometry args={[f, h, 0.04]} />
      </mesh>
    </group>
  )
}

function Slider({ d }) {
  const [a, b] = d.span
  const q = (b - a) / 4
  const h = BALCONY_DOOR_H
  const { isOpen, handlers } = useClickable(d.id, (o) => `${o ? 'Close' : 'Open'} the balcony door`)
  const cur = useClickable('cur-bal', (o) => (o ? 'Open the balcony curtains' : 'Draw the balcony curtains'))
  const l = useRef()
  const r = useRef()
  useFrame((_, dt) => {
    const k = ease(5, dt)
    if (l.current) l.current.position.x = THREE.MathUtils.lerp(l.current.position.x, isOpen ? a + q * 0.5 + 0.03 : a + q * 1.5, k)
    if (r.current) r.current.position.x = THREE.MathUtils.lerp(r.current.position.x, isOpen ? b - q * 0.5 - 0.03 : b - q * 1.5, k)
  })
  return (
    <group>
      <SlidePanel x={a + q / 2} w={q} h={h} z={-0.025} handlers={handlers} />
      <SlidePanel x={b - q / 2} w={q} h={h} z={-0.025} handlers={handlers} />
      <group ref={l} position={[a + q * 1.5, 0, 0]}>
        <SlidePanel x={0} w={q + 0.02} h={h} z={0.025} handlers={handlers} />
        <B p={[q / 2 - 0.06, 1.05, 0.06]} s={[0.025, 0.3, 0.03]} c="#c9b79c" m={0.8} r={0.3} shadow={false} />
      </group>
      <group ref={r} position={[b - q * 1.5, 0, 0]}>
        <SlidePanel x={0} w={q + 0.02} h={h} z={0.025} handlers={handlers} />
        <B p={[-q / 2 + 0.06, 1.05, 0.06]} s={[0.025, 0.3, 0.03]} c="#c9b79c" m={0.8} r={0.3} shadow={false} />
      </group>
      {/* sheer curtains inside, on a rail at the ceiling */}
      <group position={[(a + b) / 2, WALL_H - 0.06, 0]}>
        <mesh position={[0, 0, 0.13]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.012, b - a + 0.7, 8]} />
          <meshStandardMaterial color="#8b8f95" metalness={0.8} roughness={0.3} />
        </mesh>
        <Curtain side={-1} len={b - a} h={WALL_H - 0.11} closed={cur.isOpen} breeze={isOpen} handlers={cur.handlers} c="#efe9df" />
        <Curtain side={1} len={b - a} h={WALL_H - 0.11} closed={cur.isOpen} breeze={isOpen} handlers={cur.handlers} c="#efe9df" />
      </group>
      {/* track and head */}
      <B p={[(a + b) / 2, 0.01, 0]} s={[b - a, 0.02, WALL_T]} c="#3a3532" m={0.6} r={0.35} shadow={false} />
      <B p={[(a + b) / 2, h + 0.01, 0]} s={[b - a, 0.03, WALL_T]} c="#3a3532" m={0.6} r={0.35} shadow={false} />
    </group>
  )
}

/* the balcony outside the living room: slab, soffit with downlights, glass railing, stone cladding */
const railGlass = new THREE.MeshStandardMaterial({ color: '#cfe4ea', transparent: true, opacity: 0.28, roughness: 0.04, metalness: 0.2, depthWrite: false })
const steel = new THREE.MeshStandardMaterial({ color: '#c9c7c2', roughness: 0.25, metalness: 0.85 })
function Balcony({ layout }) {
  const room = layout.rooms.find((r) => r.id === 'balcony')
  const [x0, z0, x1] = room.rect
  const [a, b] = layout.balcony.door
  const W = x1 - x0
  const D = -z0
  const railH = 1.08
  const clad = '#ece6dc'
  const posts = Math.max(2, Math.round(W / 1.1))
  return (
    <group>
      {/* slab edge and soffit */}
      <B p={[(x0 + x1) / 2, -0.13, z0 / 2]} s={[W + 0.1, 0.26, D + 0.05]} c="#dcd6cb" shadow={false} />
      <B p={[(x0 + x1) / 2, WALL_H + 0.13, z0 / 2]} s={[W + 0.1, 0.26, D + 0.05]} c="#f4f1eb" shadow={false} />
      {/* warm LED strip along the soffit's outer edge */}
      <mesh position={[(x0 + x1) / 2, WALL_H - 0.005, z0 + 0.06]}>
        <boxGeometry args={[W, 0.012, 0.03]} />
        <meshBasicMaterial color={[1.7, 1.4, 0.95]} toneMapped={false} />
      </mesh>
      {/* stone cladding on the outside wall, around the sliding doors */}
      <B p={[(x0 + a) / 2, WALL_H / 2, -WALL_T / 2 - 0.012]} s={[a - x0, WALL_H, 0.024]} c={clad} r={0.6} shadow={false} />
      <B p={[(b + x1) / 2, WALL_H / 2, -WALL_T / 2 - 0.012]} s={[x1 - b, WALL_H, 0.024]} c={clad} r={0.6} shadow={false} />
      <B p={[(a + b) / 2, (BALCONY_DOOR_H + WALL_H) / 2 + 0.02, -WALL_T / 2 - 0.012]} s={[b - a, WALL_H - BALCONY_DOOR_H - 0.04, 0.024]} c={clad} r={0.6} shadow={false} />
      {/* glass railing: front and both ends */}
      <mesh material={railGlass} position={[(x0 + x1) / 2, railH / 2, z0 + 0.02]}>
        <boxGeometry args={[W, railH - 0.06, 0.012]} />
      </mesh>
      {[x0 + 0.02, x1 - 0.02].map((x, i) => (
        <mesh key={i} material={railGlass} position={[x, railH / 2, z0 / 2]}>
          <boxGeometry args={[0.012, railH - 0.06, D]} />
        </mesh>
      ))}
      <mesh material={steel} position={[(x0 + x1) / 2, railH, z0 + 0.02]}>
        <boxGeometry args={[W + 0.04, 0.05, 0.06]} />
      </mesh>
      {[x0 + 0.02, x1 - 0.02].map((x, i) => (
        <mesh key={`t${i}`} material={steel} position={[x, railH, z0 / 2]}>
          <boxGeometry args={[0.06, 0.05, D]} />
        </mesh>
      ))}
      {Array.from({ length: posts + 1 }, (_, i) => (
        <mesh key={`p${i}`} material={steel} position={[x0 + 0.02 + (i * (W - 0.04)) / posts, railH / 2, z0 + 0.02]}>
          <boxGeometry args={[0.04, railH, 0.05]} />
        </mesh>
      ))}
    </group>
  )
}

/* a false-ceiling border with a warm cove strip and downlights, lit when the room's light is on */
const coveOn = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a6').multiplyScalar(1.6), toneMapped: false })
const coveOff = new THREE.MeshStandardMaterial({ color: '#d9d4cb', roughness: 0.8 })
const bandMat = new THREE.MeshStandardMaterial({ color: '#fbfaf7', roughness: 0.95 })
function Ceiling({ room }) {
  const { lights } = useInterior()
  const on = lights[room.id] !== false
  const glow = on ? coveOn : coveOff
  const [x0, z0, x1, z1] = room.rect
  const t = WALL_T / 2
  const ax0 = x0 + t
  const ax1 = x1 - t
  const az0 = z0 + t
  const az1 = z1 - t
  const w = ax1 - ax0
  const d = az1 - az0
  const balcony = room.id === 'balcony'
  const band = balcony || room.id === 'hall' ? 0 : Math.min(0.45, Math.min(w, d) * 0.16)
  const y = WALL_H - 0.14
  const spots = useMemo(() => {
    const out = []
    if (band) {
      const off = band / 2
      const nx = Math.max(2, Math.round(w / 1.2))
      const nz = Math.max(2, Math.round(d / 1.2))
      for (let i = 0; i < nx; i++) {
        const x = ax0 + off + ((i + 0.5) * (w - 2 * off)) / nx
        out.push([x, az0 + off], [x, az1 - off])
      }
      for (let i = 0; i < nz; i++) {
        const z = az0 + off + ((i + 0.5) * (d - 2 * off)) / nz
        out.push([ax0 + off, z], [ax1 - off, z])
      }
    } else {
      const n = Math.max(2, Math.round(Math.max(w, d) / 1.3))
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n
        out.push(w > d ? [ax0 + f * w, (az0 + az1) / 2 + (balcony ? -0.25 : 0)] : [(ax0 + ax1) / 2, az0 + f * d])
      }
    }
    return out
  }, [band, w, d, ax0, ax1, az0, az1, balcony])
  const sy = band ? y - 0.002 : WALL_H - 0.003
  return (
    <group>
      {band > 0 && (
        <>
          <mesh material={bandMat} position={[(ax0 + ax1) / 2, y + 0.07, az0 + band / 2]}>
            <boxGeometry args={[w, 0.14, band]} />
          </mesh>
          <mesh material={bandMat} position={[(ax0 + ax1) / 2, y + 0.07, az1 - band / 2]}>
            <boxGeometry args={[w, 0.14, band]} />
          </mesh>
          <mesh material={bandMat} position={[ax0 + band / 2, y + 0.07, (az0 + az1) / 2]}>
            <boxGeometry args={[band, 0.14, d - 2 * band]} />
          </mesh>
          <mesh material={bandMat} position={[ax1 - band / 2, y + 0.07, (az0 + az1) / 2]}>
            <boxGeometry args={[band, 0.14, d - 2 * band]} />
          </mesh>
          {/* the cove: a glowing line round the inner edge of the border */}
          <mesh material={glow} position={[(ax0 + ax1) / 2, WALL_H - 0.012, az0 + band + 0.01]}>
            <boxGeometry args={[w - 2 * band, 0.02, 0.02]} />
          </mesh>
          <mesh material={glow} position={[(ax0 + ax1) / 2, WALL_H - 0.012, az1 - band - 0.01]}>
            <boxGeometry args={[w - 2 * band, 0.02, 0.02]} />
          </mesh>
          <mesh material={glow} position={[ax0 + band + 0.01, WALL_H - 0.012, (az0 + az1) / 2]}>
            <boxGeometry args={[0.02, 0.02, d - 2 * band]} />
          </mesh>
          <mesh material={glow} position={[ax1 - band - 0.01, WALL_H - 0.012, (az0 + az1) / 2]}>
            <boxGeometry args={[0.02, 0.02, d - 2 * band]} />
          </mesh>
        </>
      )}
      {spots.map(([x, z], i) => (
        <mesh key={i} material={glow} position={[x, sy, z]} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.045, 16]} />
        </mesh>
      ))}
    </group>
  )
}

/* the city all round: the painted skyline far away, and the living city below the flat */
function Backdrop({ layout, night, floor }) {
  const map = panorama(night)
  return (
    <group position={[layout.W / 2, 0, layout.D / 2]}>
      <mesh position={[0, 1.6, 0]} raycast={() => {}}>
        <cylinderGeometry args={[400, 400, 600, 64, 1, true]} />
        <meshBasicMaterial map={map} side={THREE.BackSide} toneMapped={false} fog={false} />
      </mesh>
      <LiveCity night={night} floor={floor} />
    </group>
  )
}

/* curtains on one side of a window: bunched at the side when open, drawn across when closed.
   They sway a little when the window is open. */
function Curtain({ side, len, h, closed, breeze, handlers, c = '#e9e1d3' }) {
  const g = useRef()
  const k = useRef(closed ? 1 : 0)
  const f = fabric()
  const bunch = 0.34
  const cover = len / 2 + 0.15
  useFrame((st, dt) => {
    if (!g.current) return
    k.current = THREE.MathUtils.lerp(k.current, closed ? 1 : 0, ease(4, dt))
    const w = THREE.MathUtils.lerp(bunch, cover, k.current)
    const x = THREE.MathUtils.lerp(len / 2 + 0.2, len / 2 + 0.15 - w / 2, k.current)
    g.current.position.x = side * x
    g.current.scale.x = w / bunch
    const t = st.clock.elapsedTime
    g.current.rotation.x = breeze ? 0.035 + Math.sin(t * 1.7 + side) * 0.03 + Math.sin(t * 3.1) * 0.012 : 0
  })
  return (
    <group ref={g} position={[side * (len / 2 + 0.2), 0, 0.12]}>
      {[-0.12, -0.04, 0.04, 0.12].map((dx, i) => (
        <mesh key={i} position={[dx, -h / 2, i % 2 ? 0.02 : -0.01]} castShadow receiveShadow {...handlers}>
          <boxGeometry args={[0.1, h, 0.03]} />
          <meshStandardMaterial color={c} roughness={1} map={f} />
        </mesh>
      ))}
    </group>
  )
}

const glassMat = new THREE.MeshStandardMaterial({
  color: '#d4e8f2',
  transparent: true,
  opacity: 0.22,
  roughness: 0.05,
  metalness: 0.2,
  envMapIntensity: 1.5,
  depthWrite: false,
})
const sashMat = new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.45 })
const latchMat = new THREE.MeshStandardMaterial({ color: '#9aa0a8', roughness: 0.3, metalness: 0.8 })

/* one glass casement: hinged on its outer edge, swings into the room */
function Sash({ x, s, w, h, open, handlers }) {
  const g = useRef()
  const f = 0.045
  useFrame((_, dt) => {
    if (!g.current) return
    g.current.rotation.y = THREE.MathUtils.lerp(g.current.rotation.y, open ? -s * 1.2 : 0, ease(5, dt))
  })
  return (
    <group position={[x, 0, 0.03]}>
      <group ref={g}>
        <group position={[(s * w) / 2, 0, 0]}>
          <mesh material={glassMat} {...handlers}>
            <boxGeometry args={[w - f, h - f, 0.006]} />
          </mesh>
          <mesh material={sashMat} position={[0, h / 2 - f / 2, 0]} castShadow {...handlers}>
            <boxGeometry args={[w, f, 0.035]} />
          </mesh>
          <mesh material={sashMat} position={[0, -h / 2 + f / 2, 0]} castShadow {...handlers}>
            <boxGeometry args={[w, f, 0.035]} />
          </mesh>
          <mesh material={sashMat} position={[-w / 2 + f / 2, 0, 0]} castShadow {...handlers}>
            <boxGeometry args={[f, h, 0.035]} />
          </mesh>
          <mesh material={sashMat} position={[w / 2 - f / 2, 0, 0]} castShadow {...handlers}>
            <boxGeometry args={[f, h, 0.035]} />
          </mesh>
          {/* latch on the opening edge */}
          <mesh material={latchMat} position={[(-s * w) / 2 + s * 0.05, 0, 0.03]} {...handlers}>
            <boxGeometry args={[0.02, 0.16, 0.025]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

/* a window: click the glass to open or close it, click the curtains to draw them */
function Window({ w, i, night }) {
  const len = w.b - w.a
  const h = w.y1 - w.y0
  const c = (w.a + w.b) / 2
  const panes = Math.max(1, Math.round(len / 0.9))
  const pw = len / panes
  const off = (WALL_T / 2 + 0.004) * w.inward
  const pos = w.axis === 'x' ? [c, w.y0 + h / 2, w.at + off] : [w.at + off, w.y0 + h / 2, c]
  const rotY = w.axis === 'x' ? (w.inward > 0 ? 0 : Math.PI) : w.inward > 0 ? Math.PI / 2 : -Math.PI / 2
  const win = useClickable(`win-${i}`, (o) => (o ? 'Close the window' : 'Open the window'))
  const cur = useClickable(`cur-${i}`, (o) => (o ? 'Uncover the window (open the screen)' : 'Cover the window (close the screen)'))
  // a different slice of the view through each window
  const map = useMemo(() => {
    const t = view(night).clone()
    const k = Math.min(1, len / 4.5)
    t.repeat.set(k, Math.min(1, (h / 2.3) * 0.85))
    t.offset.set(((w.a * 0.137) % (1 - k)) || 0, 0.06)
    t.needsUpdate = true
    return t
  }, [night, len, h, w.a])
  useEffect(() => () => map.dispose(), [map])
  const topY = WALL_H - 0.06 - (w.y0 + h / 2)
  const drop = topY + h / 2 + w.y0 - 0.05
  // panes open in pairs from the middle, each hinged on its outer edge
  const sashes = Array.from({ length: panes }, (_, k) => {
    const l = -len / 2 + k * pw
    const left = panes === 1 || k % 2 === 0
    return { x: left ? l : l + pw, s: left ? 1 : -1 }
  })
  return (
    <group position={pos} rotation-y={rotY}>
      <mesh {...win.handlers}>
        <planeGeometry args={[len, h]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      {/* outer frame and sill */}
      <B p={[0, h / 2, 0.02]} s={[len + 0.08, 0.06, 0.04]} c="#e9e6df" shadow={false} />
      <B p={[0, -h / 2, 0.05]} s={[len + 0.14, 0.04, 0.12]} c="#d9d2c4" shadow={false} />
      <B p={[-len / 2, 0, 0.02]} s={[0.06, h, 0.04]} c="#e9e6df" shadow={false} />
      <B p={[len / 2, 0, 0.02]} s={[0.06, h, 0.04]} c="#e9e6df" shadow={false} />
      {sashes.map((p, k) => (
        <Sash key={k} x={p.x} s={p.s} w={pw - 0.01} h={h - 0.06} open={win.isOpen} handlers={win.handlers} />
      ))}
      {/* curtain rail and curtains */}
      <group position={[0, topY, 0]}>
        <mesh position={[0, 0, 0.13]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.012, len + 0.7, 8]} />
          <meshStandardMaterial color="#8b8f95" metalness={0.8} roughness={0.3} />
        </mesh>
        <Curtain side={-1} len={len} h={drop} closed={cur.isOpen} breeze={win.isOpen} handlers={cur.handlers} />
        <Curtain side={1} len={len} h={drop} closed={cur.isOpen} breeze={win.isOpen} handlers={cur.handlers} />
      </group>
    </group>
  )
}

/* ---------- lights: a ceiling light per room, day/night, shadows ---------- */

function RoomLights({ layout, cur }) {
  const { lights, toggleLight, night, pulse } = useInterior()
  const rooms = useMemo(() => layout.rooms.filter((r) => !r.nook), [layout])
  const fix = useRef({})
  const shadow = useRef()
  const pool = useRef([])
  const slots = useRef([{ id: null }, { id: null }])
  const hemi = useRef()
  const amb = useRef()
  const { scene, camera } = useThree()
  const curId = cur ? (cur.nook ? 'living' : cur.id) : 'living'
  const power = (r) => (r.id === 'hall' ? 3 : r.id === 'living' ? 9 : 6)
  const centre = (r) => [(r.rect[0] + r.rect[2]) / 2, (r.rect[1] + r.rect[3]) / 2]
  useEffect(() => pulse(), [curId, lights, night, pulse])

  // A fixed, small number of lights keeps every frame cheap: one shadow-casting light in the
  // room you're in, and two plain lights that follow the nearest other rooms whose lights are on.
  useFrame((_, dt) => {
    const k = ease(6, dt)
    rooms.forEach((r) => {
      const m = fix.current[r.id]
      if (m) m.emissiveIntensity = THREE.MathUtils.lerp(m.emissiveIntensity, lights[r.id] !== false ? 0.8 : 0.02, k)
    })
    const here = rooms.find((r) => r.id === curId)
    if (here && shadow.current) {
      const [cx, cz] = centre(here)
      shadow.current.position.set(cx, WALL_H - 0.35, cz)
      shadow.current.intensity = THREE.MathUtils.lerp(shadow.current.intensity, lights[curId] !== false ? power(here) : 0, k)
      shadow.current.distance = curId === 'living' ? 10 : 7
    }
    const near = rooms
      .filter((r) => r.id !== curId && lights[r.id] !== false)
      .map((r) => {
        const [cx, cz] = centre(r)
        return { r, d: Math.hypot(cx - camera.position.x, cz - camera.position.z) }
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .map((x) => x.r)
    slots.current.forEach((slot, i) => {
      const l = pool.current[i]
      if (!l) return
      // keep a slot on a room that's still wanted, otherwise fade out and move it
      const want = near.find((r) => r.id === slot.id) || near.find((r) => !slots.current.some((o) => o.id === r.id))
      if (want && want.id === slot.id) {
        l.intensity = THREE.MathUtils.lerp(l.intensity, power(want), k)
      } else {
        l.intensity = THREE.MathUtils.lerp(l.intensity, 0, ease(12, dt))
        if (l.intensity < 0.05) {
          slot.id = want ? want.id : null
          if (want) {
            const [cx, cz] = centre(want)
            l.position.set(cx, WALL_H - 0.35, cz)
            l.distance = want.id === 'living' ? 10 : 7
          }
        }
      }
    })
    if (hemi.current) hemi.current.intensity = THREE.MathUtils.lerp(hemi.current.intensity, night ? 0.1 : 0.75, k)
    if (amb.current) amb.current.intensity = THREE.MathUtils.lerp(amb.current.intensity, night ? 0.05 : 0.18, k)
    scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity ?? 1, night ? 0.16 : 0.55, k)
  })

  return (
    <group>
      <hemisphereLight ref={hemi} color={night ? '#8e9cf0' : '#fff7ec'} groundColor={night ? '#6b5a48' : '#b8a690'} intensity={0.75} />
      <ambientLight ref={amb} intensity={0.18} />
      <pointLight
        ref={shadow}
        castShadow
        intensity={0}
        decay={1.6}
        color="#ffe2bd"
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.002}
        shadow-normalBias={0.03}
        shadow-camera-near={0.05}
        shadow-camera-far={12}
      />
      {[0, 1].map((i) => (
        <pointLight key={i} ref={(l) => (pool.current[i] = l)} intensity={0} decay={1.6} distance={7} color="#ffe2bd" />
      ))}
      {rooms.map((r) => {
        const [x0, z0, x1, z1] = r.rect
        return (
          <group key={r.id} position={[(x0 + x1) / 2, WALL_H, (z0 + z1) / 2]}>
            <LampFixture room={r} on={lights[r.id] !== false} toggle={() => toggleLight(r.id)} matRef={(m) => (fix.current[r.id] = m)} />
          </group>
        )
      })}
    </group>
  )
}

function LampFixture({ room, on, toggle, matRef }) {
  const { handlers } = useClickable(`lamp-${room.id}`, (o) => `Turn the ${room.name.toLowerCase()} light ${o ? 'off' : 'on'}`, { on, toggle, key: room.id })
  return (
    <group>
      <mesh position={[0, -0.025, 0]} {...handlers}>
        <cylinderGeometry args={[0.2, 0.2, 0.05, 32]} />
        <meshStandardMaterial color="#f4f2ee" roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.051, 0]} rotation-x={Math.PI / 2} {...handlers}>
        <circleGeometry args={[0.17, 32]} />
        <meshStandardMaterial ref={matRef} color="#ffffff" emissive="#fff1d6" emissiveIntensity={0.8} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/* shadows are only re-rendered for a moment after something moves or a light changes */
function ShadowPump({ until }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  useFrame(() => {
    if (performance.now() < until.current) gl.shadowMap.needsUpdate = true
  })
  return null
}

/* ---------- the walker ---------- */

function Walker({ layout, input, nav, onRoom, mapDot }) {
  const { camera } = useThree()
  const { open } = useInterior()
  const boxes = useMemo(() => colliders(layout), [layout])
  const doorBoxes = useMemo(
    () =>
      layout.doors.map((d) => {
        const x2 = d.hinge[0] + d.dir[0] * d.w
        const z2 = d.hinge[1] + d.dir[1] * d.w
        const h = 0.04
        return { id: d.id, box: [Math.min(d.hinge[0], x2) - h, Math.min(d.hinge[1], z2) - h, Math.max(d.hinge[0], x2) + h, Math.max(d.hinge[1], z2) + h] }
      }),
    [layout]
  )
  const P = nav.current
  const minZ = useMemo(() => Math.min(0, ...layout.rooms.map((r) => r.rect[1])), [layout])
  const lastRoom = useRef(null)
  const bob = useRef(0)
  const gait = useRef({ speed: 0, vx: 0, vz: 0, amp: 0, t: 0 })

  const solve = (all) => {
    const list = all ? [...boxes, ...doorBoxes.filter((d) => !open[d.id]).map((d) => d.box)] : boxes
    for (let it = 0; it < 3; it++) {
      for (const [x0, z0, x1, z1] of list) {
        const cx = Math.max(x0, Math.min(P.x, x1))
        const cz = Math.max(z0, Math.min(P.z, z1))
        let dx = P.x - cx
        let dz = P.z - cz
        const dist = Math.hypot(dx, dz)
        if (dist >= RADIUS) continue
        if (dist < 1e-5) {
          // centre is inside the box: push out the shortest way
          const opts = [
            [P.x - x0 + RADIUS, -1, 0],
            [x1 - P.x + RADIUS, 1, 0],
            [P.z - z0 + RADIUS, 0, -1],
            [z1 - P.z + RADIUS, 0, 1],
          ].sort((a, b) => a[0] - b[0])
          P.x += opts[0][1] * opts[0][0]
          P.z += opts[0][2] * opts[0][0]
          continue
        }
        dx /= dist
        dz /= dist
        P.x = cx + dx * RADIUS
        P.z = cz + dz * RADIUS
      }
    }
    P.x = Math.max(RADIUS, Math.min(layout.W - RADIUS, P.x))
    P.z = Math.max(minZ + RADIUS, Math.min(layout.D - RADIUS, P.z))
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.12)
    const k = input.current
    const fwd = (k.KeyW || k.ArrowUp || k.padF ? 1 : 0) - (k.KeyS || k.ArrowDown || k.padB ? 1 : 0)
    const side = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0)
    const turn = (k.ArrowLeft || k.KeyQ || k.padL ? 1 : 0) - (k.ArrowRight || k.KeyE || k.padR ? 1 : 0)
    if (fwd || side) P.path = []
    P.yaw += turn * 1.9 * dt

    let moving = false
    const G = gait.current
    if (P.path.length) {
      const [tx, tz] = P.path[0]
      const dx = tx - P.x
      const dz = tz - P.z
      const dist = Math.hypot(dx, dz)
      // a person walking: picks up pace over a step or two, and slows before stopping
      let left = dist
      for (let i = 1; i < P.path.length; i++) left += Math.hypot(P.path[i][0] - P.path[i - 1][0], P.path[i][1] - P.path[i - 1][1])
      const top = prefersReducedMotion ? 6 : 1.6
      const want = Math.min(top, Math.sqrt(2 * 1.6 * left) + 0.15)
      G.speed += THREE.MathUtils.clamp(want - G.speed, -3.5 * dt, 2.2 * dt)
      const step = (prefersReducedMotion ? 6 : G.speed) * dt
      if (dist <= step) {
        P.x = tx
        P.z = tz
        P.path.shift()
        if (!P.path.length) solve(false)
      } else {
        P.x += (dx / dist) * step
        P.z += (dz / dist) * step
        if (!P.lookLock) P.yaw += angDiff(P.yaw, Math.atan2(-dx, -dz)) * ease(5, dt)
      }
      moving = true
    } else {
      // keys and the arrow pad: velocity eases towards what's held, so starts and stops are soft
      const sin = Math.sin(P.yaw)
      const cos = Math.cos(P.yaw)
      // forward is (-sin, -cos), right is (cos, -sin)
      const n = Math.hypot(fwd, side) || 1
      const wx = ((-sin * fwd + cos * side) / n) * 1.7
      const wz = ((-cos * fwd - sin * side) / n) * 1.7
      const e = prefersReducedMotion ? 1 : 1 - Math.exp(-dt * (fwd || side ? 5 : 7))
      G.vx += (wx - G.vx) * e
      G.vz += (wz - G.vz) * e
      G.speed = Math.hypot(G.vx, G.vz)
      if (G.speed > 0.02) {
        P.x += G.vx * dt
        P.z += G.vz * dt
        solve(true)
        moving = true
      } else G.vx = G.vz = G.speed = 0
    }
    if (!P.path.length && P.finalYaw != null) {
      const d = angDiff(P.yaw, P.finalYaw)
      P.yaw += d * ease(4, dt)
      if (Math.abs(d) < 0.01) P.finalYaw = null
    }
    if (P.lookLock && !P.path.length) P.lookLock = false

    // steps: one stride every ~0.7 m; the head rises and falls twice a stride and sways once
    if (!prefersReducedMotion) bob.current += (G.speed * dt * Math.PI) / 0.7
    G.amp += ((moving ? Math.min(1, G.speed / 1.4) : 0) - G.amp) * (1 - Math.exp(-dt * 6))
    G.t += dt
    // keep a wide enough sideways view on tall phone screens
    const fov = THREE.MathUtils.clamp((2 * Math.atan(Math.tan((80 * Math.PI) / 360) / camera.aspect) * 180) / Math.PI, 62, 100)
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const ph = bob.current
    const a = prefersReducedMotion ? 0 : G.amp
    const breathe = prefersReducedMotion ? 0 : Math.sin(G.t * 1.6) * 0.004 * (1 - a)
    const sway = Math.sin(ph) * 0.014 * a
    camera.position.set(P.x + Math.cos(P.yaw) * sway, EYE - Math.abs(Math.cos(ph)) * 0.03 * a + 0.015 * a + breathe, P.z - Math.sin(P.yaw) * sway)
    camera.rotation.set(P.pitch + breathe * 0.3 + Math.sin(ph * 2) * 0.004 * a, P.yaw, Math.sin(ph) * 0.006 * a, 'YXZ')

    const r = roomAt(layout, P.x, P.z)
    if (r.id !== lastRoom.current) {
      lastRoom.current = r.id
      onRoom(r.id)
    }
    const dot = mapDot.current
    if (dot) dot.setAttribute('transform', `translate(${P.x} ${P.z}) rotate(${(-P.yaw * 180) / Math.PI})`)
  })
  return null
}

/* the label for whatever is under the mouse, and the pointer cursor over clickable things */
function HoverLabel({ bus, lights, open, stage }) {
  const hover = useSyncExternalStore(bus.sub, bus.get, bus.get)
  useEffect(() => {
    if (stage.current) stage.current.style.cursor = hover ? 'pointer' : 'grab'
  }, [hover, stage])
  const text = hover ? hover.label(hover.state ? lights[hover.state] !== false : !!open[hover.id]) : null
  return (
    <p className={`viz__hover ${hover ? 'is-on' : ''}`} aria-live="polite">
      {text || ' '}
    </p>
  )
}

/* ---------- the viewer ---------- */

export default function Interior({ type, title, subtitle, onClose, theme, floor = 8 }) {
  const layout = useMemo(() => layoutFor(type), [type])
  const [open, setOpen] = useState({})
  // hover lives outside React state: moving the mouse over things updates only the label and
  // cursor, never re-renders the 3D scene
  const hoverBus = useMemo(() => {
    let v = null
    let t
    const subs = new Set()
    const apply = (x) => {
      if (x === v) return
      v = x
      subs.forEach((f) => f())
    }
    return {
      get: () => v,
      sub: (f) => (subs.add(f), () => subs.delete(f)),
      set: (next) => {
        const n = typeof next === 'function' ? next(v) : next
        clearTimeout(t)
        if (n == null) t = setTimeout(() => apply(null), 220)
        else apply(n)
      },
    }
  }, [])
  const setHover = hoverBus.set
  const stage = useRef()
  const [room, setRoom] = useState(null)
  const [help, setHelp] = useState(true)
  const [finish, setFinish] = useState(DEFAULT_FINISH)
  const [lights, setLights] = useState({})
  const [night, setNight] = useState(true)
  const [panel, setPanel] = useState(null) // 'paint' | 'lights' | null
  const [hd, setHd] = useState(false) // soft contact shadows (ambient occlusion); off by default for speed
  const [dpr, setDpr] = useState(1)
  const declined = useRef(false)
  const shadowUntil = useRef(0)
  const input = useRef({})
  const nav = useRef(null)
  if (!nav.current) nav.current = { x: layout.start.p[0], z: layout.start.p[1], yaw: layout.start.yaw, pitch: -0.05, path: [], finalYaw: null }
  const drag = useRef(null)
  const mapDot = useRef()
  const closeBtn = useRef()
  const coarse = useCoarsePointer()

  const nWin = layout.windows.length
  const keysOf = useCallback(
    (kind) => [...Array.from({ length: nWin }, (_, i) => `${kind}-${i}`), ...(kind === 'cur' && layout.balcony ? ['cur-bal'] : [])],
    [nWin, layout.balcony]
  )
  const screens = keysOf('cur').every((k) => open[k])
  const windowsOpen = Array.from({ length: nWin }, (_, i) => open[`win-${i}`]).every(Boolean)
  const setAll = useCallback(
    (kind, v) => setOpen((o) => keysOf(kind).reduce((m, k) => ({ ...m, [k]: v }), { ...o })),
    [keysOf],
  )
  const pulse = useCallback(() => {
    shadowUntil.current = performance.now() + 1600
  }, [])
  const toggleLight = useCallback((id) => setLights((l) => ({ ...l, [id]: l[id] === false })), [])
  const ctx = useMemo(
    () => ({
      open,
      setHover,
      finish,
      lights,
      night,
      pulse,
      toggleLight,
      toggle: (id) => {
        setOpen((o) => ({ ...o, [id]: !o[id] }))
        setHelp(false)
        pulse()
      },
    }),
    [open, finish, lights, night, pulse, toggleLight]
  )
  const items = useMemo(() => layout.items.map((it) => (it.k === 'bed' ? { ...it, room: paintRoomAt(layout, it.at[0], it.at[1]) } : it)), [layout])


  const walkTo = (target, toRoom, finalYaw) => {
    const P = nav.current
    const from = roomAt(layout, P.x, P.z)
    const to = toRoom || roomAt(layout, target[0], target[1])
    // open any doors on the way
    const doors = [from.door, to.door].filter(Boolean)
    if (doors.length) setOpen((o) => doors.reduce((m, d) => ({ ...m, [d]: true }), { ...o }))
    pulse()
    P.path = from.id === to.id ? [target] : route(from, to, target)
    P.finalYaw = finalYaw ?? null
    P.lookLock = false
    setHelp(false)
  }
  const goRoom = (r) => walkTo(r.spot, r, r.yaw)

  useEffect(() => {
    const prev = document.activeElement
    closeBtn.current?.focus()
    const down = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(e.code)) {
        if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
        e.preventDefault()
        input.current[e.code] = true
        setHelp(false)
      }
    }
    const up = (e) => {
      input.current[e.code] = false
    }
    const blur = () => (input.current = {})
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      prev?.focus?.()
    }
  }, [onClose])

  /* drag anywhere on the 3D view to look around */
  const onPointerDown = (e) => {
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const P = nav.current
    const sens = e.pointerType === 'touch' ? 0.006 : 0.0045
    P.yaw += (e.clientX - d.x) * sens
    P.pitch = THREE.MathUtils.clamp(P.pitch + (e.clientY - d.y) * sens * 0.8, -1.2, 1.2)
    P.finalYaw = null
    P.lookLock = true
    d.x = e.clientX
    d.y = e.clientY
  }
  const onPointerUp = (e) => {
    if (drag.current?.id === e.pointerId) drag.current = null
  }

  const onFloor = (e) => {
    if (e.delta > 6) return
    if (e.intersections[0]?.object !== e.object) return
    e.stopPropagation()
    walkTo([e.point.x, e.point.z])
  }

  const held = useRef({})
  const press = (key) => {
    held.current[key] = performance.now()
    input.current[key] = true
    nav.current.path = []
    setHelp(false)
  }
  // a quick tap still moves a full step (about 60 cm, or a 35° turn)
  const release = (key) => {
    const t0 = held.current[key]
    if (t0 == null) return
    held.current[key] = null
    const left = Math.max(0, 320 - (performance.now() - t0))
    setTimeout(() => {
      if (held.current[key] == null) input.current[key] = false
    }, left)
  }
  const pad = (key, label) => ({
    'aria-label': label,
    title: label,
    onPointerDown: (e) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      press(key)
    },
    onPointerUp: () => release(key),
    onPointerCancel: () => release(key),
    onLostPointerCapture: () => release(key),
    onKeyDown: (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
        e.preventDefault()
        press(key)
      }
    },
    onKeyUp: (e) => {
      if (e.key === 'Enter' || e.key === ' ') release(key)
    },
    onContextMenu: (e) => e.preventDefault(),
  })

  const cur = layout.rooms.find((r) => r.id === room)
  const paintRoom = cur ? (cur.nook ? layout.rooms.find((r) => r.id === 'living') : cur) : layout.rooms.find((r) => r.id === 'living')
  const mapTop = Math.min(0, ...layout.rooms.map((r) => r.rect[1]))
  const places = [...layout.rooms.filter((r) => r.id === 'living'), ...layout.rooms.filter((r) => r.id !== 'hall' && r.id !== 'living')]

  return (
    <div className="viz" role="dialog" aria-modal="true" aria-labelledby="viz-title" data-theme-scene={theme}>
      <div className="viz__bar">
        <div className="viz__heading">
          <p className="viz__eyebrow">Visualize V2</p>
          <h2 id="viz-title" className="viz__title">
            {title}
          </h2>
          {subtitle && <p className="viz__sub">{subtitle}</p>}
        </div>
        <button ref={closeBtn} className="btn btn--sm btn--line viz__close" onClick={onClose}>
          Close <span aria-hidden="true">✕</span>
        </button>
      </div>

      <div
        className="viz__stage"
        data-night={night ? '' : undefined}
        ref={stage}
        style={{ cursor: 'grab' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <Canvas
          className="viz__canvas"
          dpr={dpr}
          shadows="percentage"
          camera={{ fov: 70, near: 0.05, far: 1000 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          onPointerMissed={() => setHover(null)}
        >
          <color attach="background" args={[night ? '#1b2f7a' : '#5d9fdc']} />
          <fog attach="fog" args={[night ? '#3b3d75' : '#b9c8d4', 60, 270]} />
          <Backdrop layout={layout} night={night} floor={floor} />
          {/* soft studio reflections for marble, steel and glossy cabinets */}
          <Environment resolution={64} frames={1}>
            <Lightformer form="rect" intensity={2} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
            <Lightformer form="rect" intensity={1.2} position={[0, 1.5, -6]} scale={[10, 2, 1]} />
            <Lightformer form="rect" intensity={0.8} position={[6, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} />
          </Environment>
          <Ctx.Provider value={ctx}>
            <RoomLights layout={layout} cur={cur} />
            <ShadowPump until={shadowUntil} />
            <Shell layout={layout} onFloor={onFloor} />
            {items.map((it, i) => (
              <Place key={i} at={it.at} rot={it.rot}>
                {KINDS[it.k](it)}
              </Place>
            ))}
            <Walker layout={layout} input={input} nav={nav} onRoom={setRoom} mapDot={mapDot} />
          </Ctx.Provider>
          {/* ambient occlusion: soft contact shadows where furniture meets walls and floor */}
          {/* sharper picture on fast screens, and back to basics if frames drop */}
          <PerformanceMonitor
            bounds={() => [30, 55]}
            flipflops={3}
            onIncline={() => !declined.current && setDpr(Math.min(1.5, window.devicePixelRatio || 1))}
            onDecline={() => {
              declined.current = true
              setDpr(1)
              setHd(false)
            }}
          />
          {/* no bloom: on real graphics cards the thin bright cove lines made the glow shimmer
              like a flickering tube light whenever the view moved */}
          {hd && (
            <EffectComposer multisampling={0} enableNormalPass={false}>
              <N8AO halfRes aoRadius={0.45} distanceFalloff={0.6} intensity={2.5} quality="performance" />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          )}
        </Canvas>

        <HoverLabel bus={hoverBus} lights={lights} open={open} stage={stage} />
        {cur && <p className="viz__room">{cur.name}</p>}

        {help && (
          <div className="viz__help" onPointerDown={(e) => e.stopPropagation()}>
            <p>
              <b>Walk around inside.</b> Use the arrow buttons to walk and turn: tap for one step, hold to keep going. You can also drag to look around.
            </p>
            <p>Click doors, wardrobes, cabinets, the fridge, windows, window screens or the TV to open them or switch them on.</p>
            <button className="link" onClick={() => setHelp(false)}>
              Got it
            </button>
          </div>
        )}

        {/* mini plan: tap a room to walk there */}
        <svg className="viz__map" onPointerDown={(e) => e.stopPropagation()} viewBox={`-0.3 ${mapTop - 0.3} ${layout.W + 0.6} ${layout.D - mapTop + 0.6}`} aria-hidden="true">
          {layout.rooms.map((r) => {
            const [x0, z0, x1, z1] = r.rect
            if (r.nook) return null
            return (
              <g key={r.id} className={`viz__maproom ${room === r.id ? 'is-here' : ''}`} onClick={() => goRoom(r)}>
                <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} />
                {r.id !== 'hall' && (
                  <text x={(x0 + x1) / 2} y={(z0 + z1) / 2} textAnchor="middle" dominantBaseline="middle">
                    {r.name.replace(' & dining', '').replace('Bedroom ', 'Bed ').replace('Master bedroom', 'Master')}
                  </text>
                )}
              </g>
            )
          })}
          <g ref={mapDot}>
            <path d="M0 0 L-0.55 -0.9 A1 1 0 0 1 0.55 -0.9 Z" className="viz__cone" />
            <circle r="0.2" className="viz__dot" />
          </g>
        </svg>

        {/* colours and lights */}
        <div className="viz__tools" onPointerDown={(e) => e.stopPropagation()}>
          <button className="viz__tool" aria-pressed={panel === 'paint'} onClick={() => setPanel((p) => (p === 'paint' ? null : 'paint'))}>
            <span aria-hidden="true">🎨</span> <span className="viz__tooltext">Colours</span>
          </button>
          <button className="viz__tool" aria-pressed={panel === 'lights'} onClick={() => setPanel((p) => (p === 'lights' ? null : 'lights'))}>
            <span aria-hidden="true">💡</span> <span className="viz__tooltext">Lights</span>
          </button>
          <button className="viz__tool" aria-pressed={screens} title="Draw or open the curtains on every window and the balcony door" onClick={() => setAll('cur', !screens)}>
            <span aria-hidden="true">🪟</span> <span className="viz__tooltext">{screens ? 'Uncover' : 'Cover'} screens</span>
          </button>
          <button className="viz__tool" aria-pressed={windowsOpen} title="Open or close every window" onClick={() => setAll('win', !windowsOpen)}>
            <span aria-hidden="true">🌬️</span> <span className="viz__tooltext">{windowsOpen ? 'Close' : 'Open'} windows</span>
          </button>
          <button className="viz__tool" aria-pressed={hd} title="Softer, more realistic shadows. Turn off if it feels slow." onClick={() => setHd((v) => !v)}>
            <span aria-hidden="true">✨</span> <span className="viz__tooltext">HD</span>
          </button>
        </div>
        {panel === 'paint' && <PaintPanel finish={finish} setFinish={setFinish} room={paintRoom} hasBed={items.some((it) => it.k === 'bed' && it.room === paintRoom.id)} onClose={() => setPanel(null)} />}
        {panel === 'lights' && (
          <LightsPanel rooms={places.map((r) => (r.nook ? null : r)).filter(Boolean).concat(layout.rooms.filter((r) => r.id === 'hall'))} lights={lights} setLights={setLights} toggleLight={toggleLight} night={night} setNight={setNight} current={paintRoom.id} onClose={() => setPanel(null)} />
        )}

        {!(coarse && panel) && (
          <div className="viz__pad" role="group" aria-label="Move" onPointerDown={(e) => e.stopPropagation()}>
            <button className="viz__arrow viz__arrow--f" {...pad('padF', 'Walk forward')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l7 8h-4.5v8h-5v-8H5z" /></svg>
            </button>
            <button className="viz__arrow viz__arrow--l" {...pad('padL', 'Turn left')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5L3 10l6 5v-3.2c4.2 0 7.2 1.4 9 4.7-.6-5.1-3.6-8.6-9-9.3z" /></svg>
            </button>
            <button className="viz__arrow viz__arrow--b" {...pad('padB', 'Step back')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20l-7-8h4.5V4h5v8H19z" /></svg>
            </button>
            <button className="viz__arrow viz__arrow--r" {...pad('padR', 'Turn right')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l6 5-6 5v-3.2c-4.2 0-7.2 1.4-9 4.7.6-5.1 3.6-8.6 9-9.3z" /></svg>
            </button>
          </div>
        )}
      </div>

      <nav className="viz__rooms" aria-label="Go to a room">
        {places.map((r) => (
          <button key={r.id} className="viz__chip" aria-pressed={room === r.id} onClick={() => goRoom(r)}>
            {r.name}
          </button>
        ))}
      </nav>
    </div>
  )
}

/* ---------- panels ---------- */

function Swatches({ label, list, value, onPick }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {list.map(([c, name, wood]) => (
        <button
          key={c}
          role="radio"
          aria-checked={value?.toLowerCase() === c.toLowerCase()}
          aria-label={name}
          title={name}
          className={`swatch ${wood ? 'is-wood' : ''}`}
          style={{ '--c': c }}
          onClick={() => onPick(c, wood)}
        />
      ))}
      <label className="swatch swatch--custom" title="Pick any colour">
        <input type="color" aria-label={`${label}: pick any colour`} value={value || '#ffffff'} onChange={(e) => onPick(e.target.value, false)} />
        <span aria-hidden="true">+</span>
      </label>
    </div>
  )
}

function PaintPanel({ finish, setFinish, room, hasBed, onClose }) {
  const [scope, setScope] = useState('room')
  const wall = finish.walls[room.id] || finish.wallAll
  const setWall = (c) =>
    setFinish((f) => (scope === 'room' ? { ...f, walls: { ...f.walls, [room.id]: c } } : { ...f, wallAll: c, walls: {} }))
  return (
    <section className="viz__panel" aria-label="Colours" onPointerDown={(e) => e.stopPropagation()}>
      <div className="viz__panelhead">
        <h3>Choose your colours</h3>
        <button className="icon-btn" aria-label="Close colours" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="viz__group">
        <p className="viz__label">Wall paint</p>
        <div className="seg seg--sm" role="radiogroup" aria-label="Paint which walls">
          <label className="seg__opt">
            <input type="radio" name="scope" checked={scope === 'room'} onChange={() => setScope('room')} />
            <span>{room.name}</span>
          </label>
          <label className="seg__opt">
            <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
            <span>Whole home</span>
          </label>
        </div>
        <Swatches label="Wall paint" list={WALL_SWATCHES} value={scope === 'room' ? wall : finish.wallAll} onPick={setWall} />
      </div>
      <div className="viz__group">
        <p className="viz__label">Sofa</p>
        <Swatches label="Sofa fabric" list={SOFA_SWATCHES} value={finish.sofa} onPick={(c) => setFinish((f) => ({ ...f, sofa: c }))} />
      </div>
      <div className="viz__group">
        <p className="viz__label">Bed cover{hasBed ? `, ${room.name.toLowerCase()}` : ''}</p>
        {hasBed ? (
          <Swatches label="Bed cover" list={BED_SWATCHES} value={finish.bed[room.id]} onPick={(c) => setFinish((f) => ({ ...f, bed: { ...f.bed, [room.id]: c } }))} />
        ) : (
          <p className="viz__note">Walk into a bedroom to change its bed cover.</p>
        )}
      </div>
      <div className="viz__group">
        <p className="viz__label">Wardrobes and kitchen cabinets</p>
        <Swatches label="Cabinet finish" list={CABINET_SWATCHES} value={finish.cabinet.c} onPick={(c, wood) => setFinish((f) => ({ ...f, cabinet: { c, grain: !!wood } }))} />
      </div>
      <div className="viz__group">
        <p className="viz__label">Floor</p>
        <div className="viz__floors" role="radiogroup" aria-label="Floor">
          {FLOOR_OPTIONS.map(([id, name]) => (
            <button key={id} role="radio" aria-checked={finish.floor === id} className="viz__chip viz__chip--sm" onClick={() => setFinish((f) => ({ ...f, floor: id }))}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <button className="link" onClick={() => setFinish(DEFAULT_FINISH)}>
        Reset to the original colours
      </button>
    </section>
  )
}

function LightsPanel({ rooms, lights, setLights, toggleLight, night, setNight, current, onClose }) {
  const allOn = rooms.every((r) => lights[r.id] !== false)
  return (
    <section className="viz__panel viz__panel--lights" aria-label="Lights" onPointerDown={(e) => e.stopPropagation()}>
      <div className="viz__panelhead">
        <h3>Lights</h3>
        <button className="icon-btn" aria-label="Close lights" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="seg seg--sm" role="radiogroup" aria-label="Time of day">
        <label className="seg__opt">
          <input type="radio" name="tod" checked={!night} onChange={() => setNight(false)} />
          <span>☀ Day</span>
        </label>
        <label className="seg__opt">
          <input type="radio" name="tod" checked={night} onChange={() => setNight(true)} />
          <span>☾ Evening</span>
        </label>
      </div>
      <ul className="switches">
        {rooms.map((r) => {
          const on = lights[r.id] !== false
          return (
            <li key={r.id} className={r.id === current ? 'is-here' : ''}>
              <span>{r.name}</span>
              <button className="switch" role="switch" aria-checked={on} aria-label={`${r.name} light`} onClick={() => toggleLight(r.id)}>
                <span className="switch__knob" />
              </button>
            </li>
          )
        })}
      </ul>
      <button className="btn btn--sm btn--line" onClick={() => setLights(Object.fromEntries(rooms.map((r) => [r.id, !allOn])))}>
        {allOn ? 'Turn all lights off' : 'Turn all lights on'}
      </button>
      <p className="viz__note">You can also click a ceiling light to switch it.</p>
    </section>
  )
}

function useCoarsePointer() {
  const [c, setC] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(pointer: coarse)')
    setC(m.matches)
    const on = () => setC(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return c
}
