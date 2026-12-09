import * as THREE from 'three'

/*
  Procedural textures for the walk-through, drawn once on canvases so nothing has to be
  downloaded: wood planks, marble, floor tiles, fabric, wall plaster, the view from the
  windows (day and night) and a few abstract paintings.
*/

const cache = new Map()

function rng(seed) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function make(key, w, h, draw, { repeat = true, color = true } = {}) {
  if (cache.has(key)) return cache.get(key)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (color) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  cache.set(key, t)
  return t
}

/* a copy that tiles `metres` of the pattern across a surface of size w × h (in metres) */
export function tiled(tex, w, h, metres) {
  const t = tex.clone()
  t.repeat.set(w / metres, h / metres)
  t.needsUpdate = true
  return t
}

/* 2 m × 2 m of oak planks, 8 rows of planks 25 cm wide */
export const woodFloor = (tone = 'oak') =>
  make(`wood-${tone}`, 1024, 1024, (g, W, H) => {
    const r = rng(tone === 'oak' ? 11 : 23)
    const base = tone === 'oak' ? [176, 128, 84] : [120, 84, 60]
    const rows = 8
    const rh = H / rows
    for (let i = 0; i < rows; i++) {
      let x = -r() * W * 0.6
      while (x < W) {
        const len = W * (0.45 + r() * 0.4)
        const k = 0.82 + r() * 0.3
        g.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`
        g.fillRect(x, i * rh, len, rh)
        // grain
        for (let j = 0; j < 26; j++) {
          const y = i * rh + r() * rh
          g.strokeStyle = `rgba(60,35,15,${0.05 + r() * 0.1})`
          g.lineWidth = 0.6 + r() * 1.4
          g.beginPath()
          g.moveTo(x, y)
          for (let s = 0; s <= 8; s++) g.lineTo(x + (len * s) / 8, y + Math.sin(s * 0.9 + j) * r() * 3)
          g.stroke()
        }
        g.fillStyle = 'rgba(40,22,10,0.55)'
        g.fillRect(x, i * rh, 2, rh)
        x += len
      }
      g.fillStyle = 'rgba(40,22,10,0.5)'
      g.fillRect(0, i * rh, W, 2)
    }
  })

/* 1.2 m of polished marble slabs */
export const marble = () =>
  make('marble', 1024, 1024, (g, W, H) => {
    const r = rng(5)
    g.fillStyle = '#efece6'
    g.fillRect(0, 0, W, H)
    for (let v = 0; v < 22; v++) {
      g.strokeStyle = `rgba(120,115,110,${0.08 + r() * 0.18})`
      g.lineWidth = 0.8 + r() * 2.2
      g.beginPath()
      let x = r() * W
      let y = 0
      g.moveTo(x, y)
      while (y < H) {
        x += (r() - 0.5) * 60
        y += 20 + r() * 40
        g.lineTo(x, y)
      }
      g.stroke()
    }
    g.strokeStyle = 'rgba(160,150,140,0.5)'
    g.lineWidth = 2
    g.strokeRect(0, 0, W / 2, H / 2)
    g.strokeRect(W / 2, H / 2, W / 2, H / 2)
    g.strokeRect(W / 2, 0, W / 2, H / 2)
    g.strokeRect(0, H / 2, W / 2, H / 2)
  })

/* 1.2 m of 60 cm square tiles */
export const tiles = (tone = 'warm') =>
  make(`tiles-${tone}`, 512, 512, (g, W, H) => {
    const r = rng(tone === 'warm' ? 3 : 9)
    const base = tone === 'warm' ? [226, 219, 207] : [176, 178, 180]
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const k = 0.96 + r() * 0.06
        g.fillStyle = `rgb(${base[0] * k},${base[1] * k},${base[2] * k})`
        g.fillRect((i * W) / 2, (j * H) / 2, W / 2, H / 2)
        for (let n = 0; n < 400; n++) {
          g.fillStyle = `rgba(0,0,0,${r() * 0.04})`
          g.fillRect((i * W) / 2 + r() * (W / 2), (j * H) / 2 + r() * (H / 2), 2, 2)
        }
      }
    g.fillStyle = 'rgba(90,85,80,0.6)'
    for (let i = 0; i <= 2; i++) {
      g.fillRect((i * W) / 2 - 2, 0, 4, H)
      g.fillRect(0, (i * H) / 2 - 2, W, 4)
    }
  })

/* near-white weave, multiplied by the chosen fabric colour */
export const fabric = () =>
  make('fabric', 256, 256, (g, W, H) => {
    const r = rng(7)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, W, H)
    for (let y = 0; y < H; y += 2) {
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`
      g.fillRect(0, y, W, 1)
    }
    for (let x = 0; x < W; x += 2) {
      g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.04})`
      g.fillRect(x, 0, 1, H)
    }
  })

/* soft plaster noise for painted walls */
export const plaster = () =>
  make('plaster', 256, 256, (g, W, H) => {
    const r = rng(17)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, W, H)
    for (let n = 0; n < 6000; n++) {
      g.fillStyle = `rgba(0,0,0,${r() * 0.012})`
      const s = 1 + r() * 2
      g.fillRect(r() * W, r() * H, s, s)
    }
  })

/* light wood grain for cupboards */
export const grain = () =>
  make('grain', 256, 512, (g, W, H) => {
    const r = rng(29)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, W, H)
    for (let j = 0; j < 70; j++) {
      const x = r() * W
      g.strokeStyle = `rgba(70,40,15,${0.05 + r() * 0.12})`
      g.lineWidth = 0.6 + r() * 2
      g.beginPath()
      g.moveTo(x, 0)
      for (let y = 0; y <= H; y += 32) g.lineTo(x + Math.sin(y * 0.02 + j) * 4, y)
      g.stroke()
    }
  })

/* what you see through a window: a park, trees and the city */
/*
  A city seen from a high floor. `night` is the evening look from the brochure photos: a deep blue
  sky fading to violet and pink at the horizon, glass towers with lit windows, and the streets
  below sparkling with lights. The horizon sits at `hz` (a fraction of the height).
*/
function drawCity(g, W, H, night, seed, hz) {
  const r = rng(seed)
  const Y = H * hz
  const sky = g.createLinearGradient(0, 0, 0, Y)
  if (night) {
    sky.addColorStop(0, '#1b2f7a')
    sky.addColorStop(0.45, '#4a58b8')
    sky.addColorStop(0.75, '#8a6fc0')
    sky.addColorStop(0.92, '#d99ab8')
    sky.addColorStop(1, '#f4b8a0')
  } else {
    sky.addColorStop(0, '#5d9fdc')
    sky.addColorStop(0.7, '#a9d0ef')
    sky.addColorStop(1, '#e6f1f8')
  }
  g.fillStyle = sky
  g.fillRect(0, 0, W, Y + 2)
  // soft clouds, lit pink from below in the evening
  for (let i = 0; i < 22 * (W / H / 2); i++) {
    const cx = r() * W
    const cy = r() * Y * 0.75
    const n = 3 + Math.floor(r() * 5)
    const sc = H / 512
    for (let k = 0; k < n; k++) {
      const ex = cx + (k - n / 2) * 30 * sc
      const ey = cy + Math.sin(k * 1.7) * 5 * sc
      const rx = (40 + r() * 50) * sc
      const ry = (8 + r() * 10) * sc
      const grd = g.createRadialGradient(ex, ey, 0, ex, ey, rx)
      const c = night ? (cy / Y > 0.45 ? '240,160,190' : '120,110,190') : '255,255,255'
      grd.addColorStop(0, `rgba(${c},${night ? 0.45 : 0.75})`)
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
  // the ground below the horizon: blocks, trees and streets
  const ground = g.createLinearGradient(0, Y, 0, H)
  ground.addColorStop(0, night ? '#2b3160' : '#a9b8c4')
  ground.addColorStop(0.2, night ? '#1a1f3d' : '#8fa392')
  ground.addColorStop(1, night ? '#0d1022' : '#5f7d5a')
  g.fillStyle = ground
  g.fillRect(0, Y, W, H - Y)
  const sc = H / 512
  const wide = W / H / 2
  // low blocks receding to the horizon (smaller and denser further away)
  for (let i = 0; i < 900 * wide; i++) {
    const t = Math.pow(r(), 1.8)
    const y = Y + t * (H - Y)
    const s = (3 + t * 26) * sc
    const x = r() * W
    if (night) {
      g.fillStyle = `rgba(${20 + r() * 25},${25 + r() * 25},${50 + r() * 30},1)`
      g.fillRect(x, y - s * 0.6, s, s * 0.6)
      if (r() < 0.7) {
        g.fillStyle = r() < 0.75 ? 'rgba(255,205,130,0.9)' : 'rgba(190,220,255,0.85)'
        const d = Math.max(1, s * 0.12)
        for (let k = 0; k < 3; k++) g.fillRect(x + r() * s, y - s * 0.55 + r() * s * 0.45, d, d)
      }
    } else {
      g.fillStyle = r() < 0.45 ? `rgb(${70 + r() * 40},${110 + r() * 40},${70 + r() * 25})` : `rgb(${200 + r() * 40},${200 + r() * 35},${195 + r() * 30})`
      g.fillRect(x, y - s * 0.6, s, s * 0.6)
    }
  }
  // streets: avenues running away from you towards the horizon, with car lights along them
  for (let i = 0; i < 6 * wide; i++) {
    const x0 = r() * W
    const x1 = x0 + (r() - 0.5) * (H - Y) * 2.2
    const steps = 60
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      const tt = Math.pow(t, 1.6)
      const x = x0 + (x1 - x0) * tt
      const y = Y + 6 * sc + (H - Y) * tt
      const lw = (0.6 + tt * 5) * sc
      if (night) {
        g.fillStyle = `rgba(255,${150 + r() * 60},${70 + r() * 40},${0.35 + r() * 0.4})`
        g.fillRect(x - lw / 2, y, lw, Math.max(1, ((H - Y) / steps) * 1.4))
        if (r() < 0.25) {
          g.fillStyle = 'rgba(255,245,225,0.9)'
          g.fillRect(x + lw * 0.3, y, Math.max(1, lw * 0.25), Math.max(1, lw * 0.25))
        }
      } else {
        g.fillStyle = 'rgba(110,112,118,0.55)'
        g.fillRect(x - lw / 2, y, lw, Math.max(1, ((H - Y) / steps) * 1.4))
      }
    }
  }
  // towers on the skyline: far ones pale and small, near ones tall glass with lit floors
  const tower = (x, w, h, near) => {
    const top = Y - h
    const body = g.createLinearGradient(x, 0, x + w, 0)
    if (night) {
      body.addColorStop(0, near ? '#1c2d5c' : '#3a4380')
      body.addColorStop(1, near ? '#2d4a86' : '#4d559a')
    } else {
      body.addColorStop(0, near ? '#7d9ab8' : '#b7c8d8')
      body.addColorStop(1, near ? '#a7c0d8' : '#cdd9e4')
    }
    g.fillStyle = body
    g.fillRect(x, top, w, h + 2 * sc)
    const fy = Math.max(3, (near ? 7 : 4) * sc)
    const fx = Math.max(2, (near ? 6 : 4) * sc)
    for (let y = top + fy; y < Y - fy * 0.5; y += fy)
      for (let xx = x + fx * 0.4; xx < x + w - fx * 0.6; xx += fx) {
        if (night) {
          if (r() < (near ? 0.55 : 0.4)) {
            g.fillStyle = r() < 0.7 ? `rgba(255,${200 + r() * 30},${120 + r() * 40},0.95)` : 'rgba(170,210,255,0.9)'
            g.fillRect(xx, y, fx * 0.55, fy * 0.55)
          }
        } else if (r() < 0.5) {
          g.fillStyle = 'rgba(255,255,255,0.35)'
          g.fillRect(xx, y, fx * 0.55, fy * 0.55)
        }
      }
    if (night && near && r() < 0.5) {
      g.fillStyle = 'rgba(255,90,80,0.9)'
      g.fillRect(x + w / 2 - 2 * sc, top - 3 * sc, 4 * sc, 3 * sc)
    }
  }
  let x = 0
  while (x < W) {
    const w = (14 + r() * 28) * sc
    tower(x, w, (15 + r() * 45) * sc, false)
    x += w + r() * 6 * sc
  }
  for (let i = 0; i < 9 * wide; i++) {
    const w = (34 + r() * 40) * sc
    tower(r() * W, w, (70 + r() * 120) * sc, true)
  }
  // a glow along the horizon
  const glow = g.createLinearGradient(0, Y - 30 * sc, 0, Y + 40 * sc)
  glow.addColorStop(0, 'rgba(255,190,170,0)')
  glow.addColorStop(0.5, night ? 'rgba(255,170,160,0.25)' : 'rgba(255,255,255,0.25)')
  glow.addColorStop(1, 'rgba(255,190,170,0)')
  g.fillStyle = glow
  g.fillRect(0, Y - 30 * sc, W, 70 * sc)
}

/* the view through a window: horizon a little below the middle */
export const view = (night) =>
  make(`view-${night ? 'n' : 'd'}`, 1024, 512, (g, W, H) => drawCity(g, W, H, night, night ? 41 : 43, 0.52), { repeat: false })

/* a full 360° panorama for the balcony, wrapped round a big cylinder */
export const panorama = (night) =>
  make(`pano-${night ? 'n' : 'd'}`, 4096, 1024, (g, W, H) => drawCity(g, W, H, night, night ? 7 : 9, 0.5))

/* abstract canvases for the wall art */
export const painting = (seed) =>
  make(`art-${seed}`, 512, 384, (g, W, H) => {
    const r = rng(seed * 97 + 13)
    const pal = [
      ['#e8d5b7', '#0e2431', '#fc3a52', '#f9b248'],
      ['#f4efe6', '#2e4a62', '#8fb9a8', '#fcd0a1'],
      ['#efe7da', '#6b2d5c', '#d796c4', '#2b2e33'],
    ][seed % 3]
    g.fillStyle = pal[0]
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 7; i++) {
      g.fillStyle = pal[1 + (i % 3)]
      g.globalAlpha = 0.65 + r() * 0.35
      g.beginPath()
      if (i % 2) g.arc(r() * W, r() * H, 30 + r() * 110, 0, Math.PI * 2)
      else g.rect(r() * W * 0.8, r() * H * 0.8, 60 + r() * 160, 20 + r() * 120)
      g.fill()
    }
    g.globalAlpha = 1
    g.strokeStyle = pal[1]
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, H * (0.3 + r() * 0.4))
    for (let x = 0; x <= W; x += 32) g.lineTo(x, H * 0.5 + Math.sin(x * 0.02 + seed) * 60)
    g.stroke()
  }, { repeat: false })

/* brown stone cladding: 1.2 × 1.2 units of large-format panels (tower scale) */
export const stone = () =>
  make('stone', 512, 512, (g, W, H) => {
    const r = rng(61)
    const rows = 8
    const cols = 4
    const rh = H / rows
    for (let i = 0; i < rows; i++) {
      const off = i % 2 ? W / cols / 2 : 0
      for (let j = -1; j < cols; j++) {
        const k = 0.86 + r() * 0.2
        g.fillStyle = `rgb(${112 * k},${82 * k},${68 * k})`
        const x = j * (W / cols) + off
        g.fillRect(x, i * rh, W / cols, rh)
        for (let n = 0; n < 140; n++) {
          g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.12})` : `rgba(255,220,190,${r() * 0.08})`
          g.fillRect(x + r() * (W / cols), i * rh + r() * rh, 1 + r() * 3, 1 + r() * 2)
        }
        g.fillStyle = 'rgba(30,18,12,0.35)'
        g.fillRect(x, i * rh, 2, rh)
      }
      g.fillStyle = 'rgba(30,18,12,0.35)'
      g.fillRect(0, i * rh, W, 2)
    }
  })

