import * as THREE from 'three'
import { fbm, noise3 } from './noise'

// -------------------------------------------------------------
// Small math / color helpers
// -------------------------------------------------------------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
const mixColor = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const gradient = (stops, t) => {
  const v = clamp(t)
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i]
    const [t1, c1] = stops[i + 1]
    if (v <= t1) return mixColor(c0, c1, clamp((v - t0) / (t1 - t0 || 1)))
  }
  return stops[stops.length - 1][1]
}

function mulberry32(a) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// -------------------------------------------------------------
// Equirectangular texture builder (color + bump in one pass)
// -------------------------------------------------------------
function createMap(size, pixelFn) {
  const w = size
  const h = size / 2
  const cCanvas = document.createElement('canvas')
  cCanvas.width = w
  cCanvas.height = h
  const bCanvas = document.createElement('canvas')
  bCanvas.width = w
  bCanvas.height = h
  const eCanvas = document.createElement('canvas')
  eCanvas.width = w
  eCanvas.height = h
  const cCtx = cCanvas.getContext('2d')
  const bCtx = bCanvas.getContext('2d')
  const eCtx = eCanvas.getContext('2d')
  const cImg = cCtx.createImageData(w, h)
  const bImg = bCtx.createImageData(w, h)
  const eImg = eCtx.createImageData(w, h)
  let hasEmissive = false

  for (let y = 0; y < h; y++) {
    const phi = ((y + 0.5) / h) * Math.PI
    const sp = Math.sin(phi)
    const cp = Math.cos(phi)
    for (let x = 0; x < w; x++) {
      const theta = ((x + 0.5) / w) * Math.PI * 2
      const px = sp * Math.cos(theta)
      const py = cp
      const pz = sp * Math.sin(theta)
      const c = pixelFn(px, py, pz)
      const i = (y * w + x) * 4
      cImg.data[i] = clamp(Math.round(c.r), 0, 255)
      cImg.data[i + 1] = clamp(Math.round(c.g), 0, 255)
      cImg.data[i + 2] = clamp(Math.round(c.b), 0, 255)
      cImg.data[i + 3] = c.a != null ? Math.round(clamp(c.a) * 255) : 255
      const hv = Math.round(clamp(c.height ?? 0.5) * 255)
      bImg.data[i] = hv
      bImg.data[i + 1] = hv
      bImg.data[i + 2] = hv
      bImg.data[i + 3] = 255
      if (c.er != null) {
        hasEmissive = true
        eImg.data[i] = clamp(Math.round(c.er), 0, 255)
        eImg.data[i + 1] = clamp(Math.round(c.eg), 0, 255)
        eImg.data[i + 2] = clamp(Math.round(c.eb), 0, 255)
        eImg.data[i + 3] = 255
      }
    }
  }
  cCtx.putImageData(cImg, 0, 0)
  bCtx.putImageData(bImg, 0, 0)

  const map = new THREE.CanvasTexture(cCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const bumpMap = new THREE.CanvasTexture(bCanvas)
  bumpMap.anisotropy = 4

  let emissiveMap
  if (hasEmissive) {
    eCtx.putImageData(eImg, 0, 0)
    emissiveMap = new THREE.CanvasTexture(eCanvas)
    emissiveMap.colorSpace = THREE.SRGBColorSpace
    emissiveMap.anisotropy = 4
  }
  return { map, bumpMap, emissiveMap }
}

// White texture with an alpha channel (clouds)
function createAlphaMap(size, alphaFn) {
  const w = size
  const h = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const phi = ((y + 0.5) / h) * Math.PI
    const sp = Math.sin(phi)
    const cp = Math.cos(phi)
    for (let x = 0; x < w; x++) {
      const theta = ((x + 0.5) / w) * Math.PI * 2
      const px = sp * Math.cos(theta)
      const pz = sp * Math.sin(theta)
      const a = clamp(alphaFn(px, cp, pz))
      const i = (y * w + x) * 4
      img.data[i] = 255
      img.data[i + 1] = 255
      img.data[i + 2] = 255
      img.data[i + 3] = Math.round(a * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// -------------------------------------------------------------
// Craters (for rocky bodies)
// -------------------------------------------------------------
function makeCraters(count, seed, minR, maxR) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const z = rng() * 2 - 1
    const a = rng() * Math.PI * 2
    const s = Math.sqrt(1 - z * z)
    const r = minR + Math.pow(rng(), 2.2) * (maxR - minR)
    out.push({ x: s * Math.cos(a), y: z, z: s * Math.sin(a), r, cosR: Math.cos(r) })
  }
  return out
}

function craterDelta(craters, px, py, pz) {
  let d = 0
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i]
    const dot = px * c.x + py * c.y + pz * c.z
    if (dot > c.cosR) {
      const t = Math.acos(clamp(dot, -1, 1)) / c.r
      const rim = Math.exp(-Math.pow((t - 0.9) / 0.13, 2))
      const floor = 1 - smoothstep(0, 0.78, t)
      d += rim * 0.3 - floor * 0.15
    }
  }
  return d
}

