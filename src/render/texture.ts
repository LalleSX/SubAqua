import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { clamp, mix, noise, random, TAU } from '../world/math.ts'

// Accumulate refracted rays on a periodic grid. Fold lines in this mapping make
// the bright, fine caustic filaments. Two different flows animate them in GLSL.
export function makeOceanTexture() {
  const size = 512, mask = size - 1
  const pixels = new Uint8Array(size * size * 4)
  const photons = new Float32Array(size * size)
  const rng = random(1024)
  const index = (x: number, y: number) => (y & mask) * size + (x & mask)
  const waves = Array.from({ length: 19 }, (_, i) => {
    const a = i * 2.4
    const f = 3 + i * .47
    return { x: Math.round(Math.sin(a) * f), y: Math.round(Math.cos(a) * f), phase: rng() * TAU, power: .43 / (f * f) }
  })
  const dx = new Float32Array(photons.length), dy = new Float32Array(photons.length)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size
    const i = index(x, y)
    let nx = 0, ny = 0
    for (const w of waves) {
      const strength = Math.sin((u * w.x + v * w.y) * TAU + w.phase) * w.power
      nx += strength * w.x
      ny += strength * w.y
    }
    dx[i] = nx * size / TAU
    dy[i] = ny * size / TAU
    let h = 0, amp = .53
    for (let f = 4; f <= 256; f *= 2) {
      h += amp * noise(u * f, v * f, f - 1)
      amp *= .50
    }
    pixels[i * 4] = Math.floor(clamp(h) * 255)
    pixels[i * 4 + 1] = Math.floor(clamp(nx * 1.8 + .5) * 255)
    pixels[i * 4 + 2] = Math.floor(clamp(ny * 1.8 + .5) * 255)
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = index(x, y), b = index(x + 1, y), c = index(x, y + 1), d = index(x + 1, y + 1)
    for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) {
      const u = k * .25, v = j * .25
      const px = x + u + mix(mix(dx[a], dx[b], u), mix(dx[c], dx[d], u), v)
      const py = y + v + mix(mix(dy[a], dy[b], u), mix(dy[c], dy[d], u), v)
      const cx = Math.floor(px), cy = Math.floor(py)
      const fx = px - cx, fy = py - cy
      photons[index(cx, cy)] += (1 - fx) * (1 - fy)
      photons[index(cx + 1, cy)] += fx * (1 - fy)
      photons[index(cx, cy + 1)] += (1 - fx) * fy
      photons[index(cx + 1, cy + 1)] += fx * fy
    }
  }
  for (let i = 0; i < photons.length; i++) pixels[4 * i + 3] = 255 * clamp(photons[i] / 84)
  const tex = new DataTexture(pixels, size, size)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}
