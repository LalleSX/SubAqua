import {
  BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Object3D,
  Vector3, type Material
} from 'three'
import { rgb } from './ocean.ts'
import { TAU } from '../world/math.ts'

const v = new Vector3()
const normal = new Vector3()
const tangent = new Vector3()
const binormal = new Vector3()
const offset = new Vector3()

export type Tint = number | Color

/** Indexed, vertex-painted surfaces. UVs are also used as local animation weights. */
export class Sculpt {
  vertices: number[] = []
  colors: number[] = []
  uvs: number[] = []
  indices: number[] = []

  point(x: number, y: number, z: number, c: Tint, u = 0, t = 0) {
    this.vertices.push(x,y,z)
    const col = typeof c === 'number' ? rgb(c) : c
    this.colors.push(col.r,col.g,col.b)
    this.uvs.push(u,t)
    return this.vertices.length / 3 - 1
  }
  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a,b,d,b,c,d)
  }
  bridge(first: number, second: number, count: number) {
    for (let j = 0; j < count; j++) {
      const k = (j+1) % count
      this.quad(first+j, first+k, second+k, second+j)
    }
  }
  tube(path: Vector3[], radii: number[], colors: Tint[], sides = 6, weight = 0, glow = 0) {
    // Transport the local normal from ring to ring to keep twisting branches smooth.
    normal.set(0,0,1)
    let prev = 0
    for (let i=0; i<path.length; i++) {
      const center = path[i]
      tangent.subVectors(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]).normalize()
      if (Math.abs(tangent.dot(normal))>.99) normal.set(1,0,0)
      binormal.crossVectors(tangent,normal).normalize()
      normal.crossVectors(binormal,tangent)
      const t = i/(path.length-1)
      const start = this.vertices.length/3
      for (let j=0; j<sides; j++) {
        const a = TAU*j/sides
        v.copy(center).addScaledVector(normal,Math.cos(a)*radii[i]).addScaledVector(binormal,Math.sin(a)*radii[i])
        this.point(v.x,v.y,v.z,colors[Math.min(i,colors.length-1)],glow*t,weight*t)
      }
      if (i) this.bridge(prev,start,sides)
      prev = start
    }
    for (let j=1; j<sides-1; j++) this.indices.push(prev,prev+j,prev+j+1)
  }

  ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number, tint: Tint, rings = 7, sides = 12, glow = 0) {
    let prev = 0
    for (let i=0; i<=rings; i++) {
      const a = (i/rings-.5)*Math.PI
      const start = this.vertices.length/3
      for (let j=0; j<sides; j++) {
        const b = TAU*j/sides
        this.point(x+rx*Math.cos(a)*Math.sin(b),y+ry*Math.sin(a),z+rz*Math.cos(a)*Math.cos(b),tint,glow,i/rings)
      }
      if (i) this.bridge(prev,start,sides)
      prev=start
    }
  }
  finish() {
    const geo = new BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position',new Float32BufferAttribute(this.vertices,3))
    geo.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    geo.setAttribute('uv',new Float32BufferAttribute(this.uvs,2))
    geo.computeVertexNormals()
    return geo
  }
}

export function paint(geometry: BufferGeometry, sample: (p: Vector3, idx: number) => Tint) {
  const pos = geometry.getAttribute('position')
  const colors = new Float32BufferAttribute(new Float32Array(pos.count*3),3)
  for (let i=0; i<pos.count; i++) {
    offset.fromBufferAttribute(pos,i)
    const color = sample(offset,i)
    const c = typeof color === 'number' ? rgb(color) : color
    colors.setXYZ(i,c.r,c.g,c.b)
    pos.setXYZ(i,offset.x,offset.y,offset.z)
  }
  geometry.setAttribute('color',colors)
  return geometry
}

const temp = new Object3D()
type Batch = { geometry: BufferGeometry, material: Material, positions: Matrix4[], tints: Color[], reach: number }

/** Group identical meshes in spatial cells, keeping draw calls and offscreen work bounded. */
export class Patches extends Group {
  private cells = new Map<string, Batch>()
  private objects: { mesh: InstancedMesh, center: Vector3, reach: number }[] = []
  put(geometry: BufferGeometry, material: Material, color: Tint, reach: number,
    x: number, y: number, z: number, sx: number, sy = sx, sz = sx, yaw=0, tilt=0, roll=0) {
    const id = [geometry.id,material.id,Math.floor(x/36),Math.floor(z/36),reach].join('/')
    let batch = this.cells.get(id)
    if (!batch) {
      batch = { geometry, material, positions: [], tints: [], reach }
      this.cells.set(id,batch)
    }
    temp.position.set(x,y,z)
    temp.scale.set(sx,sy,sz)
    temp.rotation.set(tilt,yaw,roll,'YXZ')
    temp.updateMatrix()
    batch.positions.push(temp.matrix.clone())
    batch.tints.push(typeof color === 'number' ? rgb(color) : color)
  }
  build() {
    for (const {geometry, material, positions, tints, reach} of this.cells.values()) {
      const mesh = new InstancedMesh(geometry,material,positions.length)
      for (let i=0; i<positions.length; i++) {
        mesh.setMatrixAt(i, positions[i])
        mesh.setColorAt(i,tints[i])
      }
      mesh.computeBoundingSphere()
      const box = mesh.boundingSphere!
      this.add(mesh)
      this.objects.push({mesh, center: box.center, reach: reach + box.radius})
    }
    this.cells.clear()
  }
  cull(eye: Vector3, scale: number) {
    for (const {mesh, center, reach} of this.objects) {
      mesh.visible = center.distanceToSquared(eye) < (reach*scale)**2
    }
  }
}