// -------------------------------------------------------------
// Individual bodies
// -------------------------------------------------------------
function mercury() {
  const craters = makeCraters(150, 11, 0.02, 0.16)
  const { map, bumpMap } = createMap(512, (px, py, pz) => {
    const big = fbm(px * 2.4 + 3, py * 2.4, pz * 2.4, 5, 2, 0.5, 21)
    const fine = fbm(px * 12, py * 12, pz * 12, 4, 2, 0.5, 22)
    const cr = craterDelta(craters, px, py, pz)
    const shade = clamp(0.58 + (big - 0.5) * 0.34 + (fine - 0.5) * 0.16 + cr)
    const height = clamp(0.5 + (fine - 0.5) * 0.5 + (big - 0.5) * 0.4 + cr * 1.3)
    return { r: shade * 255, g: shade * 248, b: shade * 236, height }
  })
  return { map, bumpMap, bumpScale: 0.045, roughness: 0.95, atmosphere: null, clouds: null }
}

function venus() {
  const { map, bumpMap } = createMap(512, (px, py, pz) => {
    const w1 = fbm(px * 1.2, py * 2.2, pz * 1.2, 4, 2, 0.5, 31)
    const t = fbm(px * 2.2 + w1 * 2.4, py * 5.5 + w1 * 1.2, pz * 2.2 + w1 * 2.4, 6, 2, 0.55, 32)
    const polar = Math.abs(py)
    const c = gradient(
      [
        [0.0, hex(0xa87b44)],
        [0.3, hex(0xcfa96c)],
        [0.55, hex(0xe8d3a2)],
        [0.8, hex(0xf4e8c8)],
        [1.0, hex(0xfbf3de)],
      ],
      t * 0.85 + (1 - polar) * 0.12,
    )
    return { r: c[0], g: c[1], b: c[2], height: t }
  })
  return {
    map,
    bumpMap,
    bumpScale: 0.018,
    roughness: 0.85,
    atmosphere: { color: '#f2d79a', intensity: 0.45 },
    clouds: null,
  }
}

