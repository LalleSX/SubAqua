// Distances, time compression and exposure are deliberately arcade-scale.
export type Point = { x: number; y: number }
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const wrap = (n: number) => ((n % 360) + 360) % 360
export const delta = (a: number, b: number) => wrap(b - a + 180) - 180
export const rad = (deg: number) => (deg * Math.PI) / 180
export const vector = (a: number, d = 1): Point => ({ x: Math.sin(rad(a)) * d, y: -Math.cos(rad(a)) * d })
export const plus = (p: Point, q: Point): Point => ({ x: p.x + q.x, y: p.y + q.y })
export const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
export const bearing = (p: Point, q: Point) => wrap((Math.atan2(q.x - p.x, p.y - q.y) * 180) / Math.PI)
export const pad = (n: number, width = 2) => String(Math.round(n)).padStart(width, '0')
export const degrees = (a: number) => pad(wrap(Math.round(a)), 3) + '°'
export const clock = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((n) => pad(n)).join(':')
export const origin = { x: 0, y: 0 }
export const limit = 12
export const captureRadius = 0.45
export const signatures = [
  { name: 'Freighter', peaks: [3, 6, 9], clue: 'Three low tones', call: 'Meridian' },
  { name: 'Patrol ship', peaks: [12, 14, 21, 23], clue: 'Two pairs of high tones', call: 'Sentinel' },
  { name: 'Research sub', peaks: [5, 19], clue: 'Two widely spaced tones', call: 'Calypso' },
  { name: 'Ferry', peaks: [10, 13, 16], clue: 'Three midrange tones', call: 'Orchid' },
  { name: 'Icebreaker', peaks: [4, 5, 6, 22], clue: 'A low cluster and a high tone', call: 'Northstar' },
]
type Track = [angle: number, distance: number, type: number]
type Mission = {
  name: string
  sector: string
  beacon: string
  end: Point
  heading: number
  depth: number
  tracks: Track[]
  intercept: string
  tip: string
  decoded: string
}
export const missions: Mission[] = [
  {
    name: 'Silent Passage',
    sector: 'Norwegian Sea',
    beacon: 'Alpha',
    end: vector(11, 6.7),
    heading: 32,
    depth: 0,
    tracks: [
      [310, 4.8, 0],
      [62, 3.65, 1],
      [147, 5.2, 2],
    ],
    intercept: 'All stations, patrol vessel east of Alpha. Maintain radio silence.',
    decoded: 'Sentinel calls in from the eastern channel. Patrol zone plotted on your displays.',
    tip: 'Select each amber diamond. Match the bright peaks to a vessel, then tap Alpha to steer there.',
  },
  {
    name: 'Under the Ice',
    sector: 'Fram Strait',
    beacon: 'Bravo',
    end: vector(297, 8.6),
    heading: 257,
    depth: 220,
    tracks: [
      [259, 4.2, 4],
      [303, 4.6, 1],
      [33, 3.6, 3],
    ],
    intercept: 'Encrypted relay below the ice. Tune the receiver in Comms to recover Bravo’s depth.',
    decoded: 'Bravo relay is below the ice. Receiver window 200 to 240 meters.',
    tip: 'Decode the transmission in Comms. Use silent running to slip past the patrol.',
  },
  {
    name: 'Last Light',
    sector: 'Lofoten Basin',
    beacon: 'Echo',
    end: vector(139, 10.1),
    heading: 107,
    depth: 80,
    tracks: [
      [103, 5.4, 1],
      [198, 4.2, 2],
      [145, 7.8, 0],
      [154, 6.1, 1],
    ],
    intercept: 'Two patrols crossing the basin. Decode Echo’s depth in Comms before arrival.',
    decoded: 'Echo is listening at 60 to 100 meters. Patrol zones marked on the map.',
    tip: 'The outer contact needs a closer pass or an active ping. Watch for two patrols en route to Echo.',
  },
]
export interface Contact extends Point {
  id: string
  type: number
  identified: boolean
  start: Point
  phase: number
}
export interface Message {
  time: number
  from: string
  text: string
}
export type Status = 'live' | 'detected' | 'complete'
export class Voyage {
  index: number
  mission: Mission
  contacts: Contact[]
  pos = { ...origin }
  heading: number
  course: number
  speed = 5
  throttle = 5
  depth = 120
  dive = 120
  time = 0
  started = false
  silent = false
  exposure = 0
  peak = 0
  status: Status = 'live'
  pingAge = 100
  pings = 0
  channel = 50
  carrier = 0
  decoded = false
  route: Point | null = null
  trail: Point[] = []
  messages: Message[] = []
  warned = false
  arrival = false
  log = (from: string, text: string) => this.messages.unshift({ time: this.time, from, text })
  constructor(index = 0) {
    this.index = index
    this.mission = missions[index]
    this.carrier = [73, 28, 86][index]
    this.course = this.heading = this.mission.heading
    this.contacts = this.mission.tracks.map(([angle, d, type], i) => {
      const start = vector(angle, d)
      return { ...start, id: 'C-' + pad(i + 1), type, identified: false, start, phase: i * 1.67 + index }
    })
    this.log('Command', this.mission.tip)
    this.log('Intercept', this.mission.intercept)
  }
  get identified() {
    return this.contacts.filter((c) => c.identified).length
  }
  get inZone() {
    return distance(this.pos, this.mission.end) < captureRadius
  }
  get depthOK() {
    return !this.mission.depth || (this.decoded && Math.abs(this.depth - this.mission.depth) <= 20)
  }
  get reception() {
    return Math.max(0, 100 - 2 * Math.abs(this.channel - this.carrier))
  }
  decode() {
    if (this.decoded || this.reception < 96) return false
    this.decoded = true
    this.log('Decoded', this.mission.decoded)
    return true
  }
  get targetSpeed() {
    return this.silent ? Math.min(4, this.throttle) : this.throttle
  }
  get noise() {
    return Math.round(
      (6 + this.speed * 4.5 + Math.min(Math.abs(this.depth - this.dive), 5)) * (this.silent ? 0.55 : 1),
    )
  }
  get nearby() {
    return this.contacts.some((c) => c.type === 1 && distance(c, this.pos) < 2.45)
  }
  get change() {
    return (
      (this.nearby ? 4 + this.index : 0) +
      (this.noise > 60 ? 4 : 0) -
      (this.silent && this.speed <= 4 ? 7 : this.depth >= 180 ? 3.5 : 2)
    )
  }
  get boosted() {
    return this.pingAge < 15
  }
  signal(c: Contact) {
    return this.boosted || distance(this.pos, c) <= (this.silent ? 7 : 5.6)
  }
  steer(angle: number) {
    this.route = null
    this.course = wrap(Math.round(angle))
    this.started = true
  }
  navigate(p: Point) {
    if (distance(p, origin) > limit) return false
    this.steer(bearing(this.pos, p))
    this.route = p
    if (!this.throttle) this.throttle = 5
    return true
  }
  ping() {
    if (this.status !== 'live' || this.pingAge < 8) return false
    this.started = true
    this.pings++
    this.pingAge = 0
    this.addExposure(30)
    return true
  }
  private addExposure(amount: number) {
    this.exposure = clamp(this.exposure + amount, 0, 100)
    this.peak = Math.max(this.peak, this.exposure)
    if (this.exposure >= 100) this.status = 'detected'
  }
  identify(c: Contact, type: number) {
    if (this.status !== 'live' || !this.signal(c) || c.identified) return false
    this.started = true
    if (c.type !== type) {
      this.addExposure(12)
      return false
    }
    c.identified = true
    const sig = signatures[type]
    this.log(
      'Analysis',
      c.id +
        ' identified. ' +
        sig.name +
        ' ' +
        sig.call +
        (type === 1 ? '. Patrol zone marked on chart.' : '.'),
    )
    this.checkGoal()
    return true
  }
  private checkGoal() {
    if (this.inZone && this.depthOK && this.identified === this.contacts.length && this.status === 'live')
      this.status = 'complete'
  }
  update(dt: number) {
    if (!this.started || this.status !== 'live') return
    this.time += dt
    this.pingAge += dt
    for (const [i, c] of this.contacts.entries()) {
      // Contacts trace small circuits around the station they patrol.
      const offset = vector(c.phase * 57 + this.time * (i % 2 ? 1.25 : -1.6), 0.65)
      const initial = vector(c.phase * 57, 0.65)
      c.x = c.start.x + offset.x - initial.x
      c.y = c.start.y + offset.y - initial.y
    }
    const turn = this.silent ? 10 : 16
    if (this.route) this.course = bearing(this.pos, this.route)
    const error = delta(this.heading, this.course)
    this.heading = wrap(this.heading + clamp(error, -turn * dt, turn * dt))
    // Turn in place before accelerating away from a chart edge or toward a close fix.
    const desired = this.route && Math.abs(error) > 40 ? 0 : this.targetSpeed
    this.speed += clamp(desired - this.speed, -4 * dt, 2.4 * dt)
    this.depth += clamp(this.dive - this.depth, -10 * dt, 10 * dt)
    const travel = this.speed * dt * 0.008
    const next = plus(this.pos, vector(this.heading, travel))
    if (distance(next, origin) > limit) {
      this.throttle = this.speed = 0
      this.route = null
      if (this.messages[0].from !== 'Boundary')
        this.log('Boundary', 'Sector limit. Plot a course back into the chart.')
    } else {
      this.pos = next
      if (!this.trail.length || distance(this.pos, this.trail.at(-1)!) > 0.13) {
        this.trail.push(this.pos)
        if (this.trail.length > 300) this.trail.shift()
      }
    }
    if (this.route && distance(this.pos, this.route) < 0.17 + this.speed * this.speed * 0.001) {
      this.route = null
      this.throttle = 0
    }
    this.addExposure(dt * this.change)
    if (this.exposure >= 50 && !this.warned) {
      this.warned = true
      this.log('Warning', 'Exposure rising. Engage silent running.')
    } else if (this.exposure < 25) this.warned = false
    if (this.inZone && !this.arrival) {
      this.arrival = true
      if (!this.depthOK)
        this.log(
          'Relay',
          this.decoded ? this.mission.decoded : 'Tune the receiver in Comms for the arrival depth.',
        )
      else if (this.identified < this.contacts.length)
        this.log('Relay', 'Identify the remaining contacts to finish the mission.')
    } else if (!this.inZone) this.arrival = false
    this.checkGoal()
  }
}
