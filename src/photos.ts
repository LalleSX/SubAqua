import { sites } from './world/chart.ts'
import { wreckRooms } from './world/wreck.ts'
import { names, portraitKey, type Portrait } from './world/portraits.ts'
import { evidenceKey, studyIds, type Study } from './world/research.ts'

// Keep photographs separate from the small, frequently updated save. If
// storage is unavailable or full, new pictures still work for this session.
const key=(id:string)=>'subaqua.photo.v1.'+id
const valid=(image:string|null)=>!!image && image.length<250000 &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)

export class Photographs {
  private memory=new Map<string,string>()
  private sessionOnly=new Set<string>()
  private scratch=document.createElement('canvas')
  private pending:string|null=null

  isTemporary(id:string) {
    return this.sessionOnly.has(id) && this.memory.has(id)
  }

  restorePortraits(shots:Iterable<Portrait>,studies:Partial<Record<Study,Portrait>>) {
    // A failed retake can leave an older JPEG under the same storage key.
    for(const shot of shots)if(shot.sessionOnly)this.sessionOnly.add(portraitKey(shot.id))
    for(const id of studyIds)if(studies[id]?.sessionOnly)this.sessionOnly.add(evidenceKey(id))
  }

  get(id:string) {
    if(this.memory.has(id)||this.sessionOnly.has(id))return this.memory.get(id)
    try {
      const image=localStorage.getItem(key(id))
      if(image && valid(image)) {
        this.memory.set(id,image)
        return image
      }
    } catch {this.sessionOnly.add(id)}
  }

  expose(source:HTMLCanvasElement) {
    this.pending=this.encode(source)
  }

  private encode(source:HTMLCanvasElement) {
    const scale=Math.min(1,856/source.width,640/source.height)
    const photo=this.scratch
    photo.width=Math.round(source.width*scale)
    photo.height=Math.round(source.height*scale)
    const ctx=photo.getContext('2d')
    if(!ctx)return null
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(source,0,0,photo.width,photo.height)
    for(const quality of [.84,.69,.52]) {
      const frame=photo.toDataURL('image/jpeg',quality)
      if(valid(frame))return frame
    }
    return null
  }

  record(id:string,source?:HTMLCanvasElement,copy?:string) {
    // Taking a portrait must leave an in-flight sonar exposure intact.
    const frame=source?this.encode(source):this.pending
    if(!frame)return false
    if(!source)this.pending=null
    this.store(id,frame)
    if(copy)this.store(copy,frame)
    return true
  }

  private store(id:string,frame:string) {
    this.memory.set(id,frame)
    try {
      localStorage.setItem(key(id),frame)
      this.sessionOnly.delete(id)
    } catch {this.sessionOnly.add(id)}
  }

  clear(){
    this.memory.clear()
    this.sessionOnly.clear()
    this.pending=null
    for(const id of [...sites.map(s=>s.id),...wreckRooms.map(r=>r.id),...names.map(portraitKey),...studyIds.map(evidenceKey)]) {
      try { localStorage.removeItem(key(id)) } catch {this.sessionOnly.add(id)}
    }
  }
}