function earth() {
  const sea = 0.56
  const { map, bumpMap } = createMap(1024, (px, py, pz) => {
    const e = fbm(px * 1.9 + 4.1, py * 1.9, pz * 1.9 - 2.3, 6, 2, 0.5, 41)
    const detail = fbm(px * 6.5, py * 6.5, pz * 6.5, 5, 2, 0.5, 42)
    const cont = e + (detail - 0.5) * 0.12
    const arid = fbm(px * 3.1 + 9, py * 3.1, pz * 3.1, 4, 2, 0.5, 43)

    let c
    let height
    if (cont < sea) {
      const depthT = smoothstep(sea - 0.2, sea, cont)
      c = gradient(
        [
          [0, hex(0x061c44)],
          [0.55, hex(0x0d3a80)],
          [1, hex(0x1c72c8)],
        ],
        depthT,
      )
      height = 0.2 + depthT * 0.28
    } else {
      const land = clamp((cont - sea) / (0.8 - sea))
      let lc = gradient(
        [
          [0.0, hex(0x276234)],
          [0.18, hex(0x46773a)],
          [0.42, hex(0x8b7a50)],
          [0.72, hex(0x9e917c)],
          [1.0, hex(0xf6f8fb)],
        ],
        land,
      )
      // subtropical desert belts
      const belt = Math.exp(-Math.pow((Math.abs(py) - 0.36) / 0.14, 2))
      const desert = smoothstep(0.5, 0.66, arid) * belt * (1 - smoothstep(0.55, 0.85, land))
      lc = mixColor(lc, hex(0xbb9a63), desert * 0.75)
      c = lc
      height = 0.5 + land * 0.5
    }

    // polar ice caps with irregular border
    const ice = smoothstep(0.865, 0.955, Math.abs(py) + (detail - 0.5) * 0.12)
    c = mixColor(c, hex(0xf1f6fb), ice * 0.95)
    if (ice > 0.3) height = Math.max(height, 0.55)
    return { r: c[0], g: c[1], b: c[2], height }
  })

  const clouds = createAlphaMap(1024, (px, py, pz) => {
    const swirl = fbm(px * 1.5 + 7, py * 2.6, pz * 1.5 - 3, 4, 2, 0.5, 51)
    const c = fbm(px * 2.6 + swirl * 2.0, py * 3.4 + swirl * 0.6, pz * 2.6 + swirl * 2.0, 6, 2, 0.55, 52)
    const band =
      0.5 +
      0.1 * Math.exp(-Math.pow(py / 0.1, 2)) +
      0.09 * Math.exp(-Math.pow((Math.abs(py) - 0.55) / 0.12, 2))
    return smoothstep(0.53, 0.7, c + (band - 0.5)) * 0.95
  })

  return {
    map,
    bumpMap,
    bumpScale: 0.05,
    roughness: 0.75,
    atmosphere: { color: '#5aa9ff', intensity: 1.15 },
    clouds,
  }
}

function mars() {
  const craters = makeCraters(40, 61, 0.015, 0.09)
  const { map, bumpMap } = createMap(512, (px, py, pz) => {
    const big = fbm(px * 1.8 + 2, py * 1.8, pz * 1.8, 5, 2, 0.5, 62)
    const fine = fbm(px * 8, py * 8, pz * 8, 4, 2, 0.5, 63)
    const cr = craterDelta(craters, px, py, pz) * 0.55
    const dark = smoothstep(0.56, 0.74, big)
    const t = clamp(0.36 + (fine - 0.5) * 0.34 + (big - 0.5) * 0.3 + cr)
    let c = gradient(
      [
        [0, hex(0x6a2c1a)],
        [0.35, hex(0x9a4426)],
        [0.6, hex(0xbb5a31)],
        [0.82, hex(0xd07a45)],
        [1, hex(0xc98c62)],
      ],
      t,
    )
    c = mixColor(c, hex(0x5e3424), dark * 0.55)
    const north = smoothstep(0.9, 0.96, py + (fine - 0.5) * 0.08)
    const south = smoothstep(0.93, 0.97, -py + (fine - 0.5) * 0.08) * 0.85
    c = mixColor(c, hex(0xf3f1ec), Math.max(north, south) * 0.92)
    const height = clamp(0.5 + (fine - 0.5) * 0.5 + (big - 0.5) * 0.3 + cr * 1.4)
    return { r: c[0], g: c[1], b: c[2], height }
  })
  return {
    map,
    bumpMap,
    bumpScale: 0.05,
    roughness: 0.92,
    atmosphere: { color: '#e5a074', intensity: 0.28 },
    clouds: null,
  }
}

