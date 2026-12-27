import { Vector3 } from 'three'
import { clamp, mix, noise, ridgeNoise, smooth } from './math.ts'

export const CENTER_Z = -68
export const RADIUS = 188
export const START = new Vector3(0, -16, 0)
export const SITE_RANGE = 15
export const SPECIES_RANGE = 28
export const OBSERVE_RANGE = 44
export const PING_RANGE = 105
export const PING_SPEED = 38

// The long axis of the trench follows the wreck north from the descent line.
export const trench = { x:-89, z:-151, length:192, lip:135, depth:3815, rim:42, base:31, bank:54 }
export const drift={top:2050,bottom:2750}
export const inDrift=(y:number,z:number)=>-y>=drift.top&&-y<=drift.bottom&&Math.abs(z-trench.z+24)<40
export function trenchDistance(x:number,z:number) {
  return Math.hypot(x-trench.x,z-clamp(z,trench.z-trench.length,trench.z))
}

// Y is height above sea level. The shallow lagoon drains over two shelves into the rift.
export function reefFloor(x: number, z: number) {
  const n = ridgeNoise(x * .023 + 17, z * .023 - 6) - .5
  const shelf = -z + x * .17 + 20 * n + 7 * Math.sin(x * .07)
  const lower = smooth(46, 126, shelf)
  const rift = smooth(126, 201, -z - Math.abs(x) * .33 + n * 32)
  const trough = x - Math.sin(z * .12) * 2.6
  const banks = smooth(3, 18, Math.abs(trough)) * (1 - smooth(34, 65, Math.abs(x))) * (1 - smooth(30, 62, Math.abs(z + 10)))
  const dunes = noise(x * .15 + 1, z * .15) + noise(x * .34, z * .34) * .38
  const rim = smooth(RADIUS - 18, RADIUS + 22, Math.hypot(x, z - CENTER_Z))
  const depth = 22 + lower * 32 + rift * 54 + smooth(2, 55, -z) * 5 + smooth(42, 105, x) * 6
  return Math.min(-6, -depth + n * (7 + 18 * lower) + dunes + 6.5 * banks + 12 * rim
    + 3 * Math.sin(x * .054 - z * .019) * smooth(10, 56, Math.hypot(x, z)))
}

export function seabed(x:number,z:number) {
  const r=trenchDistance(x,z)
  if(r<=trench.rim) return mix(-trench.depth,-trench.lip,clamp((r-trench.base)/(trench.rim-trench.base)))
  const reef=reefFloor(x,z)
  return r>=trench.bank?reef:mix(-trench.lip,reef,smooth(trench.rim,trench.bank,r))
}

export function zone(x: number, z: number, y: number) {
  if(y< -3780 && Math.abs(x-trench.x)<18) {
    const aft=trench.z-z
    if(aft>175) return 'Titanic · Stern'
    if(aft>138) return 'Titanic · Engine room'
    if(aft>122) return 'Titanic · Debris field'
    if(aft>100) return 'Titanic · Boiler room'
    if(aft>81) return 'Titanic · Saloon'
    if(aft>61) return 'Titanic · Grand Staircase'
    if(aft>45) return 'Titanic · Bridge'
    if(aft>14) return 'Titanic · Forward hold'
  }
  if (y < -3700) return 'Titanic Wreck Site'
  if (inDrift(y,z)) return 'Siphonophore Drift'
  if (y < -1000) return 'Midnight Zone'
  if (y < -200) return 'Twilight Zone'
  if (trenchDistance(x,z)<trench.rim) return 'Titanic Descent'
  if (y < -77 || z < -178) return 'Midnight Rift'
  if (z < -91 && x > 43) return 'Ember Basin'
  if (z < -113) return 'Twilight Veil'
  if (x < -46 && z < -42) return 'Whale Passage'
  if (x < -53) return 'Marble Shoals'
  if (x > 40 && z < 5) return 'Marigold Bank'
  if (z > 29 || x > 49) return 'Jade Forest'
  return 'Sunlit Reef'
}

export function inChart(x: number, z: number, padding = 0) {
  return Math.hypot(x, z - CENTER_Z) < RADIUS - padding || trenchDistance(x,z)<trench.rim-padding
}

function site(id: string, name: string, x: number, z: number, altitude: number, phrase: [number,number,number], hint: string, note: string) {
  const y = seabed(x, z) + altitude
  return { id, name, position: new Vector3(x, y, z), phrase, hint, note, region: zone(x, z, y) }
}

