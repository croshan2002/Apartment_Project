// Walk-through layouts for the two flat types (Visualize V2).
// Units are metres. Each flat sits in its own local space: x runs 0 → W (west → east),
// z runs 0 → D (north → south), y is up. Everything here is plain data; the 3D viewer
// (components/three/Interior.jsx) turns it into walls, doors, furniture and colliders.

export const WALL_H = 2.8
export const WALL_T = 0.1
export const DOOR_H = 2.1
export const BALCONY_DOOR_H = 2.45

/* a wall line with door openings cut out of it */
function line(out, axis, fixed, a, b, gaps = [], top) {
  let cur = a
  const piece = (p, q) => {
    if (q - p < 0.01) return
    out.walls.push(axis === 'x' ? { x0: p, x1: q, z0: fixed, z1: fixed } : { x0: fixed, x1: fixed, z0: p, z1: q })
  }
  ;[...gaps].sort((g, h) => g[0] - h[0]).forEach(([g0, g1]) => {
    piece(cur, g0)
    const l = axis === 'x' ? { x0: g0, x1: g1, z0: fixed, z1: fixed } : { x0: fixed, x1: fixed, z0: g0, z1: g1 }
    out.lintels.push(top ? { ...l, y0: top } : l)
    cur = g1
  })
  piece(cur, b)
}

/* yaw that makes the camera look along (dx, dz) */
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz)

/*
  Shared plan for both types:
  - living (and dining) on the west side, the main door in the south wall,
  - a 1 m passage running east from the living room,
  - rooms north and south of the passage, each with a hinged door.
*/
function build({ type, W, Lw, split, upper, lower, living, kitchenNook, balcony, items, windows, start }) {
  const D = 6
  const HZ0 = 2.7
  const HZ1 = 3.7
  const HZ = (HZ0 + HZ1) / 2
  const out = { type, W, D, walls: [], lintels: [], doors: [], rooms: [], extra: [], items, windows, start, balcony }
  const M = { key: 'M', p: [Lw, HZ] } // where the passage meets the living room

  // outer shell, main door in the south wall of the living room
  const main = living.mainDoor
  // north wall: full-height sliding glass doors from the living room onto the balcony
  const bd = balcony.door
  line(out, 'x', 0, 0, W, [bd], BALCONY_DOOR_H)
  line(out, 'x', D, 0, W, [main])
  line(out, 'z', 0, 0, D)
  line(out, 'z', W, 0, D)
  out.doors.push({ id: 'main', label: 'Main door', hinge: [main[0], D], dir: [1, 0], into: [0, -1], w: main[1] - main[0], main: true })

  // living room edge (open to the passage) and the split between east/west rooms
  line(out, 'z', Lw, 0, HZ0)
  line(out, 'z', Lw, HZ1, D)
  if (split) {
    line(out, 'z', split, 0, HZ0)
    line(out, 'z', split, HZ1, D)
  }
  line(out, 'x', HZ0, Lw, W, upper.map((r) => r.gap))
  line(out, 'x', HZ1, Lw, W, lower.map((r) => r.gap))

  // the balcony: glass railing on three sides, two fixed glass panels either side of the sliders
  const [bx0, bx1] = balcony.x
  const bz = -balcony.depth
  const bm = (bd[0] + bd[1]) / 2
  const quarter = (bd[1] - bd[0]) / 4
  out.doors.push({ id: 'balcony-door', label: 'Balcony door', hinge: [bd[0] + quarter, 0], dir: [1, 0], into: [0, -1], w: quarter * 2, slide: true, span: bd })
  out.extra.push([bd[0], -0.04, bd[0] + quarter, 0.04], [bd[1] - quarter, -0.04, bd[1], 0.04])
  out.extra.push([bx0, bz - 0.05, bx1, bz + 0.05], [bx0 - 0.05, bz, bx0 + 0.05, 0], [bx1 - 0.05, bz, bx1 + 0.05, 0])
  out.rooms.push({
    id: 'balcony',
    name: 'Balcony',
    rect: [bx0, bz, bx1, 0],
    floor: 'marble',
    spot: [bm + 0.9, -0.35],
    yaw: yawTo(-0.55, -1),
    door: 'balcony-door',
    chain: [{ key: 'Bin', p: [bm, 0.7] }, { key: 'Bout', p: [bm, -0.6] }],
  })
  out.rooms.push({ id: 'living', name: living.name, rect: [0, 0, Lw, D], floor: 'tile', spot: living.spot, yaw: living.yaw, chain: [] })
  if (kitchenNook) out.rooms.unshift({ ...kitchenNook, floor: 'tile', nook: true, chain: [] })
  out.rooms.push({ id: 'hall', name: 'Passage', rect: [Lw, HZ0, W, HZ1], floor: 'wood', spot: [(Lw + W) / 2 + 0.6, HZ], yaw: yawTo(1, 0), chain: [M] })

  const addRoom = (r, north) => {
    const [g0, g1] = r.gap
    const mid = (g0 + g1) / 2
    const doorId = `door-${r.id}`
    const zWall = north ? HZ0 : HZ1
    out.doors.push({ id: doorId, label: `${r.name} door`, hinge: [g0, zWall], dir: [1, 0], into: [0, north ? -1 : 1], w: g1 - g0 })
    out.rooms.push({
      id: r.id,
      name: r.name,
      rect: r.rect,
      floor: r.floor || 'wood',
      spot: r.spot,
      yaw: r.yaw,
      door: doorId,
      chain: [M, { key: `H${r.id}`, p: [mid, HZ] }, { key: `I${r.id}`, p: [mid + 0.05, north ? HZ0 - 0.75 : HZ1 + 0.75] }],
    })
  }
  upper.forEach((r) => addRoom(r, true))
  lower.forEach((r) => addRoom(r, false))

  // cut long walls where rooms meet, so each face of a wall belongs to one room (for paint)
  const xs = [Lw, split].filter(Boolean)
  const zs = [HZ0, HZ1]
  out.walls = out.walls.flatMap((w) => {
    const alongX = w.z0 === w.z1
    const [a, b] = alongX ? [w.x0, w.x1] : [w.z0, w.z1]
    const cuts = [a, ...(alongX ? xs : zs).filter((c) => c > a + 0.01 && c < b - 0.01), b]
    return cuts.slice(1).map((c, i) => (alongX ? { ...w, x0: cuts[i], x1: c } : { ...w, z0: cuts[i], z1: c }))
  })
  return out
}

