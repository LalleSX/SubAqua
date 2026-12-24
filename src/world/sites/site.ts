import { Euler, Group, Quaternion, Vector3 } from 'three'
import { Model, type Finish, type XYZ } from '../../render/model.ts'
import type { Ocean } from '../../render/ocean.ts'
import type { Plankton } from '../../render/particles.ts'
import { seabed, titanic, trenchDistance, type Site } from '../chart.ts'
import { random } from '../math.ts'
import type { Bathymetry } from '../navigation.ts'

export const polar = (a:number, r:number, y:number):XYZ => [Math.sin(a)*r, y, Math.cos(a)*r]

/** All coordinates in a landmark are relative to its bed, including collision
 * shapes and light sources. This keeps them together when the chart changes. */
export class SiteModel extends Model {
  scene = new Group()
  animated = new Group()
  location: Site
  floor: Bathymetry
  ocean: Ocean
  plankton: Plankton
  rng: () => number
  private stone
  private growth
  private lit
  private flicker
  private updateList: ((time:number,active:boolean,complete:boolean)=>void)[] = []

  constructor(ocean: Ocean, floor: Bathymetry, plankton: Plankton, location: Site, seed:number) {
    super()
    this.location=location
    this.ocean=ocean
    this.floor=floor
    this.plankton=plankton
    this.rng=random(seed)
    const {x,z}=location.position
    this.scene.position.set(x,seabed(x,z),z)
    this.scene.name=location.name
    this.animated.name=location.name+' · motion'
    this.stone=ocean.material('ruin',{double:true, gloss:.14})
    this.growth=ocean.material('reef',{double:true})
    this.lit=ocean.material('emitter',{emission:1.55})
    this.flicker=ocean.material('emitter',{emission:1.2, pattern:`
      glow *= .82+.21*sin(time*1.73+worldPos.y*.73+worldPos.z*.53);
    `})
  }
  ruin(tint:number):Finish { return [this.stone,tint] }
  reef(tint:number):Finish { return [this.growth,tint] }
  light(tint:number):Finish { return [this.lit,tint] }
  pulse(tint:number):Finish { return [this.flicker,tint] }
  world(at:XYZ) {
    return new Vector3(...at).applyQuaternion(this.scene.quaternion).add(this.scene.position)
  }
  bed(x:number,z:number) {
    const p=this.world([x,0,z])
    return seabed(p.x,p.z)-p.y
  }
  solid(at:XYZ,rx:number,ry=rx,rz=rx) {
    const p=this.world(at)
    this.floor.add(p.x,p.y,p.z,rx,ry,rz)
  }
  box(at:XYZ, size:XYZ, angle:XYZ=[0,0,0]) {
    const rotation=new Quaternion().setFromEuler(new Euler(...angle,'YXZ')).premultiply(this.scene.quaternion)
    this.floor.addBox(this.world(at),new Vector3(...size),rotation)
  }
  flare(at:XYZ,size:number,tint:number,light=.66) {
    this.plankton.glows.push({p:this.world(at),size,tint,light})
  }
  motion(fn:(time:number,active:boolean,complete:boolean)=>void) { this.updateList.push(fn) }
  assemble() {
    this.finish(this.scene)
    this.animated.position.copy(this.scene.position)
    this.animated.quaternion.copy(this.scene.quaternion)
    this.ocean.static.add(this.scene)
    this.ocean.dynamic.add(this.animated)
  }
  update(time:number, active:boolean, complete:boolean) {
    const eye=this.ocean.camera.position
    const near=this.location===titanic
      ? Math.hypot(trenchDistance(eye.x,eye.z),eye.y-this.scene.position.y)<135
      : eye.distanceToSquared(this.scene.position)<121**2
    this.scene.visible=this.animated.visible=near
    if(!near) return
    this.flicker.uniforms.emission.value=complete?2.45:active?1.95:1.27
    for (const tick of this.updateList) tick(time,active,complete)
  }
}