/* windows for the surrounding city blocks (1 tile = 1 unit): a colour map and a matching glow map */
const CELLS = (() => {
  const r = rng(77)
  return Array.from({ length: 64 }, () => {
    const v = r()
    return v < 0.42 ? 'warm' : v < 0.55 ? 'cool' : 'dark'
  })
})()
function drawCells(g, W, H, glow) {
  const r = rng(78)
  g.fillStyle = glow ? '#000' : '#26304d'
  g.fillRect(0, 0, W, H)
  const cw = W / 8
  const ch = H / 8
  CELLS.forEach((k, i) => {
    const x = (i % 8) * cw
    const y = Math.floor(i / 8) * ch
    const t = r()
    if (glow) {
      if (k === 'dark') return
      g.fillStyle = k === 'warm' ? `rgb(255,${190 + t * 40},${110 + t * 50})` : '#5f86c0'
    } else {
      g.fillStyle = k === 'warm' ? `rgb(255,${190 + t * 40},${110 + t * 50})` : k === 'cool' ? '#9fc4ef' : `rgb(${40 + t * 20},${52 + t * 20},${82 + t * 25})`
    }
    g.fillRect(x + 3, y + 4, cw - 6, ch - 7)
  })
}
export const cityWindows = () => make('city', 256, 256, (g, W, H) => drawCells(g, W, H, false))
export const cityGlow = () => make('city-e', 256, 256, (g, W, H) => drawCells(g, W, H, true))

