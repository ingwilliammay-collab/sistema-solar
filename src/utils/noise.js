// Deterministic 3D value noise + fbm.
// Sampling it with 3D coordinates on a sphere gives seamless equirectangular
// textures (no visible seam at longitude 0/360).

function hash(ix, iy, iz, seed) {
  let h =
    Math.imul(ix | 0, 374761393) +
    Math.imul(iy | 0, 668265263) +
    Math.imul(iz | 0, 2147483647) +
    Math.imul(seed | 0, 144665)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

export function noise3(x, y, z, seed = 0) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)

  const n000 = hash(ix, iy, iz, seed)
  const n100 = hash(ix + 1, iy, iz, seed)
  const n010 = hash(ix, iy + 1, iz, seed)
  const n110 = hash(ix + 1, iy + 1, iz, seed)
  const n001 = hash(ix, iy, iz + 1, seed)
  const n101 = hash(ix + 1, iy, iz + 1, seed)
  const n011 = hash(ix, iy + 1, iz + 1, seed)
  const n111 = hash(ix + 1, iy + 1, iz + 1, seed)

  const x00 = n000 + (n100 - n000) * ux
  const x10 = n010 + (n110 - n010) * ux
  const x01 = n001 + (n101 - n001) * ux
  const x11 = n011 + (n111 - n011) * ux
  const y0 = x00 + (x10 - x00) * uy
  const y1 = x01 + (x11 - x01) * uy
  return y0 + (y1 - y0) * uz
}

export function fbm(x, y, z, octaves = 5, lacunarity = 2, gain = 0.5, seed = 0) {
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + i * 131)
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return sum / norm
}
