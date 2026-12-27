import { Quaternion, Vector3 } from 'three'
import { CENTER_Z, RADIUS, START, bearing, inChart, seabed, titanic, trench, trenchDistance } from './chart.ts'
import { clamp, damp, mix, wrapAngle } from './math.ts'
import { stops } from './portraits.ts'

type Box = { center: Vector3, half: Vector3, rotation: Quaternion, inverse: Quaternion }
type Obstacle = { x: number, y: number, z: number, rx: number, ry: number, rz: number, box?: Box }
const cell = (x: number) => Math.floor(x / 16)
const key = (x: number, z: number) => x + z * 1024
const normal = new Vector3()
const cameraProbe = new Vector3()
const local = new Vector3()
const nearest = new Vector3()
const surfaceLimit = -1.65

// Solve the steep part of the height field for its radius. Treating it as
// ordinary seabed would lift the sub hundreds of metres in a single frame.
function wallRadius(y:number) {
  return mix(trench.rim,trench.base,clamp((-y-trench.lip)/(trench.depth-trench.lip)))
}

// Closest point on an oriented hull, wall or plinth. Leave the outward normal
// in world space so a glancing contact preserves the boat's tangential speed.
function boxDistance(p: Vector3, box: Box) {
  const { center, half, rotation, inverse } = box
  local.subVectors(p,center).applyQuaternion(inverse)
  nearest.set(clamp(local.x,-half.x,half.x), clamp(local.y,-half.y,half.y), clamp(local.z,-half.z,half.z))
  normal.subVectors(local,nearest)
  const distance=normal.length()
  if (distance>1e-8) {
    normal.multiplyScalar(1/distance).applyQuaternion(rotation)
    return distance
  }
  const dx=half.x-Math.abs(local.x), dy=half.y-Math.abs(local.y), dz=half.z-Math.abs(local.z)
  if (dx<=dy && dx<=dz) normal.set(Math.sign(local.x)||1,0,0)
  else if (dy<=dz) normal.set(0,Math.sign(local.y)||1,0)
  else normal.set(0,0,Math.sign(local.z)||1)
  normal.applyQuaternion(rotation)
  return -Math.min(dx,dy,dz)
}

// A shared broad phase for the pilot and the chase camera. The hull can slide along
// outcrops and the camera can retract without clipping through the arch overhead.
export class Bathymetry {
  private bins = new Map<number, Obstacle[]>()
  add(x: number, y: number, z: number, rx: number, ry = rx, rz = rx) {
    this.insert({ x, y, z, rx, ry, rz })
  }
  addBox(center: Vector3, size: Vector3, rotation = new Quaternion()) {
    const half=size.clone().multiplyScalar(.5)
    const r=half.length()
    this.insert({ x:center.x,y:center.y,z:center.z,rx:r,ry:r,rz:r,
      box:{center:center.clone(), half, rotation:rotation.clone(), inverse:rotation.clone().invert()} })
  }
  private insert(obstacle: Obstacle) {
    const {x,z,rx,rz}=obstacle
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
    if (p.y < -trench.lip && trenchDistance(p.x,p.z)+r>wallRadius(p.y)) return true
    const entries = this.at(p)
    if (!entries) return false
    return entries.some(o => o.box ? boxDistance(p,o.box)<r :
      ((p.x - o.x) / (o.rx + r)) ** 2 + ((p.y - o.y) / (o.ry + r)) ** 2 + ((p.z - o.z) / (o.rz + r)) ** 2 < 1)
  }

  cameraReach(origin: Vector3, desired: Vector3) {
    const count = Math.ceil(origin.distanceTo(desired) / .34)
    for (let i = 1; i <= count; i++) {
      cameraProbe.lerpVectors(origin, desired, i / count)
      // Near the boat, clear enough of the sightline to see the propellers.
      // Taper the probe towards the lens so it can still fit under a low arch.
      const radius=.71+Math.min(.59,i*.16)*(1-i/count)
      if (this.blocked(cameraProbe,radius)) return (i-1)/count
    }
    return 1
  }