export const songSites = [
  site('arch', 'Coral Arch', 1, -32, 7.4, [7, 12, 16],
    'Follow the sand channel beneath the arch.',
    'The pillars look like separate islands from above. Down here, a garden of fans and sponges connects them. I switched off the motors and heard three notes in the stone.'),
  site('forest', 'Lantern Grove', 69, 48, 7, [19, 16, 14],
    'Look for golden lights among the long kelp fronds.',
    'Tiny lanterns cling to the kelp. In the gaps between waves their light moves from stalk to stalk, repeating the rhythm of a distant call.'),
  site('temple', 'The Sun Court', -105, 19, 5, [12, 7, 9],
    'Find the open court between the marble columns.',
    'A mosaic on the floor shows seven stars circling an eighth. The same pattern appears in the marks on the survey chart.'),
  site('wreck', 'The Marigold', 91, -43, 9.5, [4, 7, 2],
    'Approach the deck of the lost research ship.',
    'Her deck is a reef now. The last entry on the bridge reads “The signal is coming from below the shelf.” The clock stopped a minute later.'),
  site('bones', 'Whalefall', -105, -89, 6, [0, 4, 7],
    'Descend to the giant ribs under the whale route.',
    'A whale glided overhead as the sonar swept the ribs. It answered the echo with a long falling note that made the whole cabin hum.'),
  site('bloom', 'Moonbell Drift', -34, -136, 13, [9, 14, 16],
    'Dive into the drifting constellation of moonbells.',
    'Thousands of threads light up as a wave passes through the colony. Their pulses carry the same three notes across the dark.'),
  site('vents', 'The Chimneys', 89, -143, 9, [19, 21, 16],
    'Trace the rising bubbles down to their source.',
    'The glowing cracks follow a perfect arc under the vents. When the current slows I can see the edge of a buried metal ring.'),
  site('orrery', 'The Orrery', 11, -207, 11, [14, 7, 12],
    'Descend into the rift and pass between the rings.',
    'Enormous bearings turn without a sound. Each one answers a different frequency. The whole valley seems to be part of a single instrument.'),
]
export const titanic = {
  id:'titanic', name:'RMS Titanic', position:new Vector3(trench.x, -trench.depth+15, trench.z),
  region:zone(trench.x,trench.z,-trench.depth),
  hint:'Follow the marker to the cable. Ride it to three wildlife stops and the bow, or hold Dive to descend freely. Start a photo dive to join the cable now.',
  note:'The rail came into view first, then the anchors. Just behind the bow, an open cargo hatch leads into the hold. Beyond the staircase and boilers, the stern lies across a gap in the hull.'
}
export const sites = [...songSites,titanic]
export type Site = typeof sites[number]

export const species = {
  manta: { name: 'Satin manta', note: 'Two curled fins frame its mouth. It banks into the sun, then glides back over the arch with a single stroke.' },
  tang: { name: 'Sunfin tang', note: 'These bright little fish flicker in and out of the coral like chips of gold.' },
  banner: { name: 'Reef bannerfish', note: 'Long white streamers trail the school as it threads the gaps between the rocks.' },
  shoal: { name: 'Silver sprat', note: 'Hundreds of mirrored flanks turn together. For a moment the school looks like a single animal.' },
  turtle: { name: 'Jade turtle', note: 'It drifts on the current between strokes, then noses down into the kelp to graze.' },
  whale: { name: 'Blueback whale', note: 'Light rolls down a back the length of a ship. A low call lingers long after the tail disappears.' },
  jelly: { name: 'Moonbell', note: 'The bells pulse in loose synchrony. Each one leaves a faint trail of blue as it climbs.' },
  lantern: { name: 'Lanternfish', note: 'A line of lights hangs below each fish. From underneath they look like a patch of starry sky.' },
  dolphin: { name: 'Ribbon dolphin', note: 'A pale ribbon runs from eye to tail. They answer sonar, race a fast boat and never swim past a chance to leap.' },
  aster: { name: 'Aster whale', note: 'The missing voice. Every point of light along its back matches a note from the chart. As it passes overhead, the instrument in the rift sings back.' },
}
export type Species = keyof typeof species
export type Sighting = { id: Species, position: Vector3, feeding?:boolean }

export function bearing(from: Vector3, to: Vector3) {
  return Math.atan2(to.x - from.x, from.z - to.z)
}

const reefChart={x:0,z:CENTER_Z,radius:RADIUS}
const wideChart={x:-37,z:-140,radius:272}
export function chartView(p:Vector3) {
  return Math.hypot(p.x,p.z-CENTER_Z)>RADIUS-10 || p.y< -3700 ? wideChart : reefChart
}
export function chartUV(x: number, z: number, view=reefChart) {
  return [clamp(.5 + (x-view.x) / (2 * view.radius)), clamp(.5 + (z-view.z) / (2 * view.radius))]
}