function jupiter() {
  const spot = { lat: -0.32, lon: 1.8, rx: 0.3, ry: 0.13 }
  const { map, bumpMap } = createMap(1024, (px, py, pz) => {
    const warp = fbm(px * 1.3 + 1, py * 2.5, pz * 1.3, 4, 2, 0.5, 71)
    const turb = fbm(px * 4.5 + warp * 1.8, py * 6.0 + warp, pz * 4.5 + warp * 1.8, 5, 2, 0.55, 72)
    const fineT = noise3(px * 18, py * 22, pz * 18, 73)

    const lat = py + (warp - 0.5) * 0.09 + (turb - 0.5) * 0.05
    const b1 = Math.sin(lat * Math.PI * 6.0 + 0.4)
    const b2 = Math.sin(lat * Math.PI * 14.0 + 1.7)
    const b3 = Math.sin(lat * Math.PI * 3.0 - 0.6)
    const m = clamp(0.52 + 0.26 * b1 + 0.1 * b2 + 0.14 * b3 + (turb - 0.5) * 0.3 + (fineT - 0.5) * 0.1)
    let c = gradient(
      [
        [0.0, hex(0x6b4630)],
        [0.22, hex(0x966745)],
        [0.45, hex(0xc3986c)],
        [0.65, hex(0xe7d4b2)],
        [0.82, hex(0xf2e7d0)],
        [1.0, hex(0xc9a377)],
      ],
      m,
    )
    const polar = smoothstep(0.72, 0.95, Math.abs(py))
    c = mixColor(c, hex(0x9c8b78), polar * 0.35)

    // Great Red Spot
    const latAngle = Math.asin(clamp(py, -1, 1))
    let lon = Math.atan2(pz, px)
    let dlon = lon - spot.lon
    while (dlon > Math.PI) dlon -= Math.PI * 2
    while (dlon < -Math.PI) dlon += Math.PI * 2
    const dx = (dlon * Math.cos(latAngle)) / spot.rx
    const dy = (latAngle - spot.lat) / spot.ry
    const sd = Math.sqrt(dx * dx + dy * dy) + (turb - 0.5) * 0.25
    if (sd < 1.05) {
      const sc = gradient(
        [
          [0, hex(0xa33f2d)],
          [0.5, hex(0xbe5a3b)],
          [0.82, hex(0xd0845d)],
          [1, hex(0xdba97d)],
        ],
        sd,
      )
      const blend = 1 - smoothstep(0.84, 1.05, sd)
      c = mixColor(c, sc, blend * 0.93)
    }

    const height = clamp(0.5 + (turb - 0.5) * 0.6)
    return { r: c[0], g: c[1], b: c[2], height }
  })
  return {
    map,
    bumpMap,
    bumpScale: 0.02,
    roughness: 0.85,
    atmosphere: { color: '#ecd8b6', intensity: 0.3 },
    clouds: null,
  }
}

function saturn() {
  const { map, bumpMap } = createMap(1024, (px, py, pz) => {
    const warp = fbm(px * 1.2 + 5, py * 2.0, pz * 1.2, 4, 2, 0.5, 81)
    const turb = fbm(px * 4 + warp * 1.5, py * 5, pz * 4 + warp * 1.5, 5, 2, 0.5, 82)
    const lat = py + (warp - 0.5) * 0.07 + (turb - 0.5) * 0.04
    const b1 = Math.sin(lat * Math.PI * 5.0 + 0.3)
    const b2 = Math.sin(lat * Math.PI * 12.0 + 0.9)
    const m = clamp(0.55 + 0.2 * b1 + 0.08 * b2 + (turb - 0.5) * 0.25 + lat * lat * 0.18)
    let c = gradient(
      [
        [0, hex(0x9c7d53)],
        [0.25, hex(0xc3a273)],
        [0.5, hex(0xdec496)],
        [0.75, hex(0xf0e0bd)],
        [1, hex(0xe2cba0)],
      ],
      m,
    )
    const polar = smoothstep(0.75, 0.98, Math.abs(py))
    c = mixColor(c, hex(0x8d8a7c), polar * 0.4)
    return { r: c[0], g: c[1], b: c[2], height: clamp(0.5 + (turb - 0.5) * 0.4) }
  })
  return {
    map,
    bumpMap,
    bumpScale: 0.015,
    roughness: 0.88,
    atmosphere: { color: '#f0deb4', intensity: 0.28 },
    clouds: null,
  }
}

