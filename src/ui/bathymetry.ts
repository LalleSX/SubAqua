import { inChart, seabed, chartUV, chartView, trench } from '../world/chart.ts'
import type { Pilot } from '../world/navigation.ts'
import { TAU, clamp, mix } from '../world/math.ts'
import { wreckRooms } from '../world/wreck.ts'
import type { Survey } from '../survey.ts'
import { migration, type Study } from '../world/research.ts'
import { grounds, type Tide } from '../world/tides.ts'
import { streamIds, streams, type StreamId } from '../world/slipstreams.ts'

const stops = [
  [0,14,100,111],[25,10,75,93],[50,6,46,74],[75,10,33,61],[120,11,18,40]
]
const charts=new Map<number,HTMLCanvasElement>()

/** Shade the same height function used by the collision model, with 5 m contours. */
function contours(view:ReturnType<typeof chartView>) {
  const cached=charts.get(view.radius)
  if(cached) return cached
  const image=document.createElement('canvas')
  const s=image.width=image.height=620
  const context=image.getContext('2d')!
  const raster=context.createImageData(s,s)
  const heights=new Float32Array(s*s)
  for(let i=0;i<s*s;i++) {
    const x=view.x+((i%s)/s-.5)*view.radius*2,z=view.z+(Math.floor(i/s)/s-.5)*view.radius*2
    heights[i]=-seabed(x,z)
    raster.data[i*4+3]=inChart(x,z)?255:50
  }
  for(let i=0;i<s*s;i++) {
    const d=heights[i]
    const k=clamp(Math.floor(d/25),0,3)
    const lo=stops[k], hi=stops[k+1]
    const w=clamp((d-lo[0])/(hi[0]-lo[0]))
    const dx=heights[i-1]??d, dy=heights[i-s]??d
    const light=clamp((dx+dy-2*d)*18,-18,18)
    const line=Math.floor(dx/5)!==Math.floor(d/5)||Math.floor(dy/5)!==Math.floor(d/5)
    for(let c=0;c<3;c++) raster.data[i*4+c]=mix(lo[c+1],hi[c+1],w)+light+(line?21:0)
  }
  context.putImageData(raster,0,0)
  charts.set(view.radius,image)
  return image
}

// Draw in metres relative to the bow, with the stern to the north.
export function wreckPlan(ctx:CanvasRenderingContext2D,x:number,y:number,scale:number,survey:Survey,yaw=0) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(-yaw)
  ctx.scale(scale,-scale)
  ctx.fillStyle='#9cc6c642';ctx.strokeStyle='#b8e4edbb';ctx.lineWidth=1
  ctx.beginPath()
  ctx.moveTo(0,5);ctx.quadraticCurveTo(14,22,14,56)
  ctx.lineTo(14,122);ctx.lineTo(-14,122);ctx.lineTo(-14,56);ctx.quadraticCurveTo(-14,22,0,5)
  ctx.moveTo(-13,138);ctx.lineTo(13,138);ctx.lineTo(13,177)
  ctx.quadraticCurveTo(0,206,-13,177);ctx.closePath()
  ctx.fill();ctx.stroke()
  ctx.fillStyle='#7bf4df'
  for(const d of [23,73,110,150,163]) ctx.fillRect(-3,d-3,6,6)
  for(const d of [39,94,163]) for(const side of [-1,1]) ctx.fillRect(side*13-2,d-4,4,8)
  if(survey.found.has('titanic')||survey.rooms.size) {
    const next=survey.target==='titanic'&&!survey.tracking?survey.nextRoom:undefined
    for(const room of wreckRooms) {
      ctx.beginPath()
      ctx.arc(0,trench.z-room.position.z,room===next?6.6:5.4,0,TAU)
      ctx.lineWidth=room===next?2.5:1.6
      ctx.strokeStyle=room===next?'#ffdb72':survey.rooms.has(room.id)?'#70ffe8':'#c3eeff99'
      ctx.stroke()
    }
  }
  ctx.restore()
}

