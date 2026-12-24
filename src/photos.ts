import { sites } from './world/chart.ts'
import { wreckRooms } from './world/wreck.ts'

// Keep photographs separate from the small, frequently updated save. If
// storage is unavailable or full, new pictures still work for this session.
const key=(id:string)=>'subaqua.photo.v1.'+id
const valid=(image:string|null)=>!!image && image.length<250000 &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)

export class Photographs {
  private memory=new Map<string,string>()
  private scratch=document.createElement('canvas')
  private pending:string|null=null
  limited=false

  get(id:string) {
    if(this.memory.has(id))return this.memory.get(id)
    try {
      const image=localStorage.getItem(key(id))
      if(image && valid(image)) {
        this.memory.set(id,image)
        return image
      }
    } catch {this.limited=true}
  }

  expose(source:HTMLCanvasElement) {
    this.pending=null
    const scale=Math.min(1,856/source.width,640/source.height)
    const photo=this.scratch
    photo.width=Math.round(source.width*scale)
    photo.height=Math.round(source.height*scale)
    const ctx=photo.getContext('2d')
    if(!ctx)return
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(source,0,0,photo.width,photo.height)
    for(const quality of [.84,.69,.52]) {
      const frame=photo.toDataURL('image/jpeg',quality)
      if(valid(frame)){this.pending=frame;break}
    }
  }

  record(id:string) {
    const frame=this.pending
    if(!frame)return
    this.pending=null
    this.memory.set(id,frame)
    try { localStorage.setItem(key(id),frame) } catch {this.limited=true}
  }

  clear(){
    this.memory.clear()
    this.pending=null
    for(const site of [...sites,...wreckRooms]) {
      try { localStorage.removeItem(key(site.id)) } catch {this.limited=true}
    }
  }
}
