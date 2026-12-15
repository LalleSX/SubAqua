import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Euler, Float32BufferAttribute,
  Group, LatheGeometry, Mesh, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
  type Material
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { paint } from './geometry.ts'

export type XYZ = [number, number, number]
export type Finish = [Material, number]

/** Assemble painted parts locally, then weld the draw lists by finish. */
export class Model {
  parts = new Map<Material, BufferGeometry[]>()
  add(geo: BufferGeometry, [material, tint]: Finish, pos: XYZ, turn?: XYZ | Quaternion) {
    if (turn instanceof Quaternion) geo.applyQuaternion(turn)
    else if(turn) geo.applyQuaternion(new Quaternion().setFromEuler(new Euler(...turn,'YXZ')))
    geo.translate(...pos)
    if(!geo.hasAttribute('color')) paint(geo,()=>tint)
    if(!geo.hasAttribute('uv')) geo.setAttribute('uv',new Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count*2),2))
    if(!this.parts.has(material)) this.parts.set(material,[])
    this.parts.get(material)!.push(geo)
  }
  block(at: XYZ, dims: XYZ, finish: Finish, radius = 0, euler?: XYZ) {
    this.add(radius ? new RoundedBoxGeometry(...dims,2,radius) : new BoxGeometry(...dims),finish,at,euler)
  }
  orb(at: XYZ, dims: XYZ, finish: Finish, segments = 20) {
    this.add(new SphereGeometry(1,segments,Math.max(6,segments/2)).scale(...dims),finish,at)
  }
  cyl(at: XYZ, radius: number, height: number, finish: Finish, axis: 'x'|'y'|'z'='y', sides=28, top = radius) {
    this.add(new CylinderGeometry(top,radius,height,sides,1),finish,at,[axis==='z'?Math.PI/2:0,0,axis==='x'?-Math.PI/2:0])
  }
  ring(at: XYZ, radius: number, wire: number, finish: Finish, axis: 'x'|'y'|'z'='z', sides=48) {
    this.add(new TorusGeometry(radius,wire,8,sides),finish,at,[axis==='y'?-Math.PI/2:0,axis==='x'?Math.PI/2:0,0])
  }
  shell(profile: [number,number][], at: XYZ, finish: Finish, height = 1, sides = 48) {
    this.add(new LatheGeometry(profile.map(([z,r])=>new Vector2(r,z)),sides).rotateX(Math.PI/2).scale(1,height,1),finish,at)
  }
  bar(a: XYZ, b: XYZ, radius: number, finish: Finish, sides=8, top = radius) {
    const dir = new Vector3(...b).sub(new Vector3(...a))
    const center = new Vector3(...a).addScaledVector(dir,.5)
    const geo = new CylinderGeometry(top,radius,dir.length(),sides)
    this.add(geo,finish,center.toArray(),new Quaternion().setFromUnitVectors(new Vector3(0,1,0),dir.normalize()))
  }
  hose(path: XYZ[], radius: number, finish: Finish, closed=false, steps=32, sides=8) {
    const spline = new CatmullRomCurve3(path.map(p=>new Vector3(...p)),closed)
    this.add(new TubeGeometry(spline,steps,radius,sides,closed),finish,[0,0,0])
  }
  finish(parent = new Group()) {
    for(const [material,parts] of this.parts) {
      // Rounded boxes use non-indexed triangles. Keep indexed parts compact.
      for (const indexed of [true,false]) {
        const batch=parts.filter(p=>!!p.getIndex()===indexed)
        if (!batch.length) continue
        parent.add(new Mesh(mergeGeometries(batch),material))
      }
    }
    this.parts.clear()
    return parent
  }
}
