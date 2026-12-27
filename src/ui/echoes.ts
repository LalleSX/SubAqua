import { Vector3, type PerspectiveCamera } from 'three'
import { PING_SPEED, SPECIES_RANGE, species, type Sighting } from '../world/chart.ts'
import { smooth } from '../world/math.ts'
import type { Survey } from '../survey.ts'

const projected=new Vector3()
const count=3

/** Brief, spatial readouts linked to the returning wave. Keep the focus on
 * the animal by showing at most one contact per species, with no label pileup. */
export class Echoes {
  private labels:HTMLDivElement[]=[]
  private last=-1
  constructor(parent:HTMLElement) {
    for(let i=0;i<count;i++){
      const label=document.createElement('div')
      label.className='contact'
      label.setAttribute('aria-hidden','true')
      label.hidden=true
      label.append(document.createElement('b'),document.createElement('span'))
      parent.append(label)
      this.labels.push(label)
    }
  }
  update(survey:Survey, camera:PerspectiveCamera, contacts:Sighting[], boat:Vector3, width:number, height:number) {
    const t=survey.elapsed
    if(t===this.last) return
    this.last=t
    for(const label of this.labels)label.hidden=true
    if(t<.78 || t>5.6 || height<430)return
    const occupied:{x:number,y:number,id:string}[]=[]
    const candidates=contacts.filter(c=>c.position.distanceToSquared(survey.origin)<Math.min(49,t*PING_SPEED)**2)
    candidates.sort((a,b)=>a.position.distanceToSquared(boat)-b.position.distanceToSquared(boat))
    for(const {id,position,feeding} of candidates) {
      projected.copy(position).project(camera)
      if(projected.z< -1 || projected.z>1)continue
      const x=Math.round((1+projected.x)*width*.5)
      const y=Math.round((1-projected.y)*height*.5)
      if(x<82||y<126||x>width-82||y>height*.76)continue
      if(Math.abs(x-width*.5)<Math.min(width*.18,175))continue
      if(occupied.some(o=>o.id===id||Math.abs(x-o.x)<173&&Math.abs(y-o.y)<61))continue
      const label=this.labels[occupied.length]
      occupied.push({id,x,y})
      const known=survey.animals.has(id)
      const gap=boat.distanceTo(position)
      label.classList.toggle('unknown',!known)
      label.style.opacity=String((1-smooth(4.1,5.6,t))*smooth(.78,1.08,t))
      label.style.transform='translate3d('+x+'px,'+y+'px,0)'
      const name=known?species[id].name:gap<=SPECIES_RANGE?'Ping to record':'Unknown'
      const distance=(feeding?'Feeding · ':'')+Math.round(gap)+' m'
      if(label.children[0].textContent!==name) label.children[0].textContent=name
      if(label.children[1].textContent!==distance) label.children[1].textContent=distance
      label.hidden=false
      if(occupied.length===count)break
    }
  }
}