export function paintChart(canvas:HTMLCanvasElement,pilot:Pilot,selected: {x:number,z:number},survey:Survey,
  {study,forecast,stream}:{study?:Study,forecast?:Tide,stream?:StreamId|'all'}={}) {
  const size=canvas.width=canvas.height=840
  const view=chartView(pilot.position)
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#061d2f';ctx.fillRect(0,0,size,size)
  ctx.save()
  ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,TAU);ctx.clip()
  ctx.drawImage(contours(view),0,0,size,size)
  ctx.fillStyle='#b8f1ff1f'
  for(let i=0;i<=12;i++){
    ctx.fillRect(i*size/12,0,1.7,size)
    ctx.fillRect(0,i*size/12,size,1.7)
  }
  ctx.strokeStyle='#ace9ff4f'
  ctx.lineWidth=2.2
  ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,TAU);ctx.stroke()
  ctx.restore()
  if(stream)for(const id of streamIds) {
    const {lane,rings}=streams[id], chosen=id===stream
    const at=(i:number)=>chartUV(lane[i].position.x,lane[i].position.z,view).map(n=>n*size)
    ctx.beginPath()
    for(let i=0;i<lane.length;i+=3)ctx.lineTo(...at(i) as [number,number])
    ctx.lineWidth=chosen?6:3
    ctx.strokeStyle=chosen?'#6ffde1':'#7bf4df52'
    ctx.stroke()
    if(!chosen)continue
    ctx.fillStyle='#052335'
    ctx.lineWidth=3
    for(const {position} of rings.slice(1)) {
      const [x,y]=chartUV(position.x,position.z,view)
      ctx.beginPath();ctx.arc(x*size,y*size,6,0,TAU);ctx.fill();ctx.stroke()
    }
  }
  const [u,v]=chartUV(pilot.position.x,pilot.position.z,view)
  const [x,y]=chartUV(selected.x,selected.z,view)
  ctx.strokeStyle='#ffda78';ctx.lineWidth=3.5
  ctx.setLineDash([10,11])
  ctx.beginPath();ctx.moveTo(u*size,v*size);ctx.lineTo(x*size,y*size);ctx.stroke()
  ctx.setLineDash([])
  if(forecast) {
    const sample=pilot.position.clone(), current=sample.clone()
    ctx.save()
    ctx.lineWidth=5
    for(let i=1;i<10;i++)for(let j=1;j<10;j++) {
      if(Math.hypot(i-5,j-5)>4.4)continue
      sample.set(view.x+(i/5-1)*view.radius,-16,view.z+(j/5-1)*view.radius)
      forecast.sample(sample,current)
      const speed=current.length()
      if(speed<.08)continue
      ctx.save()
      ctx.translate(i*size/10,j*size/10)
      ctx.rotate(Math.atan2(current.z,current.x))
      ctx.strokeStyle='#7bf4df96'
      ctx.beginPath()
      ctx.moveTo(-14*speed,0);ctx.lineTo(14*speed,0)
      ctx.moveTo(14*speed-10,-9);ctx.lineTo(14*speed,0);ctx.lineTo(14*speed-10,9)
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
  }
  if(study) {
    if(study==='passage') {
      ctx.lineWidth=7
      ctx.strokeStyle='#66f2e7'
      ctx.beginPath()
      for(const point of migration.getSpacedPoints(32)) {
        const [a,b]=chartUV(point.x,point.z,view)
        ctx.lineTo(a*size,b*size)
      }
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(x*size,y*size,size*25/(2*view.radius),0,TAU)
    ctx.fillStyle='#ffda7830';ctx.fill()
    ctx.strokeStyle='#ffda78';ctx.lineWidth=5;ctx.stroke()
    ctx.fillStyle='#ffda78'
    ctx.beginPath()
    ctx.arc(x*size,y*size,12,0,TAU);ctx.fill()
  }
  if(stream&&stream!=='all') {
    ctx.strokeStyle='#ffda78';ctx.lineWidth=6
    ctx.beginPath();ctx.arc(x*size,y*size,17,0,TAU);ctx.fillStyle='#052335';ctx.fill();ctx.stroke()
    ctx.fillStyle='#ffda78'
    ctx.beginPath();ctx.arc(x*size,y*size,7,0,TAU);ctx.fill()
  }
  if(pilot.position.y< -3700) {
    const [a,b]=chartUV(trench.x,trench.z,view)
    wreckPlan(ctx,a*size,b*size,size/(2*view.radius),survey)
  }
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
  if(forecast) {
    ctx.save()
    ctx.lineWidth=5
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='600 43px "Space Grotesk",sans-serif'
    for(const [i,g] of grounds.entries()) {
      const point=forecast.grounds[g]
      const [a,b]=chartUV(point.x,point.z,view)
      const dx=(a-u)*size, dy=(b-v)*size
      const ink=point===selected?'#ffd269':'#6ffde1'
      let x=a*size, y=b*size
      if(Math.hypot(dx,dy)<64) {
        // Call out a nearby school to the side of the boat symbol.
        x=u*size+(dx<0?-75:75)
        ctx.strokeStyle=ink
        ctx.beginPath();ctx.moveTo(a*size,y);ctx.lineTo(x,y);ctx.stroke()
      }
      ctx.fillStyle=ink
      ctx.strokeStyle='#062336'
      ctx.beginPath();ctx.arc(x,y,34,0,TAU);ctx.fill();ctx.stroke()
      ctx.fillStyle='#061d2f'
      ctx.fillText(String(i+1),x,y)
    }
    ctx.restore()
  }
  ctx.fillStyle='#bad6de';ctx.textAlign='center'
  ctx.font='600 25px "Space Grotesk",sans-serif'
  ctx.fillText('N',419,39)
  ctx.fillStyle='#e2f4fc99'
  ctx.fillRect(29,798,size*50/(2*view.radius),3)
  ctx.textAlign='left';ctx.font='500 23px "Plex Mono",monospace'
  ctx.fillText('50 m',29,783)
}