  slide(p: Vector3, width:number, height:number, velocity?: Vector3) {
    const entries = this.at(p)
    if (entries) for (const o of entries) {
      if (o.box) {
        const distance=boxDistance(p,o.box)
        const clearance=width+(height-width)*Math.abs(normal.y)
        if (distance<clearance) {
          p.addScaledVector(normal,clearance-distance)
          velocity?.addScaledVector(normal, -Math.min(0,velocity.dot(normal)))
        }
        continue
      }
      const rx = o.rx+width, ry=o.ry+height, rz=o.rz+width
      const nx = (p.x - o.x) / rx, ny = (p.y - o.y) / ry, nz = (p.z - o.z) / rz
      const d2 = nx * nx + ny * ny + nz * nz
      if (d2 >= 1) continue
      if (d2 < 1e-8) { p.y = o.y + ry; continue }
      const invD = 1 / Math.sqrt(d2)
      p.set(o.x + nx * rx * invD, o.y + ny * ry * invD, o.z + nz * rz * invD)
      normal.set(nx / rx, ny / ry, nz / rz).normalize()
      velocity?.addScaledVector(normal, -Math.min(0, velocity.dot(normal)))
    }
  }

  resolve(p: Vector3, velocity: Vector3) {
    this.slide(p,1.35,1,velocity)
    // The aft section extends north of the circular reef. Follow its walls
    // at depth, and use the nearer of the two boundaries at the surface.
    const reefGap=RADIUS-Math.hypot(p.x,p.z-CENTER_Z)
    const r=trenchDistance(p.x,p.z)
    const inShaft=p.y < -trench.lip && r<=trench.rim
    const trenchGap=(inShaft?wallRadius(p.y)-1.35:trench.rim)-r
    const gap=inShaft?trenchGap:Math.max(trenchGap,reefGap)
    if(gap<0) {
      if(gap===trenchGap) normal.set(p.x-trench.x,0,p.z-clamp(p.z,trench.z-trench.length,trench.z))
      else normal.set(p.x,0,p.z-CENTER_Z)
      normal.normalize()
      p.addScaledVector(normal,gap)
      velocity.addScaledVector(normal,-Math.max(0,velocity.dot(normal)))
    }
    const bottom = seabed(p.x, p.z) + 1.32
    if (p.y < bottom) { p.y = bottom; velocity.y = Math.max(velocity.y, 0) }
    if (p.y > surfaceLimit) { p.y = surfaceLimit; velocity.y = Math.min(velocity.y, 0) }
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
  peek = 0
  obstructed = 0
  // A slipstream pushes the hull and turns an idle helm downstream.
  stream?:{push:Vector3,heading:number,pitch:number,strength:number}
  rush = 0
  private target = new Vector3()
  private incoming = new Vector3()
  private alignment?: Vector3
  private alignTime=0
  cableStop?:number
  get nextStop() { return stops.find(depth=>depth>5-this.position.y)??-titanic.position.y }
  ride() {
    const p=this.position
    if(Math.hypot(p.x-trench.x,p.z-trench.z)>6 || p.y<=titanic.position.y+60)return
    this.face()
    this.cableStop=this.nextStop
    this.velocity.set(0,0,0)
  }
  releaseLine() {
    if(!this.cableStop)return
    this.cableStop=undefined
    this.velocity.set(0,0,0)
  }
  get speed() { return this.velocity.length() }
  get atEdge() { return this.position.y>=-trench.lip && !inChart(this.position.x,this.position.z,6) }

  aim(dx: number, dy: number) {
    if(dx||dy)this.releaseLine()
    this.alignment=undefined
    this.heading = wrapAngle(this.heading + dx)
    this.pitch = clamp(this.pitch + dy, -1.16, 1.16)
  }
  // A single, interruptible turn. A moving contact keeps its live bearing
  // while the bow swings around. The pilot always controls thrust and depth.
  face(destination?:Vector3) {
    this.alignment=destination
    this.alignTime=0
    if(destination)this.turn=0
  }
  private align(point:Vector3,dt:number) {
    const gap=Math.hypot(point.x-this.position.x,point.z-this.position.z)
    const yaw=gap<.5?0:wrapAngle(bearing(this.position,point)-this.heading)
    const tilt=clamp(Math.atan2(point.y-this.position.y,gap),-1.16,1.16)-this.pitch
    // Even a small residual pitch drifts off depth on a long, level approach.
    if(Math.max(Math.abs(yaw),Math.abs(tilt))<.006) {
      this.aim(yaw,tilt)
      return
    }
    const k=1-Math.exp(-7.3*dt)
    this.heading=wrapAngle(this.heading+clamp(yaw*k,-1.98*dt,1.98*dt))
    this.pitch+=clamp(tilt*k,-1.26*dt,1.26*dt)
    this.alignTime+=dt
    if(this.alignTime>=2.6)this.face()
  }
  home() {
    this.releaseLine()
    this.face()
    this.position.copy(START)
    this.velocity.set(0, 0, 0)
    this.stream=undefined
    this.heading = this.pitch = this.bank = this.turn = this.drive = this.peek = this.obstructed = 0
  }
  step(input: HelmInput, dt: number, floor: Bathymetry, current?:Vector3, glide=false) {
    if(input.thrust||input.heave||input.steer||input.tilt)this.releaseLine()
    this.turn = damp(this.turn, input.steer, 7.8, dt)
    if(this.cableStop) {
      this.heading=damp(wrapAngle(this.heading),0,2,dt)
      this.pitch=damp(this.pitch,0,2,dt)
    } else if(this.alignment&&!input.steer&&!input.tilt)this.align(this.alignment,dt)
    else this.aim(this.turn * 1.36 * (1+.35*(this.stream?.strength??0)) * dt, input.tilt * dt)
    const power = input.thrust * (input.boost ? 15 : 7.5) * (input.thrust < 0 ? .66 : 1)
    const horizontal = power * Math.cos(this.pitch)
    const sin=Math.sin(this.heading), cos=Math.cos(this.heading)
    this.target.set(sin * horizontal, Math.sin(this.pitch) * power +
      input.heave * (input.boost ? 10 : 5), -cos * horizontal).clampLength(0, input.boost ? 15 : 8.5)
    if(this.cableStop) {
      const gap=this.position.y+this.cableStop
      this.target.set(trench.x-this.position.x,-Math.min(48,gap*1.35),trench.z-this.position.z)
    } else if(current) {
      // The side thrusters counter most of the crossflow on a long bearing.
      // Leave more head/tail current along the keel, and trim both at idle.
      if(glide)this.target.add(current)
      else {
        const thrust=Math.abs(input.thrust)
        const cross=(current.x*cos+current.z*sin)*.46*thrust
        this.target.addScaledVector(current,.64*thrust)
        this.target.x-=cos*cross
        this.target.z-=sin*cross
      }
    }
    if(this.stream&&!this.cableStop) {
      const {push,heading,pitch,strength}=this.stream
      const k=1-Math.exp(-.9*strength*dt)
      if(!input.steer)this.heading=wrapAngle(this.heading+wrapAngle(heading-this.heading)*k)
      if(!input.tilt)this.pitch+=(pitch-this.pitch)*k
      this.target.add(push)
    }
    this.velocity.lerp(this.target, 1 - Math.exp(-dt * (this.target.lengthSq() > .001 ? 3 : 4.1)))
    this.bank = damp(this.bank, -this.turn * (.09 + .13 * clamp(this.speed / 8)), 4.2, dt)
    this.drive = damp(this.drive, power / 7.5, 3.8, dt)
    this.position.addScaledVector(this.velocity, dt)
    if(this.cableStop && this.position.y+this.cableStop<.05) {
      this.position.y=-this.cableStop
      this.releaseLine()
    }
    this.incoming.copy(this.velocity)
    floor.resolve(this.position, this.velocity)
    const atSurface=this.position.y===surfaceLimit
    this.peek=clamp(this.peek+dt*(atSurface&&input.heave>0?1.6:-2.3))
    // The depth stop takes over vertical thrust without a collision or a stall.
    if(atSurface) {
      this.incoming.y=Math.min(0,this.incoming.y)
      this.target.y=Math.min(0,this.target.y)
    }
    const stalled=Math.abs(input.thrust)>.46 && this.velocity.dot(this.target)<.26*this.target.lengthSq()
    this.obstructed=stalled?this.obstructed+dt:0
    this.travel += this.speed * dt
    this.deepest = Math.max(this.deepest, -this.position.y)
    return this.incoming.distanceToSquared(this.velocity)
  }
}
