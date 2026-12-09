'use client'

import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/*
  The tower's outside, in the style of an evening brochure shot: floor-to-ceiling glass glowing
  warm from the flats inside, balconies with glass railings framed by tall beige stone pilasters,
  thin warm LED lines running up the pilasters, and a lit crown at the top.

  Each flat's balcony carries a light strip in its availability colour, so the tower still reads
  as a map of what's available. One floor's facade is built once and merged into a few
  geometries (one per material), then reused by all 18 floors, so it stays cheap to draw.

  Units: the floor plate is 6 × 3.5 (x −3…3, z −1.75…1.75); floor to floor is 0.46.
*/

const X = 3
const Z = 1.75
const FH = 0.46
const Y0 = 0.03 // top of the slab
const Y1 = 0.43 // underside of the next slab
const P = 0.14 // pilaster width
const BD = 0.3 // balcony depth
const FIN = BD + 0.05 // how far the pilasters stand out

export function boxGeo(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  return g
}

/* a box on one face: u runs along the face, v is height, d is distance out from the plate edge */
function onFace(face, u0, u1, v0, v1, d0, d1) {
  switch (face) {
    case 'S':
      return boxGeo(u0, u1, v0, v1, Z + d0, Z + d1)
    case 'N':
      return boxGeo(u0, u1, v0, v1, -Z - d1, -Z - d0)
    case 'E':
      return boxGeo(X + d0, X + d1, v0, v1, u0, u1)
    default:
      return boxGeo(-X - d1, -X - d0, v0, v1, u0, u1)
  }
}