/* a soft round pool of light, for lamps on the ground */
export const glow = () =>
  make('glow', 128, 128, (g, W, H) => {
    const grd = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2)
    grd.addColorStop(0, 'rgba(255,210,150,0.9)')
    grd.addColorStop(0.4, 'rgba(255,190,120,0.35)')
    grd.addColorStop(1, 'rgba(255,190,120,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, W, H)
  }, { repeat: false })

/* the name board at the gate: gold letters on dark stone */
export const nameBoard = (name) =>
  make(`board-${name}`, 512, 256, (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0, '#2b2a2c')
    bg.addColorStop(1, '#1b1a1c')
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    const r = rng(5)
    g.strokeStyle = 'rgba(255,255,255,0.06)'
    for (let i = 0; i < 14; i++) {
      g.beginPath()
      g.moveTo(r() * W, 0)
      g.bezierCurveTo(r() * W, H * 0.3, r() * W, H * 0.7, r() * W, H)
      g.stroke()
    }
    g.fillStyle = '#e8c27a'
    g.textAlign = 'center'
    for (let i = 0; i < 5; i++) g.fillRect(W / 2 - 28 + i * 12, 40, 6, 60 - Math.abs(i - 2) * 10)
    const [a, ...rest] = name.toUpperCase().split(' ')
    g.font = '600 54px Georgia, serif'
    g.fillText(a, W / 2, 160)
    g.font = '500 30px Georgia, serif'
    g.fillText(rest.join(' '), W / 2, 205)
  }, { repeat: false })