function uranus() {
  const { map, bumpMap } = createMap(512, (px, py, pz) => {
    const warp = fbm(px * 1.2, py * 2.0, pz * 1.2, 3, 2, 0.5, 91)
    const turb = fbm(px * 3.5 + warp, py * 4.5, pz * 3.5 + warp, 5, 2, 0.5, 92)
    const lat = py + (warp - 0.5) * 0.05
    const m = clamp(0.55 + Math.sin(lat * Math.PI * 4) * 0.08 + (turb - 0.5) * 0.16)
    let c = gradient(
      [
        [0, hex(0x7cc3d2)],
        [0.5, hex(0x9bdbe4)],
        [1, hex(0xb8e9ee)],
      ],
      m,
    )
    const polar = smoothstep(0.8, 0.98, Math.abs(py))
    c = mixColor(c, hex(0xc9f1f5), polar * 0.3)
    return { r: c[0], g: c[1], b: c[2], height: clamp(0.5 + (turb - 0.5) * 0.3) }
  })
  return {
    map,
    bumpMap,
    bumpScale: 0.008,
    roughness: 0.6,
    atmosphere: { color: '#a8e4ef', intensity: 0.7 },
    clouds: null,
  }
}

function neptune() {
  const spot = { lat: -0.42, lon: 2.6, rx: 0.26, ry: 0.11 }
  const { map, bumpMap } = createMap(512, (px, py, pz) => {
    const warp = fbm(px * 1.3 + 2, py * 2.2, pz * 1.3, 4, 2, 0.5, 101)
    const turb = fbm(px * 4 + warp, py * 5, pz * 4 + warp, 5, 2, 0.5, 102)
    const lat = py + (warp - 0.5) * 0.06
    const m = clamp(
      0.5 + Math.sin(lat * Math.PI * 3.5) * 0.12 + Math.sin(lat * Math.PI * 8) * 0.05 + (turb - 0.5) * 0.2,
    )
    let c = gradient(
      [
        [0, hex(0x1d3f9e)],
        [0.45, hex(0x2f5fc9)],
        [0.75, hex(0x4a7ee0)],
        [1, hex(0x6a97e8)],
      ],
      m,
    )

    // Great Dark Spot
    const latAngle = Math.asin(clamp(py, -1, 1))
    let lon = Math.atan2(pz, px)
    let dlon = lon - spot.lon
    while (dlon > Math.PI) dlon -= Math.PI * 2
    while (dlon < -Math.PI) dlon += Math.PI * 2
    const dx = (dlon * Math.cos(latAngle)) / spot.rx
    const dy = (latAngle - spot.lat) / spot.ry
    const sd = Math.sqrt(dx * dx + dy * dy)
    if (sd < 1.1) {
      const blend = 1 - smoothstep(0.65, 1.1, sd)
      c = mixColor(c, hex(0x152f7a), blend * 0.85)
    }

    // high-altitude white cirrus streaks
    const streak = fbm(px * 7 + warp * 2, py * 16, pz * 7 + warp * 2, 5, 2, 0.55, 103)
    const cirrus = smoothstep(0.6, 0.76, streak) * 0.55
    c = mixColor(c, hex(0xd6e5ff), cirrus)

    return { r: c[0], g: c[1], b: c[2], height: clamp(0.5 + (turb - 0.5) * 0.4) }
  })
  return {
    map,
    bumpMap,
    bumpScale: 0.012,
    roughness: 0.65,
    atmosphere: { color: '#5b8cff', intensity: 0.8 },
    clouds: null,
  }
}

function luna() {
  const craters = makeCraters(120, 111, 0.025, 0.2)
  const { map, bumpMap } = createMap(512, (px, py, pz) => {
    const big = fbm(px * 2.2 + 8, py * 2.2, pz * 2.2, 5, 2, 0.5, 112) // maria
    const fine = fbm(px * 10, py * 10, pz * 10, 4, 2, 0.5, 113)
    const cr = craterDelta(craters, px, py, pz)
    const maria = smoothstep(0.54, 0.68, big)
    let shade = clamp(0.72 + (fine - 0.5) * 0.14 + cr)
    shade = lerp(shade, shade * 0.68, maria * 0.85)
    const height = clamp(0.5 + (fine - 0.5) * 0.4 + cr * 1.4)
    return { r: shade * 255, g: shade * 252, b: shade * 246, height }
  })
  return { map, bumpMap, bumpScale: 0.06, roughness: 1, atmosphere: null, clouds: null }
}

