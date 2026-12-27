import { Vector3 } from 'three'
import { titanic, trench } from './chart.ts'

export const ROOM_RANGE=4
function room(id:string,name:string,aft:number,hint:string,fromStern:string,note:string) {
  return {id,name,position:new Vector3(trench.x,-trench.depth+6,trench.z-aft),hint,fromStern,note}
}

export const wreckRooms=[
  room('hold','Forward hold',23,
    'Rise above the bow to 3,795 m. Stop over the cargo hatch and dive to 3,809 m.',
    'Head south at 3,809 m. Look for the crates beneath the cargo hatch.',
    'The bands around the crates came back as bright lines. In the gap between them I could see all the way to the foot of the stairs.'),
  room('stairs','Grand Staircase',73,
    'Level out at 3,809 m. Follow the steam pipes north to the two flights of stairs.',
    'Head south at 3,809 m. Look for the clock above the two flights of stairs.',
    'I tilted the lamps up to see the clock. In the light that spilled back down, a line of little stars appeared in the tiles under Kestrel.'),
  room('saloon','Dining saloon',94,
    'Pass under the clock. Stop between the openings on either side of the dining tables.',
    'Follow the aisle south from the boilers to the tables between the side openings.',
    'A few plates still sit on the tables. The current runs straight through the torn sides of the room, just above the backs of the chairs.'),
  room('boilers','Boiler room',110,
    'Follow the aisle north. Look for round furnace doors under an open hatch.',
    'Head south at 3,809 m. Look for round furnace doors just past the break in the hull.',
    'Each drum has three dark mouths. From between the two rows I could see open water where the next compartment should have been.'),
  room('engines','Engine room',163,
    'Keep heading north at 3,809 m across the break. Enter the stern between the engines.',
    'Head south at 3,809 m. Stop where the side openings frame the passage to the engines.',
    'For a moment the beams reached nothing but silt. Then the machinery rose on both sides of us. A strip of open water marks the way out.')
]
export type WreckRoom=typeof wreckRooms[number]

export function roomHint(p:Vector3,room:WreckRoom) {
  return p.y<= -3740 && p.z<room.position.z-ROOM_RANGE?room.fromStern:room.hint
}

const rise={id:'bow',name:'Rise above bow',position:titanic.position.clone().setY(-3795),
  hint:wreckRooms[0].hint}
const hatch={id:'hatch',name:'Cargo hatch',position:wreckRooms[0].position.clone().setY(rise.position.y),
  hint:'Stop over the cargo hatch at 3,795 m, then dive to 3,809 m.'}
const dive={id:'entry',name:'Dive through hatch',position:wreckRooms[0].position,
  hint:'Dive to 3,809 m and level out inside the forward hold.'}

// A straight bearing to the hold would put the sub into the solid bow.
// Allow a pilot returning to a partial survey to use the same entrance.
export function wreckCourse(p:Vector3,next:WreckRoom) {
  const aft=trench.z-p.z
  if(aft<16 && p.y< -3797) return rise
  if(aft<16 || (aft<33 && p.y> -3805)) {
    if(Math.abs(p.x-trench.x)<2.2 && Math.abs(p.z-hatch.position.z)<4.4)return dive
    return hatch
  }
  return next
}
