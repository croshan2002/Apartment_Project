'use client'

import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { stone } from './textures'

/*
  The tower's outside: brown stone cladding with punched windows and white sills, a white-framed
  glass bay wrapping the south-east corner with wood louvers, and glass-railed balconies on the
  east side. One floor's facade is built once and merged into a handful of geometries (one per
  material), then reused by every floor, so 18 floors stay cheap to draw.

  Units: the floor plate is 6 × 3.5 (x −3…3, z −1.75…1.75); walls run from the top of one slab
  (y 0.03) to the underside of the next (y 0.43).
*/

const X = 3
const Z = 1.75
const Y0 = 0.03
const Y1 = 0.43
const WIN0 = 0.1
const WIN1 = 0.38

function boxGeo(x0, x1, y0, y1, z0, z1) {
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

/* texture coordinates in world units, so stone panels keep their size on every piece */
function worldUV(g, size) {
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

/* a stone wall from u=a to u=b with windows (centres, width) punched through it */
function punched(out, face, unit, a, b, centres, w) {
  let cur = a
  centres.forEach((c) => {
    const l = c - w / 2
    const r = c + w / 2
    out.stone.push(onFace(face, cur, l, Y0, Y1, 0, 0.07))
    out.stone.push(onFace(face, l, r, Y0, WIN0, 0, 0.07))
    out.stone.push(onFace(face, l, r, WIN1, Y1, 0, 0.07))
    out.glass[unit].push(onFace(face, l, r, WIN0, WIN1, 0.02, 0.03))
    out.dark.push(onFace(face, c - 0.006, c + 0.006, WIN0, WIN1, 0.02, 0.04))
    out.white.push(onFace(face, l - 0.03, r + 0.03, WIN0 - 0.016, WIN0, 0, 0.1))
    cur = r
  })
  out.stone.push(onFace(face, cur, b, Y0, Y1, 0, 0.07))
}

let cached = null
export function facadeGeometry() {
  if (cached) return cached
  const out = { stone: [], white: [], wood: [], rail: [], dark: [], glass: { A: [], B: [], C: [], D: [] } }

  // south: unit C punched, the core with a stair slit; unit D is the glass corner bay
  punched(out, 'S', 'C', -X - 0.07, -0.75, [-2.35, -1.45], 0.5)
  punched(out, 'S', 'C', -0.75, 0.72, [0], 0.14)
  // north
  punched(out, 'N', 'A', -X - 0.07, -0.75, [-2.35, -1.45], 0.5)
  punched(out, 'N', 'A', -0.75, 0.75, [0], 0.14)
  punched(out, 'N', 'B', 0.75, X + 0.07, [1.45, 2.35], 0.5)
  // west
  punched(out, 'W', 'A', -Z - 0.07, -0.25, [-1.3, -0.7], 0.4)
  out.stone.push(onFace('W', -0.25, 0.25, Y0, Y1, 0, 0.07))
  punched(out, 'W', 'C', 0.25, Z + 0.07, [0.7, 1.3], 0.4)

  // east: unit B's balcony with a glass railing between stone fins
  out.white.push(boxGeo(X, X + 0.34, Y0, Y0 + 0.03, -1.7, -0.3))
  out.rail.push(boxGeo(X + 0.315, X + 0.33, Y0 + 0.03, 0.17, -1.68, -0.32))
  out.white.push(boxGeo(X + 0.31, X + 0.34, 0.17, 0.178, -1.68, -0.32))
  out.stone.push(boxGeo(X, X + 0.34, Y0, Y1, -Z - 0.07, -1.68))
  out.stone.push(boxGeo(X, X + 0.34, Y0, Y1, -0.32, -0.25))
  out.glass.B.push(boxGeo(X, X + 0.012, 0.06, 0.4, -1.65, -0.35))
  ;[-1.2, -0.8].forEach((z) => out.dark.push(boxGeo(X + 0.012, X + 0.02, 0.06, 0.4, z - 0.006, z + 0.006)))
  out.stone.push(boxGeo(X, X + 0.05, 0.4, Y1, -1.68, -0.32))
  out.stone.push(onFace('E', -0.25, 0.22, Y0, Y1, 0, 0.07))

  // the south-east glass bay, framed in white
  const BX = X + 0.22 // east face of the bay
  const BZ = Z + 0.22 // south face of the bay
  out.white.push(boxGeo(0.72, BX + 0.04, Y0, Y0 + 0.035, Z, BZ + 0.04))
  out.white.push(boxGeo(X, BX + 0.04, Y0, Y0 + 0.035, 0.22, Z))
  out.white.push(boxGeo(0.72, 0.9, Y0, Y1, Z, BZ + 0.04)) // west fin
  out.white.push(boxGeo(X, BX + 0.04, Y0, Y1, 0.22, 0.3)) // north fin
  out.glass.D.push(boxGeo(0.9, BX, Y0 + 0.035, Y1, BZ - 0.02, BZ))
  out.glass.D.push(boxGeo(BX - 0.02, BX, Y0 + 0.035, Y1, 0.3, BZ))
  for (let x = 1.4; x < BX - 0.1; x += 0.46) out.dark.push(boxGeo(x - 0.008, x + 0.008, Y0 + 0.035, Y1, BZ, BZ + 0.012))
  for (let z = 0.75; z < BZ - 0.1; z += 0.46) out.dark.push(boxGeo(BX, BX + 0.012, Y0 + 0.035, Y1, z - 0.008, z + 0.008))
  out.dark.push(boxGeo(BX - 0.02, BX + 0.012, Y0 + 0.035, Y1, BZ - 0.02, BZ + 0.012)) // corner post
  // vertical wood louvers screening the west end of the bay
  for (let x = 0.95; x < 1.34; x += 0.055) out.wood.push(boxGeo(x, x + 0.016, Y0 + 0.035, Y1, BZ + 0.005, BZ + 0.05))

  const merge = (list, uvSize) => {
    const g = mergeGeometries(list)
    list.forEach((x) => x.dispose())
    return uvSize ? worldUV(g, uvSize) : g
  }
  cached = {
    stone: merge(out.stone, 2.4),
    white: merge(out.white),
    wood: merge(out.wood),
    rail: merge(out.rail),
    dark: merge(out.dark),
    glass: Object.fromEntries(Object.entries(out.glass).map(([k, v]) => [k, merge(v)])),
  }
  return cached
}

/* shared materials for the facade, per theme */
export function useFacadeMaterials(theme) {
  return useMemo(() => {
    const dark = theme === 'dark'
    const map = stone()
    return {
      stone: new THREE.MeshStandardMaterial({ map, color: dark ? '#8d8580' : '#ffffff', roughness: 0.85 }),
      white: new THREE.MeshStandardMaterial({ color: dark ? '#c4c6c9' : '#f4f2ed', roughness: 0.55 }),
      wood: new THREE.MeshStandardMaterial({ color: dark ? '#7a5636' : '#a0703f', roughness: 0.7 }),
      rail: new THREE.MeshStandardMaterial({ color: '#bfe3e6', transparent: true, opacity: 0.4, roughness: 0.05, depthWrite: false }),
      dark: new THREE.MeshStandardMaterial({ color: '#2b2f34', roughness: 0.4, metalness: 0.6 }),
    }
  }, [theme])
}

/* the stone ground floor with shopfronts, a canopy, the rooftop crown and some street trees */
export function groundFloorGeometry(base) {
  const out = { stone: [], white: [], dark: [], glassShop: [] }
  const top = base - 0.03
  out.stone.push(boxGeo(-X - 0.07, X + 0.07, 0, top, -Z - 0.07, Z + 0.07))
  // shopfronts on the south and east faces, between stone piers
  const shops = (face, a, b, n) => {
    const w = (b - a) / n
    for (let i = 0; i < n; i++) {
      const l = a + i * w + 0.07
      const r = a + (i + 1) * w - 0.07
      out.glassShop.push(onFace(face, l, r, 0.02, top - 0.16, 0.07, 0.085))
      out.dark.push(onFace(face, l, r, top - 0.16, top - 0.13, 0.07, 0.09))
    }
  }
  shops('S', -X, X, 6)
  shops('E', -Z, Z, 3)
  // canopy
  out.white.push(boxGeo(-X - 0.07, X + 0.07, top - 0.12, top - 0.09, Z + 0.07, Z + 0.45))
  out.white.push(boxGeo(X + 0.07, X + 0.45, top - 0.12, top - 0.09, -Z - 0.07, Z + 0.45))
  const merge = (list, uv) => {
    const g = mergeGeometries(list)
    list.forEach((x) => x.dispose())
    return uv ? worldUV(g, uv) : g
  }
  return { stone: merge(out.stone, 2.4), white: merge(out.white), dark: merge(out.dark), shop: merge(out.glassShop) }
}

/* white frame that carries the corner bay up past the roof, and a stone parapet */
export function crownGeometry() {
  const out = { stone: [], white: [] }
  const h = 0.26
  out.white.push(boxGeo(0.72, 0.9, 0, h, Z, Z + 0.26))
  out.white.push(boxGeo(X, X + 0.26, 0, h, 0.22, 0.3))
  out.white.push(boxGeo(0.72, X + 0.26, h - 0.05, h, Z, Z + 0.26))
  out.white.push(boxGeo(X, X + 0.26, h - 0.05, h, 0.22, Z + 0.26))
  out.white.push(boxGeo(X + 0.22, X + 0.26, 0, h, 0.22, Z + 0.26))
  out.white.push(boxGeo(0.72, X + 0.26, 0, h, Z + 0.22, Z + 0.26))
  const p = 0.08
  out.stone.push(boxGeo(-X - 0.07, X + 0.07, 0, p, -Z - 0.07, -Z))
  out.stone.push(boxGeo(-X - 0.07, 0.72, 0, p, Z, Z + 0.07))
  out.stone.push(boxGeo(-X - 0.07, -X, 0, p, -Z, Z))
  out.stone.push(boxGeo(X, X + 0.07, 0, p, -Z, 0.22))
  const merge = (list, uv) => {
    const g = mergeGeometries(list)
    list.forEach((x) => x.dispose())
    return uv ? worldUV(g, uv) : g
  }
  return { stone: merge(out.stone, 2.4), white: merge(out.white) }
}

export const FACADE = { X, Z }
