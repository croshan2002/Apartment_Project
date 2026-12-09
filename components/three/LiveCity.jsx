'use client'

import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { cityGlow, cityWindows, glow, groundFade } from './textures'

/*
  The living city below the flat, built in real metres around the tower: a six-lane highway
  with traffic (headlights one way, tail lights the other), side streets, an elevated metro line
  with a train that comes and goes, blocks of lit buildings, street lamps, trees, a neighbouring
  tower with glowing balconies, clouds drifting across the sky and the odd plane blinking past.
  Everything far away fades into the haze, so it meets the painted panorama at the horizon.
*/

const FLOOR_H = 3.2
const noHit = () => {}
const R = 240 // radius of the modelled ground; beyond it the painted panorama takes over

function rng(seed) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const texCache = new Map()
function canvasTex(key, w, h, draw, repeat = true) {
  if (texCache.has(key)) return texCache.get(key)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  texCache.set(key, t)
  return t
}

/* asphalt with lane markings; x across the road, y along it (one tile = 40 m) */
const roadTex = (lanes, median) =>
  canvasTex(`road-${lanes}-${median}`, 128, 256, (g, W, H) => {
    g.fillStyle = '#3a3d44'
    g.fillRect(0, 0, W, H)
    const r = rng(lanes * 7 + 3)
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`
      g.fillRect(r() * W, r() * H, 2, 2)
    }
    g.fillStyle = 'rgba(235,235,225,0.85)'
    g.fillRect(3, 0, 2, H)
    g.fillRect(W - 5, 0, 2, H)
    const per = lanes / 2
    const mid = W / 2
    if (median) {
      g.fillStyle = '#5c6150'
      g.fillRect(mid - 4, 0, 8, H)
    } else {
      g.fillStyle = 'rgba(240,200,90,0.9)'
      g.fillRect(mid - 2, 0, 1.5, H)
      g.fillRect(mid + 0.5, 0, 1.5, H)
    }
    g.fillStyle = 'rgba(235,235,225,0.8)'
    const side = (mid - 6) / per
    for (let k = 1; k < per; k++)
      for (let y = 0; y < H; y += 32) {
        g.fillRect(6 + k * side - 1, y, 2, 16)
        g.fillRect(W - 6 - k * side - 1, y, 2, 16)
      }
  })

/* daytime facades: pale stone with rows of blue-grey glass (same 8 x 8 bay grid as at night) */
const dayWindows = () =>
  canvasTex('day-windows', 256, 256, (g, W, H) => {
    const r = rng(78)
    g.fillStyle = '#ddd7cb'
    g.fillRect(0, 0, W, H)
    const cw = W / 8
    const ch = H / 8
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) * cw
      const y = Math.floor(i / 8) * ch
      const t = r()
      g.fillStyle = `rgb(${110 + t * 40},${135 + t * 35},${160 + t * 30})`
      g.fillRect(x + 3, y + 4, cw - 6, ch - 7)
      g.fillStyle = 'rgba(255,255,255,0.25)'
      g.fillRect(x + 3, y + 4, cw - 6, 3)
    }
  })

/* soft clouds on a transparent strip that wraps round the sky */
const cloudTex = (night) =>
  canvasTex(`clouds-${night}`, 2048, 512, (g, W, H) => {
    const r = rng(night ? 91 : 93)
    for (let i = 0; i < 46; i++) {
      const cx = r() * W
      const cy = H * (0.08 + r() * 0.36)
      const n = 4 + Math.floor(r() * 6)
      for (let k = 0; k < n; k++) {
        const ex = cx + (k - n / 2) * 26
        const ey = cy + Math.sin(k * 1.3 + i) * 6
        const rx = 30 + r() * 46
        const ry = 7 + r() * 9
        const low = cy / H > 0.3
        const c = night ? (low ? '250,170,200' : '150,140,215') : '255,255,255'
        const grd = g.createRadialGradient(ex, ey, 0, ex, ey, rx)
        grd.addColorStop(0, `rgba(${c},${night ? 0.5 : 0.8})`)
        grd.addColorStop(1, `rgba(${c},0)`)
        g.fillStyle = grd
        g.save()
        g.translate(ex, ey)
        g.scale(1, ry / rx)
        g.beginPath()
        g.arc(0, 0, rx, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    }
  })

/* the road network, in ground coordinates (x east, z south). The highway runs across the
   view from the balcony, a little skewed, so it recedes into the distance on one side. */
const ANG = -0.3
const U = new THREE.Vector2(Math.cos(ANG), Math.sin(ANG))
const N = new THREE.Vector2(-U.y, U.x) // points roughly south, back towards the tower
const HWY = { o: new THREE.Vector2(0, 0).addScaledVector(N, -78), u: U, s0: -R, s1: R, w: 26, lanes: [2.75, 6.25, 9.75], median: true }
const METRO_OFF = -34
const NB = [28, -32] // the neighbouring tower // metro runs alongside, beyond the highway
const crossAt = (s) => {
  const o = HWY.o.clone().addScaledVector(U, s)
  return { o, u: N.clone(), s0: -R, s1: 70, w: 10, lanes: [1.8], median: false }
}
const CROSS = [crossAt(-58), crossAt(84)]
const ROADS = [HWY, ...CROSS]

const at = (road, s, off, out) => out.set(road.o.x + road.u.x * s - road.u.y * off, road.o.y + road.u.y * s + road.u.x * off)

/* which blocks hold buildings: laid out on a grid aligned with the highway */
function makeBlocks(eye) {
  const r = rng(2024)
  const out = []
  const p = new THREE.Vector2()
  for (let a = -R; a <= R; a += 26)
    for (let b = -R; b <= R; b += 26) {
      const s = a + (r() - 0.5) * 6
      const t = b + (r() - 0.5) * 6
      p.copy(HWY.o).addScaledVector(U, s).addScaledVector(N, t)
      const d = p.length()
      if (d < 44 || d > R - 10) continue
      const toHwy = p.clone().sub(HWY.o).dot(N)
      if (Math.abs(toHwy) < 24 || Math.abs(toHwy - METRO_OFF) < 9) continue
      if (Math.hypot(p.x - NB[0], p.y - NB[1]) < 26) continue
      if (CROSS.some((c) => Math.abs(p.clone().sub(c.o).dot(U)) < 13)) continue
      if (r() < 0.12) {
        out.push({ park: true, x: p.x, z: p.y })
        continue
      }
      const w = 9 + r() * 12
      const dd = 9 + r() * 12
      const far = Math.min(1, Math.max(0, (d - 70) / 120))
      const h = d < 100 ? 5 + r() * eye * 0.32 : 8 + Math.pow(r(), 2.3) * (12 + far * 52)
      const off = Math.floor(r() * 8) / 8
      const tone = r()
      const shops = d < 150 && r() < 0.65
      // tall ones often step back near the top, like real towers, and wear a lit crown
      if (h > 26 && r() < 0.5) {
        out.push({ x: p.x, z: p.y, w, d: dd, h, off, tone, shops })
        const top = h + 6 + r() * 12
        out.push({ x: p.x, z: p.y, w: w * 0.7, d: dd * 0.7, y0: h, h: top, off, tone, crown: r() < 0.7 })
      } else out.push({ x: p.x, z: p.y, w, d: dd, h, off, tone, shops, crown: h > 30 && r() < 0.6 })
    }
  return out
}

/* one merged geometry for every block's walls, with UVs in metres so the window pattern
   keeps a real scale (a tile of the window texture is 8 bays x 8 floors) */
function blockGeometry(blocks) {
  const pos = []
  const nor = []
  const uv = []
  const col = []
  const roofPos = []
  const trimPos = []
  const trimCol = []
  const c = Math.cos(ANG)
  const s = Math.sin(ANG)
  const rot = (x, z, bx, bz) => [bx + x * c - z * s, bx + 0, bz + x * s + z * c]
  const tint = new THREE.Color()
  for (const b of blocks) {
    if (b.park) continue
    const hx = b.w / 2
    const hz = b.d / 2
    const corners = [
      [-hx, -hz],
      [hx, -hz],
      [hx, hz],
      [-hx, hz],
    ].map(([x, z]) => {
      const [X, , Z] = rot(x, z, b.x, b.z)
      return [X, Z]
    })
    tint.setHSL(0.6 + b.tone * 0.08, 0.15, 0.75 + b.tone * 0.25)
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i]
      const [x1, z1] = corners[(i + 1) % 4]
      const len = Math.hypot(x1 - x0, z1 - z0)
      const nx = (z1 - z0) / len
      const nz = -(x1 - x0) / len
      const u0 = b.off + i * 0.37
      const u1 = u0 + len / 13
      const y0 = b.y0 || 0
      const va = y0 / 22
      const v1 = b.h / 22
      const quad = [
        [x0, y0, z0, u0, va],
        [x1, b.h, z1, u1, v1],
        [x1, y0, z1, u1, va],
        [x0, y0, z0, u0, va],
        [x0, b.h, z0, u0, v1],
        [x1, b.h, z1, u1, v1],
      ]
      // bands of light: shopfronts along the street, and a glowing crown at the top
      const band = (ya, yb, rgb) => {
        const ox = nx * 0.08
        const oz = nz * 0.08
        for (const [x, y, z] of [
          [x0, ya, z0],
          [x1, yb, z1],
          [x1, ya, z1],
          [x0, ya, z0],
          [x0, yb, z0],
          [x1, yb, z1],
        ]) {
          trimPos.push(x + ox, y, z + oz)
          trimCol.push(...rgb)
        }
      }
      if (b.shops) band(0.6, 3.4, b.tone < 0.5 ? [1.25, 0.85, 0.45] : [0.8, 0.9, 1.05])
      if (b.crown) band(b.h - 1.1, b.h - 0.5, b.tone < 0.4 ? [1.5, 2.2, 3] : [3, 2.5, 1.8])
      for (const [x, y, z, u, v] of quad) {
        pos.push(x, y, z)
        nor.push(nx, 0, nz)
        uv.push(u, v)
        col.push(tint.r, tint.g, tint.b)
      }
    }
    const [a, bb, cc, d] = corners
    for (const [x, z] of [a, cc, bb, a, d, cc]) roofPos.push(x, b.h, z)
  }
  const walls = new THREE.BufferGeometry()
  walls.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  walls.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  walls.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const trim = new THREE.BufferGeometry()
  trim.setAttribute('position', new THREE.Float32BufferAttribute(trimPos, 3))
  trim.setAttribute('color', new THREE.Float32BufferAttribute(trimCol, 3))
  const roofs = new THREE.BufferGeometry()
  roofs.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3))
  roofs.computeVertexNormals()
  return { walls, roofs, trim }
}

const CAR_COLOURS = ['#eeeeee', '#1c1c1e', '#8a8f96', '#7a1f1f', '#2c3e66', '#c9c3b5', '#3b3b3b', '#d6d6d2', '#5a1515']

/* the traffic: every lane flows at its own pace, cars evenly but loosely spaced, each
   drifting a little forward and back so the flow never looks mechanical */
function makeCars() {
  const r = rng(55)
  const cars = []
  ROADS.forEach((road, ri) => {
    const L = road.s1 - road.s0
    road.lanes.forEach((off, li) => {
      ;[1, -1].forEach((dir) => {
        const v = (ri === 0 ? 13 + li * 3.2 : 8 + r() * 2) * (0.92 + r() * 0.16)
        const gap = ri === 0 ? 26 + r() * 14 : 34 + r() * 20
        const n = Math.floor(L / gap)
        for (let k = 0; k < n; k++)
          cars.push({
            road,
            off: off * dir,
            dir,
            base: (k * L) / n + (r() - 0.5) * gap * 0.3,
            v,
            wob: 1.5 + r() * 2,
            w: 0.2 + r() * 0.3,
            ph: r() * 6.28,
            color: CAR_COLOURS[Math.floor(r() * CAR_COLOURS.length)],
            len: 4 + r() * 0.8,
          })
      })
    })
  })
  return cars
}

function Traffic({ night }) {
  const cars = useMemo(makeCars, [])
  const body = useRef()
  const cabin = useRef()
  const heads = useRef()
  const tails = useRef()
  const lampF = useRef()
  const lampR = useRef()
  const glowGeo = useMemo(() => new THREE.PlaneGeometry(1.9, 1).rotateX(-Math.PI / 2), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const p = useMemo(() => new THREE.Vector2(), [])
  const paint = (mesh) => {
    if (!mesh || mesh.userData.painted) return
    const c = new THREE.Color()
    cars.forEach((car, i) => mesh.setColorAt(i, c.set(car.color)))
    mesh.instanceColor.needsUpdate = true
    mesh.userData.painted = true
  }
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    cars.forEach((car, i) => {
      const road = car.road
      const L = road.s1 - road.s0
      let s = car.base + car.dir * car.v * t + Math.sin(t * car.w + car.ph) * car.wob
      s = road.s0 + THREE.MathUtils.euclideanModulo(s - road.s0, L)
      at(road, s, car.off, p)
      const yaw = Math.atan2(road.u.x * car.dir, road.u.y * car.dir)
      const edge = Math.min(1, (R - p.length()) / 50, (s - road.s0) / 20, (road.s1 - s) / 20)
      const k = Math.max(0, edge)
      dummy.rotation.set(0, yaw, 0)
      dummy.position.set(p.x, 0.75, p.y)
      dummy.scale.set(k, k, k * car.len / 4.3)
      dummy.updateMatrix()
      body.current.setMatrixAt(i, dummy.matrix)
      dummy.position.y = 1.45
      dummy.scale.set(k * 0.9, k, k * car.len / 4.3 * 0.55)
      dummy.updateMatrix()
      cabin.current.setMatrixAt(i, dummy.matrix)
      if (night) {
        // long, soft streaks of light on the road, like a long exposure: white ahead, red behind
        const fx = Math.sin(yaw)
        const fz = Math.cos(yaw)
        dummy.scale.set(k * 1.3, 1, k * 13)
        dummy.position.set(p.x + fx * 8, 0.35, p.y + fz * 8)
        dummy.updateMatrix()
        heads.current.setMatrixAt(i, dummy.matrix)
        dummy.scale.set(k * 1.2, 1, k * 8)
        dummy.position.set(p.x - fx * 5.5, 0.4, p.y - fz * 5.5)
        dummy.updateMatrix()
        tails.current.setMatrixAt(i, dummy.matrix)
        dummy.scale.set(k, k, k)
        dummy.position.set(p.x + fx * (car.len / 2 + 0.02), 0.75, p.y + fz * (car.len / 2 + 0.02))
        dummy.updateMatrix()
        lampF.current.setMatrixAt(i, dummy.matrix)
        dummy.position.set(p.x - fx * (car.len / 2 + 0.02), 0.85, p.y - fz * (car.len / 2 + 0.02))
        dummy.updateMatrix()
        lampR.current.setMatrixAt(i, dummy.matrix)
      }
    })
    body.current.instanceMatrix.needsUpdate = true
    cabin.current.instanceMatrix.needsUpdate = true
    if (night) {
      heads.current.instanceMatrix.needsUpdate = true
      tails.current.instanceMatrix.needsUpdate = true
      lampF.current.instanceMatrix.needsUpdate = true
      lampR.current.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group>
      <instancedMesh ref={(m) => ((body.current = m), paint(m))} args={[null, null, cars.length]} frustumCulled={false}>
        <boxGeometry args={[1.8, 0.8, 4.3]} />
        <meshStandardMaterial roughness={0.35} metalness={0.5} />
      </instancedMesh>
      <instancedMesh ref={cabin} args={[null, null, cars.length]} frustumCulled={false}>
        <boxGeometry args={[1.7, 0.6, 4.3]} />
        <meshStandardMaterial color="#1d2530" roughness={0.15} metalness={0.6} />
      </instancedMesh>
      {night && (
        <>
          <instancedMesh ref={heads} args={[glowGeo, null, cars.length]} frustumCulled={false}>
            <meshBasicMaterial map={glow()} color="#fff8ea" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
          </instancedMesh>
          <instancedMesh ref={tails} args={[glowGeo, null, cars.length]} frustumCulled={false}>
            <meshBasicMaterial map={glow()} color="#ff2a18" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
          </instancedMesh>
          <instancedMesh ref={lampF} args={[null, null, cars.length]} frustumCulled={false}>
            <boxGeometry args={[1.5, 0.16, 0.06]} />
            <meshBasicMaterial color={[2, 1.85, 1.55]} toneMapped={false} fog={false} />
          </instancedMesh>
          <instancedMesh ref={lampR} args={[null, null, cars.length]} frustumCulled={false}>
            <boxGeometry args={[1.6, 0.14, 0.06]} />
            <meshBasicMaterial color={[2, 0.14, 0.07]} toneMapped={false} fog={false} />
          </instancedMesh>
        </>
      )}
    </group>
  )
}

/* the elevated metro: a viaduct on pillars, and a lit train that runs across, waits, and
   comes back the other way, speeding up out of the station and slowing into the next */
const TRAIN_CARS = 6
const CAR_LEN = 20
function Metro({ night }) {
  const train = useRef()
  const deckY = 12
  const pillars = useMemo(() => {
    const out = []
    for (let s = -R + 10; s <= R - 10; s += 30) {
      const p = new THREE.Vector2()
      at(HWY, s, METRO_OFF, p)
      if (p.length() < R - 5) out.push([p.x, p.y])
    }
    return out
  }, [])
  const mid = new THREE.Vector2()
  at(HWY, 0, METRO_OFF, mid)
  const yaw = Math.atan2(U.x, U.y)
  const cycle = 52
  useFrame(({ clock }) => {
    const g = train.current
    if (!g) return
    const t = clock.elapsedTime + 14
    const n = Math.floor(t / cycle)
    const k = (t % cycle) / cycle
    const run = 0.62 // fraction of the cycle spent moving
    if (k > run) {
      g.visible = false
      return
    }
    g.visible = true
    // ease in and out, like a train leaving one station and pulling into the next
    const e = k / run
    const f = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2
    const span = 2 * R + TRAIN_CARS * CAR_LEN
    const dir = n % 2 ? -1 : 1
    const s = dir * (-span / 2 + f * span)
    const p = new THREE.Vector2()
    at(HWY, s, METRO_OFF + dir * 2.2, p)
    g.position.set(p.x, deckY + 0.5, p.y)
    g.rotation.y = yaw + (dir < 0 ? Math.PI : 0)
  })
  const deckLen = 2 * R
  return (
    <group>
      <mesh position={[mid.x, deckY - 0.8, mid.y]} rotation-y={yaw}>
        <boxGeometry args={[9, 1.6, deckLen]} />
        <meshStandardMaterial color={night ? '#4a4f66' : '#c9c6bd'} roughness={0.8} />
      </mesh>
      {/* a line of light along each edge of the viaduct */}
      {[-4.55, 4.55].map((o) => {
        const q = new THREE.Vector2()
        at(HWY, 0, METRO_OFF + o, q)
        return (
          <mesh key={o} position={[q.x, deckY - 0.3, q.y]} rotation-y={yaw}>
            <boxGeometry args={[0.12, 0.12, deckLen]} />
            <meshBasicMaterial color={night ? '#9fd4ff' : '#d9d6cf'} toneMapped={!night} />
          </mesh>
        )
      })}
      {pillars.map(([x, z], i) => (
        <mesh key={i} position={[x, (deckY - 1.6) / 2, z]} rotation-y={yaw}>
          <boxGeometry args={[2.4, deckY - 1.6, 2]} />
          <meshStandardMaterial color={night ? '#3c4157' : '#bdb9af'} roughness={0.85} />
        </mesh>
      ))}
      <group ref={train} visible={false}>
        {Array.from({ length: TRAIN_CARS }, (_, i) => (
          <group key={i} position={[0, 0, -i * (CAR_LEN + 0.6)]}>
            <mesh position={[0, 1.9, 0]}>
              <boxGeometry args={[3, 3.4, CAR_LEN]} />
              <meshStandardMaterial color="#dfe3e8" roughness={0.3} metalness={0.6} />
            </mesh>
            {/* lit windows down both sides */}
            <mesh position={[0, 2.3, 0]}>
              <boxGeometry args={[3.06, 1.1, CAR_LEN - 1.5]} />
              <meshStandardMaterial color="#29343f" emissive={night ? '#e6f6ff' : '#000000'} emissiveIntensity={night ? 2.4 : 0} roughness={0.1} />
            </mesh>
            <mesh position={[0, 0.85, 0]}>
              <boxGeometry args={[3.04, 0.25, CAR_LEN]} />
              <meshBasicMaterial color="#1f6fd1" />
            </mesh>
          </group>
        ))}
        {night && (
          <mesh position={[0, 1.4, CAR_LEN / 2 + 8]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[4, 16]} />
            <meshBasicMaterial map={glow()} color="#fff4dc" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  )
}

/* lamps along the highway and side streets, each with its pool of light on the road */
function Lamps({ night }) {
  const spots = useMemo(() => {
    const out = []
    const p = new THREE.Vector2()
    ROADS.forEach((road) => {
      for (let s = road.s0 + 8; s < road.s1; s += 28)
        for (const side of [-1, 1]) {
          at(road, s, side * (road.w / 2 + 1), p)
          if (p.length() < R - 30) out.push([p.x, p.y])
        }
    })
    return out
  }, [])
  const heads = useRef()
  const pools = useRef()
  const poolGeo = useMemo(() => new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), [])
  const set = (m, y) => {
    if (!m || m.userData.done) return
    const d = new THREE.Object3D()
    spots.forEach(([x, z], i) => {
      d.position.set(x, y, z)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.userData.done = true
  }
  if (!night) return null
  return (
    <group>
      <instancedMesh ref={(m) => ((heads.current = m), set(m, 8))} args={[null, null, spots.length]} frustumCulled={false}>
        <sphereGeometry args={[0.45, 8, 6]} />
        <meshBasicMaterial color={[2, 1.55, 0.95]} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={(m) => ((pools.current = m), set(m, 0.3))} args={[poolGeo, null, spots.length]} frustumCulled={false}>
        <meshBasicMaterial map={glow()} color="#ffb766" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

/* trees: along the roads, in the parks and round our own tower's garden */
function Trees({ blocks, night }) {
  const list = useMemo(() => {
    const r = rng(9)
    const out = []
    const p = new THREE.Vector2()
    ROADS.forEach((road) => {
      for (let s = road.s0 + 14; s < road.s1; s += 13 + r() * 6)
        for (const side of [-1, 1]) {
          at(road, s, side * (road.w / 2 + 4 + r() * 2), p)
          if (p.length() < R - 20 && p.length() > 34) out.push([p.x, p.y, 1.8 + r() * 1.2])
        }
    })
    blocks
      .filter((b) => b.park)
      .forEach((b) => {
        for (let i = 0; i < 9; i++) out.push([b.x + (r() - 0.5) * 20, b.z + (r() - 0.5) * 20, 2 + r() * 1.6])
      })
    for (let i = 0; i < 40; i++) {
      const a = r() * Math.PI * 2
      const d = 24 + r() * 12
      out.push([Math.cos(a) * d, Math.sin(a) * d, 1.8 + r() * 1.4])
    }
    return out
  }, [blocks])
  const set = (m) => {
    if (!m || m.userData.done) return
    const d = new THREE.Object3D()
    const c = new THREE.Color()
    const r = rng(4)
    list.forEach(([x, z, s], i) => {
      d.position.set(x, s * 0.95, z)
      d.scale.set(s, s * 0.9, s)
      d.rotation.y = r() * 6
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c.setHSL(0.27 + r() * 0.08, 0.4, 0.16 + r() * 0.1))
    })
    m.instanceMatrix.needsUpdate = true
    m.instanceColor.needsUpdate = true
    m.userData.done = true
  }
  return (
    <instancedMesh ref={set} args={[null, null, list.length]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial roughness={0.9} emissive={night ? '#16200e' : '#000000'} emissiveIntensity={night ? 0.35 : 0} />
    </instancedMesh>
  )
}

/* rooftop aviation lights on the tall blocks, slowly pulsing red */
function Beacons({ blocks }) {
  const tall = useMemo(() => blocks.filter((b, i) => !b.park && b.h > 38 && !(blocks[i + 1] && blocks[i + 1].y0 === b.h)), [blocks])
  const mat = useRef()
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(clock.elapsedTime * 2.4))
  })
  const set = (m) => {
    if (!m || m.userData.done) return
    const d = new THREE.Object3D()
    tall.forEach((b, i) => {
      d.position.set(b.x, b.h + 0.8, b.z)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.userData.done = true
  }
  if (!tall.length) return null
  return (
    <instancedMesh ref={set} args={[null, null, tall.length]} frustumCulled={false}>
      <sphereGeometry args={[0.7, 8, 6]} />
      <meshBasicMaterial ref={mat} color={[2.2, 0.25, 0.18]} transparent toneMapped={false} fog={false} />
    </instancedMesh>
  )
}

/* the tower next door, seen past the end of the balcony: floor slabs with glass rails and a
   warm strip of light under every balcony */
function Neighbour({ eye, night, mats }) {
  const H = eye + 34
  const floors = Math.floor(H / FLOOR_H)
  const S = 20
  const [x, z] = NB
  const set = (m, y0, done) => {
    if (!m || m.userData[done]) return
    const d = new THREE.Object3D()
    for (let i = 0; i < floors; i++) {
      d.position.set(0, (i + 1) * FLOOR_H + y0, 0)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    m.userData[done] = true
  }
  return (
    <group position={[x, 0, z]} rotation-y={-ANG}>
      <mesh position={[0, H / 2, 0]} material={mats.walls}>
        <boxGeometry args={[S, H, S]} />
      </mesh>
      <mesh position={[0, H + 0.6, 0]}>
        <boxGeometry args={[S + 2.2, 1.2, S + 2.2]} />
        <meshStandardMaterial color={night ? '#3d4256' : '#e9e5dc'} roughness={0.7} />
      </mesh>
      <instancedMesh ref={(m) => set(m, -0.15, 'slab')} args={[null, null, floors]}>
        <boxGeometry args={[S + 3, 0.28, S + 3]} />
        <meshStandardMaterial color={night ? '#55596b' : '#f1eee7'} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={(m) => set(m, 0.55, 'rail')} args={[null, null, floors]}>
        <boxGeometry args={[S + 2.96, 1.0, S + 2.96]} />
        <meshStandardMaterial color="#bfe0ea" transparent opacity={0.22} roughness={0.05} depthWrite={false} />
      </instancedMesh>
      {night && (
        <instancedMesh ref={(m) => set(m, -0.32, 'led')} args={[null, null, floors]}>
          <boxGeometry args={[S + 2.6, 0.06, S + 2.6]} />
          <meshBasicMaterial color={[2.6, 1.9, 1.1]} toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  )
}

/* a plane crossing the sky now and then: a white strobe and red/green navigation lights */
function Plane({ night, eye }) {
  const g = useRef()
  const strobe = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const cyc = 75
    const k = ((t + 20) % cyc) / cyc
    if (!g.current) return
    const a = THREE.MathUtils.lerp(2.1, 0.4, k) + Math.PI
    const r = 330
    g.current.position.set(Math.cos(a) * r, eye + 110 + k * 25, Math.sin(a) * r)
    if (strobe.current) strobe.current.visible = (t * 1.1) % 1 < 0.08
  })
  return (
    <group ref={g}>
      <mesh>
        <sphereGeometry args={[1.1, 6, 4]} />
        <meshBasicMaterial color={night ? '#ff4a3a' : '#9aa1ab'} toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={strobe} position={[3, 0, 0]}>
        <sphereGeometry args={[1.6, 6, 4]} />
        <meshBasicMaterial color={[2.5, 2.5, 2.5]} toneMapped={false} fog={false} />
      </mesh>
    </group>
  )
}

/* a flock of birds crossing the sky every so often: each flaps at its own pace, glides now
   and then, and keeps loosely to its place in the flock */
const wingGeo = (() => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.18, 0, 0, 0.16, 0.55, 0, 0.02], 3))
  g.computeVertexNormals()
  return g
})()
function Birds({ eye, night }) {
  const flock = useRef()
  const birds = useMemo(() => {
    const r = rng(31)
    return Array.from({ length: 11 }, (_, i) => ({
      o: [(r() - 0.5) * 14, (r() - 0.5) * 4, -Math.abs(i - 5) * 2.2 + (r() - 0.5) * 2],
      rate: 7 + r() * 3,
      ph: r() * 6.28,
      glide: r() * 6.28,
    }))
  }, [])
  const refs = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const cyc = 48
    const k = ((t + 8) % cyc) / 26 // crossing takes 26 s, then the sky is empty for a while
    const g = flock.current
    if (!g) return
    g.visible = k < 1
    if (!g.visible) return
    const a = THREE.MathUtils.lerp(-0.25, -2.9, k) // sweeps across the view from the balcony
    const r = 95
    g.position.set(Math.cos(a) * r, eye + 16 + Math.sin(k * 5) * 2, Math.sin(a) * r)
    g.rotation.y = -a + Math.PI
    birds.forEach((b, i) => {
      const m = refs.current[i]
      if (!m) return
      const gl = Math.sin(t * 0.7 + b.glide) > 0.55 // gliding: wings held still, slightly up
      const flap = gl ? 0.15 : Math.sin(t * b.rate + b.ph) * 0.75
      m.children[0].rotation.z = flap
      m.children[1].rotation.z = -flap
      m.position.set(b.o[0] + Math.sin(t * 0.6 + b.ph) * 0.8, b.o[1] + Math.sin(t * 0.9 + b.ph) * 0.5 - (gl ? 0 : Math.sin(t * b.rate + b.ph) * 0.05), b.o[2])
    })
  })
  return (
    <group ref={flock} visible={false} scale={1.6}>
      {birds.map((b, i) => (
        <group key={i} ref={(m) => (refs.current[i] = m)}>
          <mesh geometry={wingGeo}>
            <meshBasicMaterial color={night ? '#151a33' : '#2b2b30'} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={wingGeo} scale={[-1, 1, 1]}>
            <meshBasicMaterial color={night ? '#151a33' : '#2b2b30'} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export default function LiveCity({ night, floor = 8 }) {
  // the ground lies this far below the flat's floor (each storey ~3.2 m, plus the podium)
  const eye = floor * FLOOR_H + 2
  const blocks = useMemo(() => makeBlocks(eye), [eye])
  const geo = useMemo(() => blockGeometry(blocks), [blocks])
  const mats = useMemo(() => {
    const map = night ? cityWindows() : dayWindows()
    const em = cityGlow()
    return {
      walls: new THREE.MeshStandardMaterial({
        map,
        vertexColors: true,
        // at dusk the facades keep a little of the sky's blue, and the lit windows glow
        emissiveMap: night ? map : em,
        emissive: new THREE.Color(night ? '#ffffff' : '#000000'),
        emissiveIntensity: night ? 1.35 : 0,
        roughness: 0.45,
        metalness: night ? 0.1 : 0.3,
      }),
      roofs: new THREE.MeshStandardMaterial({ color: night ? '#262b45' : '#b9b5ad', roughness: 0.9 }),
    }
  }, [night])
  const road = useMemo(() => {
    const out = ROADS.map((r) => {
      const t = roadTex(r.lanes.length * 2, r.median).clone()
      t.needsUpdate = true
      t.repeat.set(1, (r.s1 - r.s0) / 40)
      const mid = new THREE.Vector2()
      at(r, (r.s0 + r.s1) / 2, 0, mid)
      return { r, t, mid }
    })
    return out
  }, [])
  const clouds = cloudTex(night)
  const cloudRef = useRef()
  useFrame((_, dt) => {
    if (cloudRef.current) cloudRef.current.offset.x += dt * 0.0012
  })
  const cloudMap = useMemo(() => {
    const c = clouds.clone()
    c.needsUpdate = true
    cloudRef.current = c
    return c
  }, [clouds])

  // nothing out here is clickable, so keep it out of the mouse's hit tests (they run on every move)
  const root = useRef()
  useLayoutEffect(() => {
    root.current?.traverse((o) => (o.raycast = noHit))
  })
  return (
    <group ref={root} position={[0, -eye, 0]}>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[R + 20, 64]} />
        <meshStandardMaterial color={night ? '#1b2036' : '#7c8c73'} roughness={1} alphaMap={groundFade()} transparent depthWrite={false} />
      </mesh>
      {/* our own garden round the foot of the tower */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.1, 0]}>
        <circleGeometry args={[38, 40]} />
        <meshStandardMaterial color={night ? '#1d2c1c' : '#5f8a4e'} roughness={1} />
      </mesh>
      {road.map(({ r, t, mid }, i) => (
        <mesh key={i} position={[mid.x, 0.2 + i * 0.05, mid.y]} rotation-x={-Math.PI / 2} rotation-z={Math.atan2(r.u.x, r.u.y) + Math.PI} renderOrder={1}>
          <planeGeometry args={[r.w, r.s1 - r.s0]} />
          <meshStandardMaterial map={t} roughness={night ? 0.35 : 0.9} metalness={night ? 0.25 : 0} polygonOffset polygonOffsetFactor={-1 - i} />
        </mesh>
      ))}
      <mesh geometry={geo.walls} material={mats.walls} />
      <mesh geometry={geo.roofs} material={mats.roofs} />
      {night && (
        <mesh geometry={geo.trim}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
      <Traffic night={night} />
      <Metro night={night} />
      <Lamps night={night} />
      <Trees blocks={blocks} night={night} />
      {night && <Beacons blocks={blocks} />}
      <Neighbour eye={eye} night={night} mats={mats} />
      <Plane night={night} eye={eye} />
      <Birds night={night} eye={eye} />
      {/* drifting clouds, just inside the painted sky */}
      <mesh position={[0, eye + 1.6, 0]}>
        <cylinderGeometry args={[380, 380, 570, 48, 1, true]} />
        <meshBasicMaterial map={cloudMap} transparent opacity={night ? 0.55 : 0.7} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
    </group>
  )
}
