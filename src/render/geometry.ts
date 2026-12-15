import {
  BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Frustum, Group, InstancedMesh, Matrix4, Object3D, Sphere,
  Vector3, type Camera, type Material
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
type Instance = { transform: Matrix4, tint: Color, sphere: Sphere, reach: number }
type Cell = { sphere: Sphere, reach: number, items: Instance[] }
type Batch = {
  geometry: BufferGeometry, material: Material, cells: Map<number, Cell>, size: number
}
type DrawList = { mesh: InstancedMesh, far?: InstancedMesh, cells: Cell[] }

function ready(mesh:InstancedMesh,count:number) {
  mesh.visible=count>0
  mesh.count=count
  if(!count) return
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor!]) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,count*attr.itemSize)
    attr.needsUpdate=true
  }
}

/**
 * Broad-phase cells keep the cost of visibility testing independent of world
 * detail elsewhere. Compact only the visible transforms into one instance
 * buffer per model, with a different pass for the infrequent sun shadow.
 */
export class Patches extends Group {
  private batches = new Map<number, Batch>()
  private objects: DrawList[] = []
  private proxies = new Map<BufferGeometry, BufferGeometry>()
  simplify(near:BufferGeometry, far:BufferGeometry) { this.proxies.set(near,far) }
  private frustum = new Frustum()
  private view = new Matrix4()
  put(geometry: BufferGeometry, material: Material, color: Tint, reach: number,
    x: number, y: number, z: number, sx: number, sy = sx, sz = sx, yaw=0, tilt=0, roll=0) {
    const id = geometry.id * 65536 + material.id
    let batch = this.batches.get(id)
    if (!batch) {
      batch = { geometry, material, cells:new Map(), size:0 }
      this.batches.set(id,batch)
      if(!geometry.boundingSphere) geometry.computeBoundingSphere()
    }
    const key=Math.floor(x/16)+1024*Math.floor(z/16)
    let cell=batch.cells.get(key)
    if(!cell) {
      cell={ sphere:new Sphere(), reach:0, items:[] }
      batch.cells.set(key,cell)
    }
    temp.position.set(x,y,z)
    temp.scale.set(sx,sy,sz)
    temp.rotation.set(tilt,yaw,roll,'YXZ')
    temp.updateMatrix()
    const sphere=geometry.boundingSphere!.clone().applyMatrix4(temp.matrix)
    // Allow room for kelp tips which bend in the vertex shader.
    if(material.name==='plant') sphere.radius+=.7
    const range=Math.min(reach, 23 + Math.max(sx,sy,sz)*28)
    cell.sphere.union(sphere)
    cell.reach=Math.max(cell.reach,range)
    cell.items.push({ transform:temp.matrix.clone(), tint:typeof color === 'number'?rgb(color):color, sphere, reach:range })
    batch.size++
  }
  build() {
    const create=(geometry:BufferGeometry,material:Material,size:number)=>{
      const mesh=new InstancedMesh(geometry,material,size)
      mesh.frustumCulled=false
      mesh.setColorAt(0,new Color())
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.instanceColor!.setUsage(DynamicDrawUsage)
      mesh.matrixAutoUpdate=false
      this.add(mesh)
      return mesh
    }
    for (const {geometry, material, cells, size} of this.batches.values()) {
      const proxy=this.proxies.get(geometry)
      const mesh=create(geometry,material,size)
      const far=proxy? create(proxy,material,size) : undefined
      this.objects.push({mesh,far,cells:[...cells.values()]})
    }
    this.batches.clear()
  }
  cull(camera: Camera, eye: Vector3, scale: number, shadow: boolean) {
    const frustum=this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const detail=shadow ? 9 : 18*scale*scale
    for (const {mesh,far,cells} of this.objects) {
      let count=0, distant=0
      for (const {sphere,reach,items} of cells) {
        if(sphere.center.distanceToSquared(eye)>(reach*scale+sphere.radius)**2 || !frustum.intersectsSphere(sphere)) continue
        for (const item of items) {
          const s=item.sphere
          if(shadow && s.radius<.63) continue
          const d2=s.center.distanceToSquared(eye)
          if(d2>(item.reach*scale+s.radius)**2 || !frustum.intersectsSphere(s)) continue
          if(far && d2>(detail+Math.min(s.radius*3,11)*scale)**2) {
            far.setMatrixAt(distant,item.transform)
            far.setColorAt(distant++,item.tint)
          } else {
            mesh.setMatrixAt(count,item.transform)
            mesh.setColorAt(count++,item.tint)
          }
        }
      }
      ready(mesh,count)
      if(far) ready(far,distant)
    }
  }
}