const LAYOUTS = {
  '3bhk': build({
    type: '3bhk',
    W: 12,
    Lw: 5,
    split: 8.5,
    start: { p: [1.15, 5.25], yaw: yawTo(0.35, -1) },
    balcony: { door: [0.9, 4.1], x: [0.45, 4.7], depth: 1.7 },
    living: { name: 'Living & dining', mainDoor: [0.7, 1.6], spot: [4.4, 3.65], yaw: yawTo(-1, -0.45) },
    upper: [
      { id: 'bed2', name: 'Bedroom 2', gap: [5.5, 6.4], rect: [5, 0, 8.5, 2.7], spot: [6.05, 2.2], yaw: yawTo(1, -0.55) },
      { id: 'bed1', name: 'Master bedroom', gap: [9.0, 9.9], rect: [8.5, 0, 12, 2.7], spot: [9.55, 2.2], yaw: yawTo(1, -0.55) },
    ],
    lower: [
      { id: 'kitchen', name: 'Kitchen', floor: 'tile', gap: [5.5, 6.4], rect: [5, 3.7, 8.5, 6], spot: [6.05, 4.25], yaw: yawTo(1, 0.8) },
      { id: 'bed3', name: 'Bedroom 3', gap: [9.0, 9.9], rect: [8.5, 3.7, 12, 6], spot: [9.5, 4.45], yaw: yawTo(1, 0.6) },
    ],
    items: [
      // living
      { k: 'rug', at: [2.3, 2.2], rot: 90 },
      { k: 'tvunit', id: 'tv', at: [0.27, 2.2], rot: 90 },
      { k: 'coffee', at: [2.35, 2.2], rot: 90 },
      { k: 'sofa', at: [3.6, 2.2], rot: 270 },
      { k: 'dining', at: [3.0, 4.6], rot: 0 },
      { k: 'shoe', id: 'shoe', at: [0.22, 4.8], rot: 90 },
      { k: 'plant', at: [4.6, 0.4] },
      { k: 'art', at: [3.0, 5.94], rot: 180, seed: 4, w: 1.3 },
      { k: 'plant', at: [0.4, 0.4] },
      // balcony
      { k: 'lounge', at: [3.55, -1.05], rot: 200 },
      { k: 'lounge', at: [2.35, -1.15], rot: 160 },
      { k: 'drum', at: [2.95, -1.35] },
      { k: 'planter', at: [0.8, -1.3] },
      { k: 'planter', at: [4.35, -0.35], small: true },
      // bedroom 2
      { k: 'wardrobe', id: 'wr-bed2', at: [5.85, 0.31], rot: 0, w: 1.2 },
      { k: 'bed', at: [7.47, 1.35], rot: 270, color: '#7d9cc0' },
      { k: 'side', at: [8.22, 0.32] },
      { k: 'art', at: [8.44, 1.35], rot: 270, seed: 1 },
      // master
      { k: 'wardrobe', id: 'wr-bed1', at: [9.35, 0.31], rot: 0, w: 1.2 },
      { k: 'bed', at: [10.97, 1.35], rot: 270, color: '#c08a6a' },
      { k: 'side', at: [11.72, 0.32] },
      { k: 'art', at: [11.94, 1.35], rot: 270, seed: 2 },
      // kitchen
      { k: 'counter', id: 'kc', at: [6.3, 5.69], rot: 180, w: 2.5, n: 3 },
      { k: 'fridge', id: 'fridge', at: [8.1, 5.64], rot: 180 },
      // bedroom 3
      { k: 'wardrobe', id: 'wr-bed3', at: [9.35, 5.69], rot: 180, w: 1.2 },
      { k: 'bed', at: [10.97, 4.95], rot: 270, color: '#8fb08a' },
      { k: 'side', at: [11.72, 3.98] },
      { k: 'art', at: [11.94, 4.95], rot: 270, seed: 3 },
    ],
    windows: [
      { axis: 'x', at: 0, a: 6.6, b: 8.1, y0: 0.9, y1: 2.3, inward: 1 },
      { axis: 'x', at: 0, a: 10.1, b: 11.6, y0: 0.9, y1: 2.3, inward: 1 },
      { axis: 'x', at: 6, a: 10.3, b: 11.7, y0: 0.9, y1: 2.3, inward: -1 },
      { axis: 'z', at: 12, a: 2.85, b: 3.55, y0: 0.9, y1: 2.3, inward: -1 },
    ],
  }),
  '2bhk': build({
    type: '2bhk',
    W: 9,
    Lw: 4.5,
    split: null,
    start: { p: [0.75, 5.25], yaw: yawTo(0.4, -1) },
    balcony: { door: [0.8, 3.7], x: [0.4, 4.25], depth: 1.7 },
    living: { name: 'Living & dining', mainDoor: [0.3, 1.2], spot: [3.0, 3.38], yaw: yawTo(-1, -0.45) },
    kitchenNook: { id: 'kitchen', name: 'Kitchen', rect: [3.0, 3.7, 4.5, 6], spot: [3.0, 4.3], yaw: yawTo(1, 0.55) },
    upper: [{ id: 'bed1', name: 'Master bedroom', gap: [5.0, 5.9], rect: [4.5, 0, 9, 2.7], spot: [5.55, 2.2], yaw: yawTo(1, -0.5) }],
    lower: [{ id: 'bed2', name: 'Bedroom 2', gap: [5.0, 5.9], rect: [4.5, 3.7, 9, 6], spot: [5.5, 4.45], yaw: yawTo(1, 0.6) }],
    items: [
      // living
      { k: 'rug', at: [2.1, 2.0], rot: 90 },
      { k: 'tvunit', id: 'tv', at: [0.27, 2.0], rot: 90 },
      { k: 'coffee', at: [2.05, 2.0], rot: 90 },
      { k: 'sofa', at: [3.2, 2.0], rot: 270 },
      { k: 'dining', at: [2.0, 4.6], rot: 0, w: 1.2, chairs: 4 },
      { k: 'shoe', id: 'shoe', at: [0.22, 4.1], rot: 90 },
      { k: 'plant', at: [4.1, 0.4] },
      { k: 'art', at: [2.0, 5.94], rot: 180, seed: 4, w: 1.1 },
      // balcony
      { k: 'lounge', at: [3.2, -1.05], rot: 200 },
      { k: 'lounge', at: [2.0, -1.15], rot: 160 },
      { k: 'drum', at: [2.6, -1.35] },
      { k: 'planter', at: [0.75, -1.3] },
      { k: 'planter', at: [3.95, -0.35], small: true },
      // open kitchen along the bedroom wall
      { k: 'counter', id: 'kc', at: [4.19, 5.2], rot: 270, w: 1.5, n: 2 },
      { k: 'fridge', id: 'fridge', at: [4.14, 4.07], rot: 270 },
      // master
      { k: 'wardrobe', id: 'wr-bed1', at: [5.6, 0.31], rot: 0, w: 1.4 },
      { k: 'bed', at: [7.97, 1.35], rot: 270, color: '#c08a6a' },
      { k: 'side', at: [8.72, 0.32] },
      { k: 'art', at: [8.94, 1.35], rot: 270, seed: 2 },
      // bedroom 2
      { k: 'wardrobe', id: 'wr-bed2', at: [5.6, 5.69], rot: 180, w: 1.4 },
      { k: 'bed', at: [7.97, 4.95], rot: 270, color: '#7d9cc0' },
      { k: 'side', at: [8.72, 3.98] },
      { k: 'art', at: [8.94, 4.95], rot: 270, seed: 1 },
    ],
    windows: [
      { axis: 'x', at: 0, a: 6.6, b: 8.4, y0: 0.9, y1: 2.3, inward: 1 },
      { axis: 'x', at: 6, a: 6.6, b: 8.4, y0: 0.9, y1: 2.3, inward: -1 },
      { axis: 'z', at: 9, a: 2.85, b: 3.55, y0: 0.9, y1: 2.3, inward: -1 },
    ],
  }),
}

