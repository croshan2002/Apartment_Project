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
export const view = (night) =>
  make(`view-${night ? 'n' : 'd'}`, 1024, 512, (g, W, H) => {
    const r = rng(night ? 41 : 43)
    const sky = g.createLinearGradient(0, 0, 0, H * 0.7)
    if (night) {
      sky.addColorStop(0, '#0b1224')
      sky.addColorStop(1, '#2a3350')
    } else {
      sky.addColorStop(0, '#8fbfe6')
      sky.addColorStop(1, '#dcebf5')
    }
    g.fillStyle = sky
    g.fillRect(0, 0, W, H)
    if (!night) {
      g.fillStyle = 'rgba(255,255,255,0.8)'
      for (let i = 0; i < 6; i++) {
        const cx = r() * W
        const cy = 40 + r() * 120
        for (let k = 0; k < 5; k++) {
          g.beginPath()
          g.ellipse(cx + k * 22, cy + Math.sin(k) * 6, 40, 16, 0, 0, Math.PI * 2)
          g.fill()
        }
      }
    } else {
      for (let i = 0; i < 80; i++) {
        g.fillStyle = `rgba(255,255,255,${r() * 0.8})`
        g.fillRect(r() * W, r() * H * 0.45, 1.5, 1.5)
      }
    }
    // far skyline
    let x = 0
    while (x < W) {
      const w = 40 + r() * 70
      const h = 80 + r() * 170
      const top = H * 0.72 - h
      g.fillStyle = night ? '#141a2c' : `rgb(${150 + r() * 30},${165 + r() * 25},${185 + r() * 20})`
      g.fillRect(x, top, w - 6, h)
      for (let wy = top + 8; wy < H * 0.7; wy += 14)
        for (let wx = x + 5; wx < x + w - 12; wx += 11) {
          if (night) {
            if (r() < 0.45) {
              g.fillStyle = r() < 0.8 ? 'rgba(255,214,140,0.9)' : 'rgba(180,220,255,0.8)'
              g.fillRect(wx, wy, 5, 7)
            }
          } else if (r() < 0.6) {
            g.fillStyle = 'rgba(255,255,255,0.35)'
            g.fillRect(wx, wy, 5, 7)
          }
        }
      x += w
    }
    // park and trees in front
    g.fillStyle = night ? '#0e1a12' : '#7fae6e'
    g.fillRect(0, H * 0.72, W, H)
    for (let i = 0; i < 40; i++) {
      const tx = r() * W
      const ty = H * 0.7 + r() * H * 0.22
      const s = 18 + r() * 36
      g.fillStyle = night ? `rgba(10,${25 + r() * 15},15,1)` : `rgb(${50 + r() * 30},${100 + r() * 40},${50 + r() * 20})`
      g.beginPath()
      g.arc(tx, ty, s, 0, Math.PI * 2)
      g.fill()
    }
    if (night) {
      for (let i = 0; i < 14; i++) {
        const lx = r() * W
        const grd = g.createRadialGradient(lx, H * 0.8, 0, lx, H * 0.8, 30)
        grd.addColorStop(0, 'rgba(255,200,120,0.8)')
        grd.addColorStop(1, 'rgba(255,200,120,0)')
        g.fillStyle = grd
        g.fillRect(lx - 30, H * 0.8 - 30, 60, 60)
      }
    }
  }, { repeat: false })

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
