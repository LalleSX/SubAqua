import { CENTER_Z, RADIUS, seabed, chartUV } from '../world/chart.ts'
import type { Pilot } from '../world/navigation.ts'
import { TAU, clamp, mix } from '../world/math.ts'

const stops = [
  [0,14,100,111],[25,10,75,93],[50,6,46,74],[75,10,33,61],[120,11,18,40]
]
let image:HTMLCanvasElement|undefined

/** Shade the same height function used by the collision model, with 5 m contours. */
function contours() {
  if(image) return image
  image=document.createElement('canvas')
  const s=image.width=image.height=620
  const context=image.getContext('2d')!
  const raster=context.createImageData(s,s)
  const heights=new Float32Array(s*s)
  for(let i=0;i<s*s;i++) heights[i]=-seabed(((i%s)/s-.5)*RADIUS*2,CENTER_Z+(Math.floor(i/s)/s-.5)*RADIUS*2)
  for(let i=0;i<s*s;i++) {
    const d=heights[i]
    const k=clamp(Math.floor(d/25),0,3)
    const lo=stops[k], hi=stops[k+1]
    const w=clamp((d-lo[0])/(hi[0]-lo[0]))
    const dx=heights[i-1]??d, dy=heights[i-s]??d
    const light=clamp((dx+dy-2*d)*18,-18,18)
    const line=Math.floor(dx/5)!==Math.floor(d/5)||Math.floor(dy/5)!==Math.floor(d/5)
    for(let c=0;c<3;c++) raster.data[i*4+c]=mix(lo[c+1],hi[c+1],w)+light+(line?21:0)
    raster.data[i*4+3]=255
  }
  context.putImageData(raster,0,0)
  return image
}

export function paintChart(canvas:HTMLCanvasElement,pilot:Pilot,selected: {x:number,z:number}) {
  const size=canvas.width=canvas.height=840
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#061d2f';ctx.fillRect(0,0,size,size)
  ctx.save()
  ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,TAU);ctx.clip()
  ctx.drawImage(contours(),0,0,size,size)
  ctx.fillStyle='#b8f1ff1f'
  for(let i=0;i<=12;i++){
    ctx.fillRect(i*size/12,0,1.7,size)
    ctx.fillRect(0,i*size/12,size,1.7)
  }
  ctx.strokeStyle='#ace9ff4f'
  ctx.lineWidth=2.2
  ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,TAU);ctx.stroke()
  ctx.restore()
  const [u,v]=chartUV(pilot.position.x,pilot.position.z)
  const [x,y]=chartUV(selected.x,selected.z)
  ctx.strokeStyle='#ffda78';ctx.lineWidth=3.5
  ctx.setLineDash([10,11])
  ctx.beginPath();ctx.moveTo(u*size,v*size);ctx.lineTo(x*size,y*size);ctx.stroke()
  ctx.setLineDash([])
  ctx.save()
  ctx.translate(u*size,v*size)
  ctx.rotate(pilot.heading)
  const cone=ctx.createRadialGradient(0,0,3,0,0,178)
  cone.addColorStop(0,'#53ffdf82');cone.addColorStop(1,'#52ffe200')
  ctx.fillStyle=cone
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,178,-2.14,-1);ctx.fill()
  ctx.fillStyle='#adfff2';ctx.strokeStyle='#063848'
  ctx.beginPath();ctx.moveTo(0,-24);ctx.lineTo(17,18);ctx.lineTo(0,11);ctx.lineTo(-17,18);ctx.closePath()
  ctx.fill();ctx.stroke()
  ctx.restore()
  ctx.fillStyle='#bad6de';ctx.textAlign='center'
  ctx.font='600 25px "Space Grotesk",sans-serif'
  ctx.fillText('N',419,39)
  ctx.fillStyle='#e2f4fc99'
  ctx.fillRect(29,798,size*50/(2*RADIUS),3)
  ctx.textAlign='left';ctx.font='500 23px "Plex Mono",monospace'
  ctx.fillText('50 m',29,783)
}
