import {
  Color, DepthTexture, DoubleSide, FrontSide, Group, HalfFloatType, LinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera, PerspectiveCamera, PlaneGeometry,
  Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
  type Texture, type IUniform
} from 'three'
import { makeOceanTexture } from './texture.ts'
import water from './water.glsl?raw'
import meshVertex from './mesh.vert?raw'
import meshFragment from './mesh.frag?raw'
import sky from './sky.glsl?raw'
import volume from './volume.glsl?raw'
import composite from './composite.glsl?raw'
import bloom from './bloom.glsl?raw'
import { sites } from '../world/chart.ts'

export const rgb = (hex: number) => new Color((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255)
export type Quality = 'high' | 'balanced' | 'low'
type Surface = 'sand' | 'stone' | 'plant' | 'reef' | 'animal' | 'machine' | 'glass' | 'emitter' | 'ruin' | 'label'
type Options = {
  color?: number, emission?: number, gloss?: number, decal?: Texture,
  motion?: string, pattern?: string, double?: boolean, transparent?: boolean,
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
  readonly software: boolean
  readonly uniforms = {
    tide: { value: makeOceanTexture() }, time: { value: 0 }, sun: { value: new Vector3(.42, .78, -.77).normalize() },
    shadow: { value: this.shadowMap.depthTexture }, sunlight: { value: new Matrix4() }, shadowTexel: { value: 1/3072 },
    viewRay: { value: new Matrix4() }, clipping: { value: new Vector2(this.camera.near, this.camera.far) },
    cameraAxis: { value: new Vector3() }, hull: { value: new Vector3() }, forward: { value: new Vector3(0,0,-1) },
    rightWing: { value: new Vector3(1,0,0) }, lamps: { value: 1 }, pulse: { value: new Vector3() },
    radius: { value: -1 }, chorus: { value: 0 }, beacon: { value: sites[6].position.clone().add(new Vector3(0,-6,0)) }
  }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance', alpha: false })
    const gl = this.renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    this.software = !!info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    const type = gl.getExtension('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType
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
    this.composite = screen(composite, shared)
    this.sky.material.uniforms = this.uniforms
    this.sky.renderOrder = -10000
    this.world.add(this.sky, this.static, this.dynamic)
    this.renderer.info.autoReset = false
  }

  material(kind: Surface, opts: Options = {}) {
    return new ShaderMaterial({
      name: kind,
      defines: { [kind.toUpperCase()]: 1 },
      vertexShader: meshVertex.replace('/* MOTION */', opts.motion ?? ''),
      fragmentShader: water + meshFragment.replace('/* PATTERN */', opts.pattern ?? ''),
      vertexColors: true,
      uniforms: {
        ...this.uniforms, base: { value: rgb(opts.color ?? 0xffffff) }, gloss: { value: opts.gloss ?? .08 },
        emission: { value: opts.emission ?? 0 }, decal: { value: opts.decal ?? null }
      },
      side: opts.double ? DoubleSide : FrontSide,
      transparent: !!opts.transparent, depthWrite: !opts.transparent
    })
  }

  resize(w: number, h: number, mode: Quality) {
    this.quality = mode
    const high = mode === 'high', low = mode === 'low'
    const budget = high ? 8_500_000 : low ? (this.software ? 320_000 : 950_000) : 2_500_000
    const scale = Math.min(Math.sqrt(budget / (w*h)), high ? Math.min(2,devicePixelRatio) : low ? .8 : 1)
    const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale))
    this.camera.aspect = w/h
    this.camera.fov = Math.max(56, Math.min(91, 56/Math.pow(w/h, .54)))
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width,height,false)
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
    this.drawShadow()
    renderer.setRenderTarget(this.picture)
    renderer.render(this.world,camera)
    renderer.setRenderTarget(this.shafts)
    renderer.render(this.volume,camera)
    renderer.setRenderTarget(this.blur)
    renderer.render(this.horizontal,this.screenCamera)
    renderer.setRenderTarget(this.halos)
    renderer.render(this.vertical,this.screenCamera)
    renderer.setRenderTarget(null)
    renderer.render(this.composite,this.screenCamera)
  }
}
