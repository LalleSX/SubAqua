import { Vector3 } from 'three'
import { CENTER_Z, RADIUS, START, seabed } from './chart.ts'
import { clamp, damp, wrapAngle } from './math.ts'

type Obstacle = { x: number, y: number, z: number, rx: number, ry: number, rz: number }
const cell = (x: number) => Math.floor(x / 16)
const key = (x: number, z: number) => x + z * 1024
const normal = new Vector3()
const cameraProbe = new Vector3()

// A shared broad phase for the pilot and the chase camera. The hull can slide along
// outcrops and the camera can retract without clipping through the arch overhead.
export class Bathymetry {
  private bins = new Map<number, Obstacle[]>()
  add(x: number, y: number, z: number, rx: number, ry = rx, rz = rx) {
    const obstacle = { x, y, z, rx, ry, rz }
    for (let a = cell(x - rx - 2); a <= cell(x + rx + 2); a++) {
      for (let b = cell(z - rz - 2); b <= cell(z + rz + 2); b++) {
        const id = key(a, b)
        if (!this.bins.has(id)) this.bins.set(id, [])
        this.bins.get(id)!.push(obstacle)
      }
    }
  }

  private at(p: Vector3) {
    return this.bins.get(key(cell(p.x), cell(p.z)))
  }

  blocked(p: Vector3, r: number) {
    if (p.y > -.4 || p.y < seabed(p.x, p.z) + r) return true
    const entries = this.at(p)
    if (!entries) return false
    return entries.some(o =>
      ((p.x - o.x) / (o.rx + r)) ** 2 + ((p.y - o.y) / (o.ry + r)) ** 2 + ((p.z - o.z) / (o.rz + r)) ** 2 < 1)
  }

  cameraReach(origin: Vector3, desired: Vector3) {
    const count = Math.ceil(origin.distanceTo(desired) / .34)
    for (let i = 1; i <= count; i++) {
      cameraProbe.lerpVectors(origin, desired, i / count)
      if (this.blocked(cameraProbe, .46)) return (i - 1) / count
    }
    return 1
  }

  resolve(p: Vector3, velocity: Vector3) {
    const entries = this.at(p)
    if (entries) for (const o of entries) {
      const rx = o.rx + 1.35, ry = o.ry + 1, rz = o.rz + 1.35
      const nx = (p.x - o.x) / rx, ny = (p.y - o.y) / ry, nz = (p.z - o.z) / rz
      const d2 = nx * nx + ny * ny + nz * nz
      if (d2 >= 1) continue
      if (d2 < 1e-8) { p.y = o.y + ry; continue }
      const invD = 1 / Math.sqrt(d2)
      p.set(o.x + nx * rx * invD, o.y + ny * ry * invD, o.z + nz * rz * invD)
      normal.set(nx / rx, ny / ry, nz / rz).normalize()
      velocity.addScaledVector(normal, -Math.min(0, velocity.dot(normal)))
    }
    const distance = Math.hypot(p.x, p.z - CENTER_Z)
    if (distance > RADIUS) {
      normal.set(p.x, 0, p.z - CENTER_Z).normalize()
      p.addScaledVector(normal, RADIUS - distance)
      velocity.addScaledVector(normal, -Math.max(0, velocity.dot(normal)))
    }
    const bottom = seabed(p.x, p.z) + 1.32
    if (p.y < bottom) { p.y = bottom; velocity.y = Math.max(velocity.y, 0) }
    if (p.y > -1.65) { p.y = -1.65; velocity.y = Math.min(velocity.y, 0) }
  }
}

export type HelmInput = { thrust: number, steer: number, heave: number, tilt: number, boost: boolean }
export const neutral = (): HelmInput => ({ thrust: 0, steer: 0, heave: 0, tilt: 0, boost: false })

export class Pilot {
  position = START.clone()
  velocity = new Vector3()
  heading = 0
  pitch = 0
  bank = 0
  turn = 0
  travel = 0
  deepest = -START.y
  drive = 0
  private target = new Vector3()
  get speed() { return this.velocity.length() }
  get atEdge() { return Math.hypot(this.position.x, this.position.z - CENTER_Z) > RADIUS - 6 }

  aim(dx: number, dy: number) {
    this.heading = wrapAngle(this.heading + dx)
    this.pitch = clamp(this.pitch + dy, -1.16, 1.16)
  }
  home() {
    this.position.copy(START)
    this.velocity.set(0, 0, 0)
    this.heading = this.pitch = this.bank = this.turn = this.drive = 0
  }
  step(input: HelmInput, dt: number, floor: Bathymetry) {
    this.turn = damp(this.turn, input.steer, 7.8, dt)
    this.aim(this.turn * 1.36 * dt, input.tilt * dt)
    const power = input.thrust * (input.boost ? 15 : 7.5) * (input.thrust < 0 ? .66 : 1)
    const horizontal = power * Math.cos(this.pitch)
    this.target.set(Math.sin(this.heading) * horizontal, Math.sin(this.pitch) * power +
      input.heave * (input.boost ? 10 : 5), -Math.cos(this.heading) * horizontal).clampLength(0, input.boost ? 15 : 8.5)
    this.velocity.lerp(this.target, 1 - Math.exp(-dt * (this.target.lengthSq() > .001 ? 3 : 4.1)))
    this.bank = damp(this.bank, -this.turn * (.09 + .13 * clamp(this.speed / 8)), 4.2, dt)
    this.drive = damp(this.drive, power / 7.5, 3.8, dt)
    this.position.addScaledVector(this.velocity, dt)
    floor.resolve(this.position, this.velocity)
    this.travel += this.speed * dt
    this.deepest = Math.max(this.deepest, -this.position.y)
  }
}