// Fictional world: violet rock, bioluminescent teal seas and glowing cracks
function xenara() {
  const sea = 0.545
  const { map, bumpMap, emissiveMap } = createMap(1024, (px, py, pz) => {
    const e = fbm(px * 1.8 + 11, py * 1.8, pz * 1.8, 6, 2, 0.5, 301)
    const detail = fbm(px * 6.5, py * 6.5, pz * 6.5, 5, 2, 0.5, 302)
    const cont = e + (detail - 0.5) * 0.12
    const swirl = fbm(px * 4.2 + 5, py * 4.2, pz * 4.2 - 3, 4, 2, 0.5, 303)

    let c
    let er = 0
    let eg = 0
    let eb = 0
    let height

    if (cont < sea) {
      const depthT = smoothstep(sea - 0.2, sea, cont)
      c = gradient(
        [
          [0, hex(0x052a3a)],
          [0.5, hex(0x0b5f6e)],
          [0.85, hex(0x16b8ad)],
          [1, hex(0x3ef0d6)],
        ],
        depthT,
      )
      // bioluminescent sea with ripple veins
      const vein = fbm(px * 7 + swirl * 2, py * 9, pz * 7 + swirl * 2, 4, 2, 0.55, 304)
      const pulse = smoothstep(0.45, 0.72, vein)
      const glow = (0.22 + 0.55 * depthT) * (0.35 + 0.65 * pulse)
      er = 40 * glow
      eg = 238 * glow
      eb = 204 * glow
      height = 0.22 + depthT * 0.25
    } else {
      const land = clamp((cont - sea) / (0.78 - sea))
      c = gradient(
        [
          [0.0, hex(0x3a2068)],
          [0.3, hex(0x5a2f8f)],
          [0.62, hex(0x7c46ab)],
          [0.85, hex(0xb07fd6)],
          [1.0, hex(0xe3c6f7)],
        ],
        land,
      )
      // glowing cracking veins on the land
      const crack = 1 - smoothstep(0.0, 0.045, Math.abs(swirl - 0.5))
      const crackGlow = crack * (0.35 + 0.65 * land)
      c = mixColor(c, hex(0x5cf5dc), crack * 0.85)
      er = 55 * crackGlow
      eg = 245 * crackGlow
      eb = 210 * crackGlow
      height = 0.5 + land * 0.5
    }

    // lavender polar caps
    const ice = smoothstep(0.86, 0.95, Math.abs(py) + (detail - 0.5) * 0.1)
    c = mixColor(c, hex(0xd9c8ff), ice * 0.85)
    er *= 1 - ice * 0.6
    eg *= 1 - ice * 0.6
    eb *= 1 - ice * 0.6

    return { r: c[0], g: c[1], b: c[2], er, eg, eb, height }
  })

  const clouds = createAlphaMap(1024, (px, py, pz) => {
    const swirl = fbm(px * 1.4 + 3, py * 2.2, pz * 1.4, 4, 2, 0.5, 305)
    const c = fbm(px * 2.4 + swirl * 1.6, py * 3.6 + swirl * 0.5, pz * 2.4 + swirl * 1.6, 5, 2, 0.55, 306)
    return smoothstep(0.55, 0.74, c) * 0.8
  })

  return {
    map,
    bumpMap,
    emissiveMap,
    emissiveIntensity: 0.9,
    bumpScale: 0.055,
    roughness: 0.78,
    atmosphere: { color: '#8f7bff', intensity: 1.2 },
    clouds,
    cloudColor: '#d7b8ff',
    cloudOpacity: 0.7,
  }
}

const BUILDERS = {
  Mercurio: mercury,
  Venus: venus,
  Tierra: earth,
  Marte: mars,
  Júpiter: jupiter,
  Saturno: saturn,
  Urano: uranus,
  Neptuno: neptune,
  Luna: luna,
  Xenara: xenara,
}

