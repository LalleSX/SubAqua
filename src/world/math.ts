export const TAU = 2 * Math.PI
export const DEG = Math.PI / 180
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => t * t * (3 - 2 * t)
export const smooth = (a: number, b: number, x: number) => ease(clamp((x - a) / (b - a)))
export const damp = (a: number, b: number, rate: number, dt: number) => mix(a, b, 1 - Math.exp(-rate * dt))
export const wrapAngle = (r: number) => Math.atan2(Math.sin(r), Math.cos(r))
export const heading = (r: number) => Math.round((r / DEG % 360 + 360) % 360) % 360

export function random(seed: number) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0
    let x = Math.imul(seed ^ seed >>> 15, seed | 1)
    x ^= x + Math.imul(x ^ x >>> 7, x | 61)
    return ((x ^ x >>> 14) >>> 0) / 4294967296
  }
}

function hash(i: number, j: number) {
  let x = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801)
  x = Math.imul(x ^ x >>> 16, 0x7feb352d)
  x = Math.imul(x ^ x >>> 15, 0x846ca68b)
  return ((x ^ x >>> 16) >>> 0) / 4294967296
}

// Periods must be powers of two. Used by both the bathymetry and the tile textures.
export function noise(x: number, y: number, mask = 0xffff) {
  const i = Math.floor(x), j = Math.floor(y)
  const u = ease(x - i), v = ease(y - j)
  return mix(
    mix(hash(i & mask, j & mask), hash((i + 1) & mask, j & mask), u),
    mix(hash(i & mask, (j + 1) & mask), hash((i + 1) & mask, (j + 1) & mask), u), v)
}
export function ridgeNoise(x: number, z: number) {
  return noise(x, z) * .58 + noise(x * 2.1, z * 2.1) * .29 + noise(x * 4.3, z * 4.3) * .13
}
