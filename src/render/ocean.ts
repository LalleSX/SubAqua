import {
  Color, DepthTexture, DoubleSide, FrontSide, Group, HalfFloatType, LinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PerspectiveCamera, PlaneGeometry,
  Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
  type Camera, type Texture, type IUniform
} from 'three'
import { makeOceanTexture } from './texture.ts'
import water from './water.glsl?raw'
import meshVertex from './mesh.vert?raw'
import meshFragment from './mesh.frag?raw'
import sky from './sky.glsl?raw'
import horizon from './horizon.glsl?raw'
import volume from './volume.glsl?raw'
import composite from './composite.glsl?raw'
import bloom from './bloom.glsl?raw'
import { sites } from '../world/chart.ts'
import { smooth } from '../world/math.ts'

export const rgb = (hex: number) => new Color((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255)
export type Quality = 'high' | 'balanced' | 'low'
type Surface = 'sand' | 'stone' | 'plant' | 'reef' | 'animal' | 'machine' | 'glass' | 'emitter' | 'ruin' | 'label'
type Options = {
  color?: number, emission?: number, gloss?: number, decal?: Texture,
  motion?: string, pattern?: string, double?: boolean, transparent?: boolean, kelp?:boolean,
}
const quad = new PlaneGeometry(2, 2)
const screenVertex = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy,1.,1.); }
`
function screen(fragmentShader: string, uniforms: Record<string, IUniform>, defines: Record<string, number> = {}) {
  const mesh = new Mesh(quad, new ShaderMaterial({
    vertexShader: screenVertex, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false
  }))
  mesh.frustumCulled = false
  return mesh
}

const focus = new Vector3()
const rotation = new Matrix4()

// Each pool adds a little light to the surrounding rock and a tint to the
// water. The ranges overlap gradually when crossing between habitats.
function pool(id:string, lift:number, reach:number, light:number, energy:number, tint:number, mix:number, aft=0) {
  const p=sites.find(s=>s.id===id)!.position.clone()
  p.y+=lift
  p.z-=aft
  return { id,p,reach,light:rgb(light).multiplyScalar(energy),tint:rgb(tint),mix,d:0 }
}
const pools=[
  pool('forest', 2, 24, 0xffc749,.44,0x09866d,.63),
  pool('temple', 1, 21, 0xffdb8e,1.12,0x17a5ab,.24),
  pool('wreck', 4, 27, 0x85ecff,.78,0x0b889a,.27),
  pool('bones', -3, 21, 0x39ffe9,.71,0x0e97a9,.22),
  pool('bloom', -3, 32, 0x755bff,1.46,0x4332aa,.6),
  pool('vents', -5, 28, 0xff4915,2.95,0x5d2739,.3),
  pool('orrery', 0, 29, 0x38dfff,1.87,0x172b87,.52),
  pool('titanic', 13, 69, 0x8bdfff,2.1,0x084963,.32),
  pool('titanic', 5, 58, 0x83c8eb,1.3,0x093d56,.22,39),
  pool('titanic', 9, 52, 0x83e7fa,1.6,0x084963,.25,73),
  pool('titanic', 8, 52, 0x7bbccd,1.4,0x0b3545,.26,110),
  pool('titanic', 10, 59, 0x80e0f9,1.75,0x083b5c,.25,150),
  pool('titanic', 5, 53, 0x85d5ff,1.54,0x084963,.23,194)
]
export class Ocean {
  renderer: WebGLRenderer
  world = new Scene()
  camera = new PerspectiveCamera(56, 1, .12, 340)
  static = new Group()
  dynamic = new Group()
  light = new OrthographicCamera(-87, 87, 87, -87, .1, 420)
  private lastShadow = new Vector3(999,999,999)
  private shadowMap = new WebGLRenderTarget(1,1,{depthTexture: new DepthTexture(1,1)})
  private depthMaterial = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })
  private sky = screen(water + sky, {})
  private picture: WebGLRenderTarget
  private shafts: WebGLRenderTarget
  private blur: WebGLRenderTarget
  private halos: WebGLRenderTarget
  private volume: Mesh<PlaneGeometry, ShaderMaterial>
  private composite: Mesh<PlaneGeometry, ShaderMaterial>
  private horizontal: Mesh<PlaneGeometry, ShaderMaterial>
  private vertical: Mesh<PlaneGeometry, ShaderMaterial>
  private screenCamera = new OrthographicCamera()
  private pixel = new Vector2()
  private quality: Quality = 'high'
  private surfaces=new Set<ShaderMaterial>()
  prepareTerrain?: (camera:Camera, shadow:boolean)=>void
  readonly software: boolean
  private samples:number
  readonly uniforms = {
    tide: { value: makeOceanTexture() }, time: { value: 0 }, sun: { value: new Vector3(.42, .78, -.77).normalize() },
    shadow: { value: this.shadowMap.depthTexture }, sunlight: { value: new Matrix4() }, shadowTexel: { value: 1/3072 },
    viewRay: { value: new Matrix4() }, clipping: { value: new Vector2(this.camera.near, this.camera.far) },
    cameraAxis: { value: new Vector3() }, hull: { value: new Vector3() }, forward: { value: new Vector3(0,0,-1) },
    rightWing: { value: new Vector3(1,0,0) }, lamps: { value: 1 }, pulse: { value: new Vector3() },
    lensTarget: { value: new Vector4(0,0,0,0) },
    // Where animals broke the surface: x, z, age and strength.
    splashes: { value: Array.from({length:4},()=>new Vector4()) },
    radius: { value: -1 }, chorus: { value: 0 }, night: { value: 0 },
    pools: { value: [new Vector4(),new Vector4()] }, lights: { value: [new Color(),new Color()] },
    waterTint: { value: new Vector4() }
  }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance', alpha: false })
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    this.software = !!info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    const type = gl.getExtension('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType
    const supported:Int32Array=gl.getInternalformatParameter(gl.RENDERBUFFER, type===HalfFloatType?gl.RGBA16F:gl.RGBA8,gl.SAMPLES)
    this.samples=Math.max(0,...Array.from(supported).filter(n=>n<=4))
    const target = () => new WebGLRenderTarget(1, 1, { type, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
    this.picture = new WebGLRenderTarget(1, 1, { type, depthTexture: new DepthTexture(1,1) })
    this.shafts = target()
    this.blur = target()
    this.halos = target()
    this.shadowMap.depthTexture!.magFilter = this.shadowMap.depthTexture!.minFilter = NearestFilter
    const shared = { ...this.uniforms, picture: { value: this.picture.texture }, depthTex: { value: this.picture.depthTexture },
      shafts: { value: this.shafts.texture }, halos: { value: this.halos.texture }, pixel: { value: this.pixel }, quality: { value: 1 } }
    this.volume = screen(water + volume, shared, { STEPS: 32 })
    this.horizontal = screen(bloom, { picture: shared.picture, pixel: { value: new Vector2() } }, { EXTRACT: 1 })
    this.vertical = screen(bloom, { picture: { value: this.blur.texture }, pixel: { value: new Vector2() } })
    this.composite = screen(water + horizon + composite, shared)
    this.sky.material.uniforms = this.uniforms
    // Fill only the background pixels left by the opaque pass.
    this.sky.material.depthTest=true
    this.sky.renderOrder=10000
    this.world.add(this.sky, this.static, this.dynamic)
    this.renderer.info.autoReset = false
  }

  material(kind: Surface, opts: Options = {}) {
    const material=new ShaderMaterial({
      name: kind,
      defines: { [kind.toUpperCase()]: 1, LOW:this.quality==='low', SOFTWARE:this.cpuLow, KELP: kind==='plant'||!!opts.kelp },
      vertexShader: meshVertex.replace('/* MOTION */', opts.motion ?? ''),
      fragmentShader: water + meshFragment.replace('/* PATTERN */', opts.pattern ?? ''),
      vertexColors: true,
      uniforms: {
        ...this.uniforms, base: { value: rgb(opts.color ?? 0xffffff) }, gloss: { value: opts.gloss ?? .08 },
        emission: { value: opts.emission ?? 0 }, decal: { value: opts.decal ?? null },
        pose: { value: new Vector4() }
      },
      side: opts.double ? DoubleSide : FrontSide,
      transparent: !!opts.transparent, depthWrite: !opts.transparent
    })
    this.surfaces.add(material)
    return material
  }

  resize(w: number, h: number, mode: Quality) {
    this.quality = mode
    const high = mode === 'high', low = mode === 'low'
    for(const material of this.surfaces) {
      if(material.defines.LOW!==low) {
        material.defines.LOW=low
        material.defines.SOFTWARE=this.cpuLow
        material.needsUpdate=true
      }
    }
    if(this.composite.material.defines.SOFTWARE!==this.cpuLow) {
      this.composite.material.defines.SOFTWARE=this.cpuLow
      this.composite.material.needsUpdate=true
    }
    const budget = high ? 8_500_000 : low ? (this.software ? 320_000 : 950_000) : 2_500_000
    const scale = Math.min(Math.sqrt(budget / (w*h)), high ? Math.min(2,devicePixelRatio) : low ? .8 : 1)
    const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale))
    this.camera.aspect = w/h
    this.camera.fov = Math.max(56, Math.min(91, 56/Math.pow(w/h, .54)))
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width,height,false)
    const samples=high&&!this.software&&width*height<=4_300_000?this.samples:0
    if(samples!==this.picture.samples) {
      this.picture.dispose()
      this.picture.samples=samples
    }
    this.picture.setSize(width,height)
    this.pixel.set(1/width, 1/height)
    const fraction = high ? .5 : low ? .25 : .375
    this.shafts.setSize(Math.ceil(width*fraction), Math.ceil(height*fraction))
    const bw = Math.ceil(width/5), bh = Math.ceil(height/5)
    this.blur.setSize(bw,bh)
    this.halos.setSize(bw,bh)
    this.horizontal.material.uniforms.pixel.value.set(1/bw,0)
    this.vertical.material.uniforms.pixel.value.set(0,1/bh)
    const steps = high ? 40 : low ? 12 : 24
    if (this.volume.material.defines.STEPS !== steps) {
      this.volume.material.defines.STEPS = steps
      this.volume.material.needsUpdate = true
    }
    const size = high ? 3072 : low ? 1024 : 2048
    if (size !== this.shadowMap.width) {
      this.shadowMap.setSize(size,size)
      this.uniforms.shadowTexel.value = 1/size
      this.lastShadow.set(999,999,999)
    }
    this.composite.material.uniforms.quality.value = low ? 0 : 1
  }

  get detail() { return this.quality }
  get cpuLow() { return this.software&&this.quality==='low' }
  invalidate() { this.lastShadow.set(999,999,999) }
  private illuminate() {
    const {waterTint,lights,pools:centers,chorus}=this.uniforms
    const tone=waterTint.value.set(0,0,0,0)
    for (const pool of pools) {
      pool.d=pool.p.distanceTo(this.camera.position)
      const {r,g,b}=pool.tint
      const f=pool.mix*(1-smooth(18,61,pool.d))
      tone.x+=r*f; tone.y+=g*f; tone.z+=b*f; tone.w+=f
    }
    pools.sort((a,b)=>a.d-b.d)
    for(let i=0;i<2;i++){
      const {id,p,reach,light,d}=pools[i]
      centers.value[i].set(p.x,p.y,p.z,1/reach)
      const color=lights.value[i].copy(light)
      if(id==='orrery' && chorus.value) color.setRGB(2.42,1.72,.84)
      color.multiplyScalar(1-smooth(41,63,d))
    }
  }
  private drawShadow() {
    const { world, renderer, light, uniforms } = this
    const center = uniforms.hull.value
    if (center.distanceToSquared(this.lastShadow) < 22*22) return
    this.lastShadow.copy(center)
    focus.copy(center)
    light.position.copy(focus).addScaledVector(uniforms.sun.value, 205)
    light.lookAt(focus)
    light.updateMatrixWorld()
    uniforms.sunlight.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
    world.overrideMaterial = this.depthMaterial
    this.dynamic.visible = this.sky.visible = false
    renderer.setRenderTarget(this.shadowMap)
    this.prepareTerrain?.(light,true)
    renderer.render(world,light)
    world.overrideMaterial = null
    this.dynamic.visible = this.sky.visible = true
  }

  draw() {
    const { camera, renderer, uniforms } = this
    renderer.info.reset()
    camera.updateMatrixWorld()
    camera.getWorldDirection(uniforms.cameraAxis.value)
    rotation.extractRotation(camera.matrixWorld)
    uniforms.viewRay.value.multiplyMatrices(rotation,camera.projectionMatrixInverse)
    this.illuminate()
    this.drawShadow()
    this.prepareTerrain?.(camera,false)
    renderer.setRenderTarget(this.picture)
    renderer.render(this.world,camera)
    renderer.setRenderTarget(this.shafts)
    renderer.render(this.volume,camera)
    renderer.setRenderTarget(this.blur)
    renderer.render(this.horizontal,this.screenCamera)
    renderer.setRenderTarget(this.halos)
    renderer.render(this.vertical,this.screenCamera)
    renderer.setRenderTarget(null)
    renderer.render(this.composite,camera)
  }
}