const cache = new Map()

export function buildPlanetTextures(name) {
  if (cache.has(name)) return cache.get(name)
  const builder = BUILDERS[name] || mercury
  const result = builder()
  cache.set(name, result)
  return result
}

// -------------------------------------------------------------
// Saturn rings (radial RGBA texture)
// -------------------------------------------------------------
export function createRingTexture() {
  const w = 1024
  const h = 1
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(w, h)

  const seg = (t, a, b, edge = 0.008) => smoothstep(a - edge, a + edge, t) * (1 - smoothstep(b - edge, b + edge, t))

  for (let x = 0; x < w; x++) {
    const t = (x + 0.5) / w

    // Relative opacity of the different rings
    let a = 0.1 * seg(t, 0.02, 0.19, 0.012) // C ring (faint)
    a += 0.26 * seg(t, 0.1, 0.19, 0.012) // inner C ring denser
    a += 0.9 * seg(t, 0.21, 0.55, 0.006) // B ring (bright, dense)
    a += 0.66 * seg(t, 0.615, 0.9, 0.006) // A ring
    a += 0.45 * seg(t, 0.958, 0.968, 0.003) // F ring (thin)
    // Cassini division
    a *= 1 - 0.92 * seg(t, 0.558, 0.612, 0.004)
    // Encke gap
    a *= 1 - 0.85 * seg(t, 0.855, 0.867, 0.002)
    // fine ringlets
    a *= 0.82 + 0.13 * Math.sin(t * 900) + 0.07 * Math.sin(t * 233 + 1.3) + 0.05 * Math.sin(t * 60)
    a = clamp(a)

    // Color: C ring browner, B ring creamy gold, A ring slightly greyer
    let col = [224, 205, 168]
    col = mixColor(col, [172, 154, 126], seg(t, 0.02, 0.2, 0.02) * 0.65)
    col = mixColor(col, [206, 188, 156], seg(t, 0.6, 0.92, 0.02) * 0.4)
    const bright = 0.86 + 0.1 * Math.sin(t * 520 + 2)
    col = [col[0] * bright, col[1] * bright, col[2] * bright]

    const i = x * 4
    img.data[i] = clamp(Math.round(col[0]), 0, 255)
    img.data[i + 1] = clamp(Math.round(col[1]), 0, 255)
    img.data[i + 2] = clamp(Math.round(col[2]), 0, 255)
    img.data[i + 3] = Math.round(a * 255)
  }
  ctx.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// -------------------------------------------------------------
// Sun texture + halo
// -------------------------------------------------------------
export function createSunTexture() {
  const w = 512
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const phi = ((y + 0.5) / h) * Math.PI
    const sp = Math.sin(phi)
    const cp = Math.cos(phi)
    for (let x = 0; x < w; x++) {
      const theta = ((x + 0.5) / w) * Math.PI * 2
      const px = sp * Math.cos(theta)
      const pz = sp * Math.sin(theta)
      const n = fbm(px * 6, cp * 6, pz * 6, 5, 2, 0.55, 201)
      const g = fbm(px * 16, cp * 16, pz * 16, 3, 2, 0.5, 202)
      const t = clamp(0.38 + n * 0.72 + (g - 0.5) * 0.38)
      const c = gradient(
        [
          [0, hex(0xc8500f)],
          [0.35, hex(0xf28a1e)],
          [0.65, hex(0xffc247)],
          [0.88, hex(0xffe9a0)],
          [1, hex(0xfff7d6)],
        ],
        t,
      )
      const i = (y * w + x) * 4
      img.data[i] = c[0]
      img.data[i + 1] = c[1]
      img.data[i + 2] = c[2]
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function createHaloTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,244,214,1)')
  g.addColorStop(0.18, 'rgba(255,220,150,0.75)')
  g.addColorStop(0.4, 'rgba(255,160,70,0.28)')
  g.addColorStop(0.7, 'rgba(255,110,30,0.08)')
  g.addColorStop(1, 'rgba(255,90,20,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