/* texture coordinates in world units, so a pattern keeps its size on every piece */
export function worldUV(g, size) {
  const p = g.attributes.position
  const n = g.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    let u
    let v
    if (ay > 0.5) [u, v] = [p.getX(i), p.getZ(i)]
    else if (ax > 0.5) [u, v] = [p.getZ(i), p.getY(i)]
    else [u, v] = [p.getX(i), p.getY(i)]
    uv[i * 2] = u / size
    uv[i * 2 + 1] = v / size
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

export function merge(list, uvSize) {
  const g = mergeGeometries(list)
  list.forEach((x) => x.dispose())
  return uvSize ? worldUV(g, uvSize) : g
}

/* which flat owns each stretch of each face, and what sits between them */
const FACES = {
  S: { L: X, spans: [['C', -X + P, -0.75], ['D', 0.75, X - P]], mid: [-0.75, 0.75], balcony: true },
  E: { L: Z, spans: [['B', -Z + P, -0.25], ['D', 0.25, Z - P]], mid: [-0.25, 0.25], balcony: true },
  N: { L: X, spans: [['A', -X + P, -P / 2], ['B', P / 2, X - P]], mid: [-P / 2, P / 2], balcony: false },
  W: { L: Z, spans: [['A', -Z + P, -0.25], ['C', 0.25, Z - P]], mid: [-0.25, 0.25], balcony: false },
}

function pilasters(out, face, f, y0, y1, depth, lights) {
  const { L, mid } = f
  // corners run past the plate edge so the two faces meet in a solid corner
  const pieces = [
    [-L - (face === 'S' || face === 'N' ? depth : 0), -L + P],
    [mid[0], mid[1]],
    [L - P, L + (face === 'S' || face === 'N' ? depth : 0)],
  ]
  pieces.forEach(([a, b], i) => {
    out.stone.push(onFace(face, a, b, y0, y1, -0.02, depth))
    if (!lights) return
    // thin warm LED lines down the front edges of each pilaster
    const front = i === 1 ? [a + 0.025, b - 0.025] : i === 0 ? [-L + P - 0.025] : [L - P + 0.025]
    front.forEach((u) => out.led.push(onFace(face, u - 0.006, u + 0.006, y0, y1, depth, depth + 0.006)))
  })
}

let cached = null
export function facadeGeometry() {
  if (cached) return cached
  const out = { stone: [], white: [], dark: [], rail: [], led: [], plant: [], glass: { A: [], B: [], C: [], D: [] }, strip: { A: [], B: [], C: [], D: [] } }

  Object.entries(FACES).forEach(([face, f]) => {
    const seen = face === 'S' || face === 'E'
    pilasters(out, face, f, -0.03, FH - 0.03, seen ? FIN : 0.08, seen)
    // the slab edge
    out.white.push(onFace(face, -f.L, f.L, -0.03, 0.035, 0, 0.03))
    f.spans.forEach(([unit, a, b]) => {
      // floor-to-ceiling glass with slim dark mullions
      out.glass[unit].push(onFace(face, a, b, Y0, Y1, 0, 0.01))
      const n = Math.max(1, Math.round((b - a) / 0.42))
      for (let i = 1; i < n; i++) {
        const u = a + ((b - a) * i) / n
        out.dark.push(onFace(face, u - 0.007, u + 0.007, Y0, Y1, 0.005, 0.018))
      }
      out.dark.push(onFace(face, a, b, Y1 - 0.025, Y1, 0.005, 0.018))
      if (!f.balcony) return
      // balcony: slab, glass railing with a dark top rail, a status light strip on the slab edge
      out.white.push(onFace(face, a, b, -0.03, 0.035, 0, BD))
      out.rail.push(onFace(face, a, b, 0.035, 0.165, BD - 0.016, BD - 0.006))
      out.dark.push(onFace(face, a, b, 0.165, 0.177, BD - 0.02, BD - 0.002))
      out.strip[unit].push(onFace(face, a, b, -0.022, 0.022, BD, BD + 0.008))
      // a potted plant in one corner of the balcony
      const u = unit === 'D' || unit === 'B' ? b - 0.12 : a + 0.12
      const pot = onFace(face, u - 0.04, u + 0.04, 0.035, 0.09, BD - 0.12, BD - 0.04)
      out.dark.push(pot)
      out.plant.push(new THREE.IcosahedronGeometry(0.07, 0).translate(...centreOf(onFace(face, u, u, 0.14, 0.14, BD - 0.08, BD - 0.08))))
    })
    // the core: a stone panel between the flats
    if (face === 'S') out.stone.push(onFace(face, f.mid[0], f.mid[1], -0.03, FH - 0.03, -0.02, 0.06))
  })

  cached = {
    stone: merge(out.stone),
    white: merge(out.white),
    dark: merge(out.dark),
    rail: merge(out.rail),
    led: merge(out.led),
    plant: merge(out.plant),
    glass: Object.fromEntries(Object.entries(out.glass).map(([k, v]) => [k, merge(v)])),
    strip: Object.fromEntries(Object.entries(out.strip).filter(([, v]) => v.length).map(([k, v]) => [k, merge(v)])),
  }
  return cached
}

function centreOf(g) {
  g.computeBoundingBox()
  const c = new THREE.Vector3()
  g.boundingBox.getCenter(c)
  g.dispose()
  return [c.x, c.y, c.z]
}

/* shared materials for the facade, per theme */
export function useFacadeMaterials(theme) {
  return useMemo(() => {
    const dark = theme === 'dark'
    return {
      stone: new THREE.MeshStandardMaterial({ color: dark ? '#d2c4ae' : '#d6c8b2', roughness: 0.7 }),
      white: new THREE.MeshStandardMaterial({ color: dark ? '#dcd7cf' : '#eeebe4', roughness: 0.6 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2a2725', roughness: 0.4, metalness: 0.6 }),
      rail: new THREE.MeshStandardMaterial({ color: '#cfe6ee', transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }),
      led: new THREE.MeshBasicMaterial({ color: '#ffd8a0', toneMapped: false }),
      plant: new THREE.MeshStandardMaterial({ color: '#4f8a46', roughness: 0.9, flatShading: true }),
      lobby: new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.15, metalness: 0.3, emissive: '#ffc27a', emissiveIntensity: dark ? 1.1 : 0.9 }),
    }
  }, [theme])
}

/* the double-height lobby: warm glass between the pilasters, an entrance canopy */
export function groundFloorGeometry(base) {
  const out = { stone: [], white: [], dark: [], led: [], lobby: [] }
  const top = base - 0.03
  Object.entries(FACES).forEach(([face, f]) => {
    const seen = face === 'S' || face === 'E'
    pilasters(out, face, f, 0, top, seen ? FIN : 0.08, seen)
    out.lobby.push(onFace(face, -f.L, f.L, 0, top - 0.06, -0.02, 0))
    out.white.push(onFace(face, -f.L, f.L, top - 0.06, top, 0, 0.04))
    for (let u = -f.L + 0.35; u < f.L - 0.2; u += 0.35) out.dark.push(onFace(face, u - 0.008, u + 0.008, 0, top - 0.06, 0, 0.012))
  })
  // entrance canopy on the south side, lit from below
  out.white.push(onFace('S', -1.0, 1.0, top - 0.2, top - 0.16, 0, 0.8))
  out.led.push(onFace('S', -0.95, 0.95, top - 0.205, top - 0.2, 0.74, 0.78))
  out.dark.push(onFace('S', -0.95, -0.91, 0, top - 0.2, 0.72, 0.76), onFace('S', 0.91, 0.95, 0, top - 0.2, 0.72, 0.76))
  return {
    stone: merge(out.stone),
    white: merge(out.white),
    dark: merge(out.dark),
    led: merge(out.led),
    lobby: merge(out.lobby),
  }
}

/* the crown: pilasters run up past the roof to carry a thin overhanging frame with a light line */
export function crownGeometry() {
  const out = { stone: [], white: [], led: [] }
  const h = 0.36
  Object.entries(FACES).forEach(([face, f]) => {
    const seen = face === 'S' || face === 'E'
    pilasters(out, face, f, 0, h, seen ? FIN : 0.08, seen)
    out.stone.push(onFace(face, -f.L, f.L, 0, 0.1, 0, 0.04))
    out.white.push(onFace(face, -f.L - FIN, f.L + FIN, h, h + 0.04, -0.25, FIN + 0.04))
    if (seen) out.led.push(onFace(face, -f.L - FIN, f.L + FIN, h - 0.006, h, FIN + 0.0, FIN + 0.03))
  })
  return { stone: merge(out.stone), white: merge(out.white), led: merge(out.led) }
}

export const FACADE = { X, Z }