export const layoutFor = (type) => LAYOUTS[type]

/* footprints (width along local x, depth along local z, front faces local +z) */
export const FOOTPRINT = {
  bed: { w: 1.5, d: 2.0 },
  wardrobe: { w: 1.2, d: 0.6 },
  sofa: { w: 2.2, d: 0.9 },
  coffee: { w: 1.0, d: 0.55 },
  tvunit: { w: 1.8, d: 0.45 },
  dining: { w: 1.4, d: 0.85 },
  counter: { w: 2, d: 0.6 },
  fridge: { w: 0.7, d: 0.7 },
  shoe: { w: 1.0, d: 0.4 },
  side: { w: 0.42, d: 0.4 },
  plant: { w: 0.4, d: 0.4 },
  lounge: { w: 0.75, d: 0.75 },
  drum: { w: 0.45, d: 0.45 },
  planter: { w: 0.5, d: 0.5 },
}

/* axis-aligned boxes the walker can't pass through */
export function colliders(layout) {
  const boxes = []
  layout.walls.forEach((s) => {
    const h = WALL_T / 2
    boxes.push([Math.min(s.x0, s.x1) - h, Math.min(s.z0, s.z1) - h, Math.max(s.x0, s.x1) + h, Math.max(s.z0, s.z1) + h])
  })
  layout.extra.forEach((b) => boxes.push(b))
  layout.items.forEach((it) => {
    const f = FOOTPRINT[it.k]
    if (!f) return
    const w = it.w || f.w
    const d = f.d
    const [hw, hd] = it.rot % 180 === 0 ? [w / 2, d / 2] : [d / 2, w / 2]
    boxes.push([it.at[0] - hw, it.at[1] - hd, it.at[0] + hw, it.at[1] + hd])
  })
  return boxes
}

/* the room a point is in, counting an open kitchen nook as part of the living room */
export function paintRoomAt(layout, x, z) {
  return (layout.rooms.find((r) => !r.nook && x >= r.rect[0] && x <= r.rect[2] && z >= r.rect[1] && z <= r.rect[3]) || layout.rooms.find((r) => r.id === 'living')).id
}

export function roomAt(layout, x, z) {
  return layout.rooms.find((r) => x >= r.rect[0] && x <= r.rect[2] && z >= r.rect[1] && z <= r.rect[3]) || layout.rooms.find((r) => r.id === 'living')
}

/* waypoints from one room to another through the passage and doorways */
export function route(from, to, end) {
  const a = from.chain
  const b = to.chain
  let i = 0
  while (i < a.length && i < b.length && a[i].key === b[i].key) i++
  const pts = [...a.slice(i).reverse(), ...b.slice(i)].map((n) => n.p)
  return [...pts, end]
}