/* alpha for the ground disc: solid in the middle, fading out so the sky shows beyond */
export const groundFade = () =>
  make('ground-fade', 256, 256, (g, W, H) => {
    const grd = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2)
    grd.addColorStop(0, '#fff')
    grd.addColorStop(0.5, '#fff')
    grd.addColorStop(0.85, '#444')
    grd.addColorStop(1, '#000')
    g.fillStyle = grd
    g.fillRect(0, 0, W, H)
  }, { repeat: false, color: false })

/* pool water: blue with bright wavy caustic lines; tiles, so its offset can drift */
export const poolWater = () =>
  make('pool', 256, 256, (g, W, H) => {
    const r = rng(21)
    g.fillStyle = '#2fa6c8'
    g.fillRect(0, 0, W, H)
    g.lineWidth = 2
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(220,250,255,${0.15 + r() * 0.35})`
      const x = r() * W
      const y = r() * H
      g.beginPath()
      g.moveTo(x, y)
      for (let k = 1; k < 6; k++) g.quadraticCurveTo(x + k * 14 - 7, y + (r() - 0.5) * 22, x + k * 14, y + (r() - 0.5) * 10)
      g.stroke()
    }
  })

/* the helipad marking: a yellow ring and a white H on dark asphalt */
export const helipad = () =>
  make('helipad', 512, 512, (g, W, H) => {
    g.fillStyle = '#34373c'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = '#f2c230'
    g.lineWidth = 22
    g.beginPath()
    g.arc(W / 2, H / 2, W * 0.4, 0, Math.PI * 2)
    g.stroke()
    g.strokeStyle = '#ffffff'
    g.lineWidth = 6
    g.beginPath()
    g.arc(W / 2, H / 2, W * 0.47, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#ffffff'
    g.fillRect(W * 0.33, H * 0.3, W * 0.08, H * 0.4)
    g.fillRect(W * 0.59, H * 0.3, W * 0.08, H * 0.4)
    g.fillRect(W * 0.33, H * 0.46, W * 0.34, H * 0.08)
  }, { repeat: false })
