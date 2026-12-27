import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three'
import { buildKeepsake, dryKit } from './keepsake-models.ts'
import type { Ocean } from './ocean.ts'
import type { KeepsakeId } from '../world/keepsakes.ts'

// Set up in the sun, well clear of the water and the shadows of the reef.
const HEIGHT=40
const framing:Partial<Record<KeepsakeId,[center:number,reach:number]>>={
  helmet:[.6,1.32],gramophone:[.72,1.55],bell:[.5,1.12],camera:[.45,1.12],bottle:[.58,1.22],music:[.42,1.16],whale:[.42,1.22],
  compass:[.1,1.02],collar:[.08,.86],spyglass:[.2,.98]
}

/** Small portraits of the cleaned-up finds, drawn by the game's own renderer. */
export class Showcase {
  private ocean:Ocean
  private scene=new Scene()
  private camera=new PerspectiveCamera(30,1,.1,30)
  private target=new WebGLRenderTarget(1,1,{samples:4})
  private kit?:ReturnType<typeof dryKit>
  private models=new Map<KeepsakeId,ReturnType<typeof buildKeepsake>>()
  constructor(ocean:Ocean) { this.ocean=ocean }

  draw(canvas:HTMLCanvasElement,id:KeepsakeId,yaw:number,lift=.36,silhouette?:string) {
    const {width,height}=canvas, {renderer,uniforms}=this.ocean
    const ctx=canvas.getContext('2d')
    if(!ctx||!width||!height)return
    let model=this.models.get(id)
    if(!model) {
      this.kit??=dryKit(this.ocean)
      model=buildKeepsake(id,this.kit)
      model.position.y=HEIGHT
      this.scene.add(model)
      this.models.set(id,model)
    }
    for(const other of this.models.values())other.visible=other===model
    model.rotation.y=yaw
    const [center,reach]=framing[id]??[.4,1.12], {camera,target}=this
    const distance=reach/Math.tan(camera.fov*Math.PI/360)*Math.max(.72,.92*height/width)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    camera.position.set(0,HEIGHT+center+Math.sin(lift)*distance,Math.cos(lift)*distance)
    camera.lookAt(0,HEIGHT+center,0)
    target.setSize(width,height)
    // Daylight, whatever the hour outside.
    const {night,lamps,radius}=uniforms, state=[night.value,lamps.value,radius.value]
    night.value=lamps.value=0
    radius.value=-1
    renderer.setClearColor(0x000000,0)
    renderer.setRenderTarget(target)
    renderer.render(this.scene,camera)
    const pixels=new Uint8Array(width*height*4)
    renderer.readRenderTargetPixels(target,0,0,width,height,pixels)
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x000000,1)
    ;[night.value,lamps.value,radius.value]=state

    const image=ctx.createImageData(width,height), out=image.data
    for(let y=0;y<height;y++) {
      let from=(height-1-y)*width*4
      for(let to=y*width*4,end=to+width*4;to<end;to+=4,from+=4) {
        const a=pixels[from+3]
        // The renderer blends with premultiplied alpha. Canvas pixels are not.
        const k=a?255/a:0
        out[to]=pixels[from]*k
        out[to+1]=pixels[from+1]*k
        out[to+2]=pixels[from+2]*k
        out[to+3]=a
      }
    }
    ctx.putImageData(image,0,0)
    if(!silhouette)return
    ctx.globalCompositeOperation='source-in'
    ctx.fillStyle=silhouette
    ctx.fillRect(0,0,width,height)
    ctx.globalCompositeOperation='source-over'
  }
}
