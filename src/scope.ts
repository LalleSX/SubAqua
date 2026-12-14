import { bearing, clamp, degrees, distance, limit, origin, plus, rad, vector } from './simulation.ts'
import type { Voyage, Point, Contact } from './simulation.ts'

type Ctx = CanvasRenderingContext2D
const tau = Math.PI * 2
const mint = '#73ffe0'
const gold = '#ffbf63'
const font = '"IBM Plex Mono", monospace'
const face = 429
const terrainSpan = 42
const arc = (ctx: Ctx, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
}
function line(ctx: Ctx, p: Point, q: Point) {
  ctx.beginPath()
  ctx.moveTo(p.x, p.y)
  ctx.lineTo(q.x, q.y)
  ctx.stroke()
}
function sheet(size: number) {
  const s = document.createElement('canvas')
  s.width = s.height = size
  return s
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// A fixed field of depth contours. The chart and scope sample the same texture.
function makeTerrain(mission: number) {
  const rng = random(519 + mission)
  const n = 2048
  const chart = sheet(n)
  const c = chart.getContext('2d')!
  const pixels = c.createImageData(n, n)
  const field = new Float32Array(n * n)
  for (let octave = 0; octave < 7; octave++) {
    const cells = 12 << octave
    const amp = 1.65 * 0.61 ** octave
    const values = Float32Array.from({ length: (cells + 1) ** 2 }, () => (rng() - 0.5) * amp)
    for (let y = 0, i = 0; y < n; y++) {
      const row = (y * cells) / n
      const v = row - (row | 0)
      const sy = v * v * (3 - 2 * v)
      for (let x = 0; x < n; x++, i++) {
        const col = (x * cells) / n
        const u = col - (col | 0)
        const sx = u * u * (3 - 2 * u)
        const k = (row | 0) * (cells + 1) + (col | 0)
        const a = values[k] * (1 - sx) + values[k + 1] * sx
        const b = values[k + cells + 1] * (1 - sx) + values[k + cells + 2] * sx
        field[i] += a * (1 - sy) + b * sy
      }
    }
  }
  for (let y = 0, i = 0; y < n; y++) {
    const wy = (y / n - 0.5) * terrainSpan
    const channel = 0.38 * wy + 0.95 * Math.sin(wy * 0.81 + mission)
    for (let x = 0; x < n; x++, i++) {
      const wx = (x / n - 0.5) * terrainSpan
      const h = Math.abs(wx - channel) * 0.37 + field[i] + Math.abs(wy) * 0.055
      const grain = rng()
      const band = Math.abs((((h + 4) * 4.3) % 1) - 0.5)
      const contour = Math.max(0, 1 - band * 6)
      const elevation = clamp((h - 1.13) * 0.65, 0, 1)
      const brightness =
        elevation * (12 + grain * 23 + contour * (30 + grain * 35)) + (h > 2.42 ? 6 + grain * 15 : 0)
      const j = i * 4
      pixels.data[j] = brightness * 0.35
      pixels.data[j + 1] = brightness
      pixels.data[j + 2] = brightness * 0.87
      pixels.data[j + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  return chart
}

function phosphor() {
  const n = 1060,
    screen = sheet(n),
    c = screen.getContext('2d')!
  const pixels = c.createImageData(n, n)
  const rng = random(13)
  for (let i = 0; i < n * n; i++) {
    const v = rng() ** 3 * 28 + (rng() > 0.996 ? rng() * 108 : 0)
    pixels.data[i * 4] = v * 0.58
    pixels.data[i * 4 + 1] = v
    pixels.data[i * 4 + 2] = v * 0.9
    pixels.data[i * 4 + 3] = 255
  }
  c.putImageData(pixels, 0, 0)
  return screen
}

function ticks(c: Ctx, r: number, labelScale: number) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let a = 0; a < 360; a++) {
    const major = a % 10 === 0,
      mid = a % 5 === 0
    c.strokeStyle = major ? '#bce6e3' : mid ? '#79aeae' : '#557679'
    c.lineWidth = major ? 2.5 : 1.45
    line(c, vector(a, r), vector(a, r + (major ? 16 : mid ? 11 : 6)))
    if (a % 30 === 0) {
      const p = vector(a, r + 37)
      c.font = (a % 90 ? '500 ' + 21 * labelScale : '600 ' + 26 * labelScale) + 'px ' + font
      c.fillStyle = a === 0 ? mint : a % 90 ? '#accccd' : '#e1f4ef'
      c.fillText(a % 90 ? String(a).padStart(3, '0') : 'NESW'[a / 90], p.x, p.y)
    }
  }
}

function grid(c: Ctx, range: number) {
  c.lineWidth = 1.3
  for (let a = 0; a < 180; a += 15) {
    c.strokeStyle = a % 90 === 0 ? '#61e9d76b' : '#57ceb833'
    if (a % 45) c.setLineDash([3, 8])
    line(c, vector(a, -face), vector(a, face))
    c.setLineDash([])
  }
  for (let i = 1; i <= 8; i++) {
    const r = (i * face) / 8
    c.strokeStyle = i % 2 ? '#63e8d342' : '#5aebd190'
    if (i % 2) c.setLineDash([3, 6])
    arc(c, 0, 0, r)
    c.stroke()
    c.setLineDash([])
    if (!(i % 2) && i < 8) {
      c.fillStyle = '#86ccc4'
      c.font = '500 17px ' + font
      c.fillText((range * i) / 8 + '', 15, -r + 18)
    }
  }
  for (let i = 0; i < 360; i += 2) {
    c.strokeStyle = i % 10 ? '#73efd38f' : '#96ffeb'
    line(c, vector(i, face - 2), vector(i, face - (i % 10 ? 6 : 12)))
  }
  for (let a = 0; a < 360; a += 90) {
    c.strokeStyle = '#7edccc'
    for (let i = 1; i < 20; i++) {
      if (!(i % 5)) continue
      const p = vector(a, (face * i) / 20)
      const tick = vector(a + 90, 3)
      line(c, plus(p, tick), plus(p, vector(a - 90, 3)))
    }
  }
}

function sweep(c: Ctx, angle: number, noise: HTMLCanvasElement) {
  c.save()
  c.rotate(rad(angle) - Math.PI / 2)
  c.globalCompositeOperation = 'lighter'
  const g = c.createConicGradient(0, 0, 0)
  g.addColorStop(0, '#00000000')
  g.addColorStop(0.74, '#00000000')
  g.addColorStop(0.91, '#00edb52e')
  g.addColorStop(0.985, '#18ffb959')
  g.addColorStop(1, '#64ffd4a6')
  c.fillStyle = g
  c.fillRect(-face, -face, face * 2, face * 2)
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, face, -0.68, 0)
  c.closePath()
  c.save()
  c.clip()
  c.globalAlpha = 0.68
  c.drawImage(noise, -face, -face, face * 2, face * 2)
  c.restore()
  c.shadowBlur = 12
  c.shadowColor = '#18ffac'
  c.strokeStyle = '#87ffcf'
  c.lineWidth = 2.6
  line(c, origin, { x: face, y: 0 })
  c.restore()
}

function vessel(c: Ctx, angle: number, scale = 1) {
  c.save()
  c.rotate(rad(angle))
  c.scale(scale, scale)
  c.shadowBlur = 15
  c.shadowColor = '#49ffdb'
  c.fillStyle = '#e0fff8'
  c.strokeStyle = mint
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(0, -19)
  c.lineTo(13, 14)
  c.lineTo(0, 8)
  c.lineTo(-13, 14)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
}

function marker(
  c: Ctx,
  p: Point,
  label: string,
  known: boolean,
  hover: boolean,
  pulse: number,
  size: number,
) {
  const color = known ? mint : gold
  c.save()
  c.translate(p.x, p.y)
  c.scale(size, size)
  c.strokeStyle = color
  c.shadowColor = color
  c.shadowBlur = 12
  c.lineWidth = 2
  c.globalAlpha = 0.65 - pulse * 0.6
  arc(c, 0, 0, 16 + 18 * pulse)
  c.stroke()
  c.globalAlpha = 1
  c.rotate(Math.PI / 4)
  c.fillStyle = known ? '#0d5049' : '#543824'
  c.fillRect(-9, -9, 18, 18)
  c.strokeRect(-9, -9, 18, 18)
  c.shadowBlur = 7
  c.fillStyle = color
  c.fillRect(-4, -4, 8, 8)
  c.rotate(-Math.PI / 4)
  if (hover) {
    c.setLineDash([10, 22, 10, 0])
    c.strokeRect(-21, -21, 42, 42)
    c.setLineDash([])
  }
  c.shadowBlur = 4
  c.shadowColor = '#01090c'
  c.font = '600 22px ' + font
  c.textAlign = p.x > 240 ? 'right' : 'left'
  const x = p.x > 240 ? -21 : 21
  c.lineWidth = 5
  c.lineJoin = 'round'
  c.strokeStyle = '#061d1cc9'
  c.strokeText(label, x, 1)
  c.fillText(label, x, 1)
  c.restore()
}

export class Scope {
  canvas: HTMLCanvasElement
  ctx: Ctx
  range = 8
  chart = false
  terrain = makeTerrain(0)
  sector = 0
  noise = phosphor()
  hover?: Point
  hits: { p: Point; target: Contact | 'end' }[] = []
  size = 0
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
  }
  get scale() {
    return this.chart ? 450 / limit : face / this.range
  }
  get labelScale() {
    return clamp(630 / this.size, 1, 1.75)
  }
  project(p: Point, game: Voyage) {
    const center = this.chart ? origin : game.pos
    return { x: (p.x - center.x) * this.scale, y: (p.y - center.y) * this.scale }
  }
  pointer(e: PointerEvent | MouseEvent) {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1000 - 500,
      y: ((e.clientY - rect.top) / rect.height) * 1000 - 500,
    }
  }
  pick(p: Point) {
    // Let players click the caption, but prioritize any nearby marker.
    const size = this.labelScale
    const marker = this.hits
      .filter((h) => distance(h.p, p) < 35 * size)
      .sort((a, b) => distance(a.p, p) - distance(b.p, p))[0]
    return (
      marker?.target ??
      this.hits.find((h) => {
        const direction = h.p.x > (h.target === 'end' ? 200 : 240) ? -1 : 1
        const offset = (p.x - h.p.x) * direction
        return offset > 0 && offset < 80 * size && Math.abs(h.p.y - p.y) < 15 * size
      })?.target
    )
  }
  draw(game: Voyage, seconds: number) {
    const c = this.ctx
    const chart = this.chart,
      scale = this.scale
    if (game.index !== this.sector) this.terrain = makeTerrain((this.sector = game.index))
    this.size = this.canvas.clientWidth
    if (!this.size) return
    const n = Math.round(this.size * Math.min(2, Math.max(1.5, window.devicePixelRatio || 1)))
    if (n !== this.canvas.width) this.canvas.width = this.canvas.height = n
    c.setTransform(n / 1000, 0, 0, n / 1000, n / 2, n / 2)
    c.clearRect(-500, -500, 1000, 1000)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (!chart) ticks(c, face + 8, Math.min(1.37, this.labelScale))
    c.save()
    if (!chart) {
      arc(c, 0, 0, face)
      c.clip()
    }
    const bg = c.createRadialGradient(0, 0, 20, 0, 0, chart ? 720 : face * 1.1)
    bg.addColorStop(0, chart ? '#0a2532' : '#0a3939')
    bg.addColorStop(0.76, chart ? '#071d28' : '#042423')
    bg.addColorStop(1, '#021213')
    c.fillStyle = bg
    c.fillRect(-500, -500, 1000, 1000)
    const world = this.project(origin, game)
    const span = scale * terrainSpan
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = chart ? 0.92 : 0.78
    c.drawImage(this.terrain, world.x - span / 2, world.y - span / 2, span, span)
    c.globalAlpha = chart ? 0.37 : 0.8
    c.drawImage(this.noise, -500, -500, 1000, 1000)
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
    const player = this.project(game.pos, game)
    if (chart) {
      c.lineWidth = 1.3
      for (let i = -6; i <= 6; i++) {
        c.strokeStyle = i ? '#639ca960' : '#79f5e388'
        line(c, { x: 75 * i, y: -500 }, { x: 75 * i, y: 500 })
        line(c, { y: 75 * i, x: -500 }, { y: 75 * i, x: 500 })
        c.font = '500 18px ' + font
        c.fillStyle = '#9bcdcf'
        if (i !== 6) c.fillText(String.fromCharCode(i + 71), 75 * i + 37, -472)
      }
      c.strokeStyle = '#acc5c2a8'
      c.setLineDash([12, 10])
      arc(c, 0, 0, 450)
      c.stroke()
      c.setLineDash([])
      c.fillStyle = mint
      c.font = '600 22px ' + font
      c.fillText('N ↑', 0, -432)
      c.fillText('2 KM', -395, 435)
      c.strokeStyle = mint
      line(c, { x: -432, y: 457 }, { x: -357, y: 457 })
      c.fillStyle = '#98c9d0'
      c.fillText(game.mission.sector.toUpperCase(), 320, 459)
      c.strokeStyle = '#5bf3d67a'
      c.beginPath()
      for (const point of game.trail) {
        const p = this.project(point, game)
        c.lineTo(p.x, p.y)
      }
      c.stroke()
    } else {
      grid(c, this.range)
      sweep(c, this.reduced ? 52 : 38 + seconds * 23, this.noise)
      c.lineWidth = 1
      c.strokeStyle = '#0217153b'
      c.beginPath()
      for (let y = -face; y < face; y += 5) {
        c.moveTo(-face, y)
        c.lineTo(face, y)
      }
      c.stroke()
    }
    for (const contact of game.contacts) {
      if (contact.type !== 1 || !(contact.identified || game.boosted || game.decoded)) continue
      const p = this.project(contact, game)
      arc(c, p.x, p.y, scale * 2.45)
      c.fillStyle = '#ff87521c'
      c.fill()
      c.strokeStyle = '#ff925acc'
      c.lineWidth = 2
      c.setLineDash([8, 6])
      c.stroke()
      c.setLineDash([])
    }
    if (game.pingAge < 2.3) {
      c.strokeStyle = '#affff8'
      c.lineWidth = 4
      c.globalAlpha = 1 - game.pingAge / 2.3
      arc(c, player.x, player.y, game.pingAge * (chart ? 370 : 232))
      c.stroke()
      c.globalAlpha = 1
    }
    const aim = game.route
      ? this.project(game.route, game)
      : plus(player, vector(game.course, chart ? 135 : face))
    c.lineWidth = 2.1
    c.strokeStyle = '#9cfbe6cc'
    c.setLineDash([10, 10])
    line(c, player, aim)
    c.setLineDash([])
    if (game.route) {
      arc(c, aim.x, aim.y, 10)
      c.stroke()
    }
    if (this.hover && !this.pick(this.hover) && distance(this.hover, origin) < (chart ? 450 : face)) {
      c.strokeStyle = '#c2fbf594'
      c.setLineDash([4, 8])
      line(c, player, this.hover)
      c.setLineDash([])
      c.font = '500 20px ' + font
      c.fillStyle = '#b8f5ed'
      c.fillText(
        degrees(bearing(player, this.hover)),
        clamp(this.hover.x, -350, 350),
        this.hover.y > 0 ? this.hover.y - 28 : this.hover.y + 28,
      )
    }
    c.restore()
    if (!chart) {
      c.save()
      arc(c, 0, 0, face)
      c.lineWidth = 3
      c.shadowBlur = 10
      c.strokeStyle = '#68edce'
      c.shadowColor = '#12ffbb'
      c.stroke()
      c.rotate(rad(game.course))
      c.beginPath()
      c.moveTo(0, -face + 5)
      c.lineTo(10, -face - 19)
      c.lineTo(-10, -face - 19)
      c.closePath()
      c.fillStyle = mint
      c.fill()
      c.restore()
    }
    const end = this.project(game.mission.end, game)
    const markerPos =
      !chart && distance(origin, end) > face - 26 ? vector(bearing(origin, end), face - 26) : end
    this.hits = [{ p: markerPos, target: 'end' }]
    c.save()
    c.translate(markerPos.x, markerPos.y)
    c.scale(this.labelScale, this.labelScale)
    c.strokeStyle = mint
    c.fillStyle = '#0a443d'
    c.lineWidth = 2.5
    arc(c, 0, 0, 15)
    c.fill()
    c.stroke()
    c.fillStyle = mint
    c.fillRect(-4, -7, 2, 15)
    c.fillRect(-3, -7, 9, 7)
    c.font = '600 19px ' + font
    c.textAlign = markerPos.x > 200 ? 'right' : 'left'
    const text = game.mission.beacon.toUpperCase()
    const offset = markerPos.x > 200 ? -22 : 22
    c.strokeStyle = '#071f20'
    c.lineWidth = 5
    c.strokeText(text, offset, 1)
    c.fillText(text, offset, 1)
    c.restore()
    c.save()
    c.translate(player.x, player.y)
    c.strokeStyle = '#9afde1aa'
    c.lineWidth = 1.6
    arc(c, 0, 0, 29)
    c.stroke()
    vessel(c, game.heading)
    c.restore()
    for (const contact of game.contacts) {
      const p = this.project(contact, game)
      if (!chart && distance(origin, p) > face - 6) continue
      this.hits.push({ p, target: contact })
      marker(
        c,
        p,
        contact.id,
        contact.identified,
        !!this.hover && distance(p, this.hover) < 38 * this.labelScale,
        this.reduced ? 0.35 : (seconds * 0.48 + contact.phase) % 1,
        this.labelScale,
      )
    }
  }
}
