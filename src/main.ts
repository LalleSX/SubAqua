import './style.css'
import { button, chrome, icon } from './ui.ts'
import {
  Voyage,
  missions,
  signatures,
  clamp,
  bearing,
  degrees,
  distance,
  pad,
  clock,
  delta,
} from './simulation.ts'
import type { Contact } from './simulation.ts'
import { Scope } from './scope.ts'
import { Sound } from './audio.ts'

document.body.classList.add('playing')
document.body.innerHTML = chrome
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const on = (id: string, fn: () => void) => (el(id).onclick = fn)
function set(id: string, text: string) {
  const item = el(id)
  if (item.textContent !== text) item.textContent = text
}
const scope = new Scope(el('scope'))
const sound = new Sound()
const dialog = el<HTMLDialogElement>('dialog')
const speed = el<HTMLInputElement>('speed'),
  depth = el<HTMLInputElement>('depth')
const rates = document.querySelectorAll<HTMLButtonElement>('[data-rate]')
const wave = el<HTMLCanvasElement>('wave').getContext('2d')!
const zoom = [2, 4, 8, 12, 16, 24]
let game = new Voyage()
let rate = 1,
  elapsed = 0,
  last = 0,
  lastUpdate = 0,
  seen = 0
let notice = 0
let best: number[] = []
try {
  const records = JSON.parse(localStorage.getItem('subaqua-times') || '[]')
  if (Array.isArray(records)) best = records
} catch {
  /* Private sessions can play without a saved time. */
}

function toast(text: string) {
  set('toast', text)
  el('toast').classList.add('visible')
  clearTimeout(notice)
  notice = window.setTimeout(() => el('toast').classList.remove('visible'), 3200)
}
function updateRate(n: number) {
  rate = n
  rates.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === n)))
}
function renderMission() {
  set('missionNo', 'Mission ' + pad(game.index + 1))
  set('missionName', game.mission.name)
  set('count', pad(game.contacts.length))
  el('rows').innerHTML = game.contacts
    .map(
      (c) =>
        `<button id="${c.id}" aria-label="Analyze contact ${c.id}"><span><i class="diamond"></i><span>${c.id}<small></small></span></span><span></span><span></span></button>`,
    )
    .join('')
  game.contacts.forEach((c) => on(c.id, () => analyze(c)))
}
function drawWave(t: number) {
  wave.clearRect(0, 0, 640, 100)
  wave.strokeStyle = '#64e6d1'
  wave.lineWidth = 2.3
  wave.beginPath()
  for (let x = 0; x < 640; x += 5) {
    const v = Math.sin(x * 0.31 + t * 3) * Math.sin(x * 0.144 + t * 2)
    const size =
      3 +
      (0.34 + 0.66 * Math.cos((x - 320) * 0.021 - t) ** 4) *
        Math.sin((x / 640) * Math.PI) ** 0.45 *
        (17 + 60 * Math.abs(v))
    wave.moveTo(x, 50 - size * 0.54)
    wave.lineTo(x, 50 + size * 0.54)
  }
  wave.stroke()
  wave.fillStyle = '#78efd688'
  wave.fillRect(0, 49, 640, 2)
}
function meter(id: string, n: number) {
  const m = el(id)
  m.querySelector('b')!.textContent = Math.round(n) + '%'
  m.classList.toggle('alert', n > 50 && n < 80)
  m.classList.toggle('danger', n >= 80)
  m.style.setProperty('--fill', Math.round(n / 5) * 5 + '%')
}
function task(id: string, complete: boolean, description: string) {
  const markup = (complete ? '<i class="done">' + icon('check') + '</i>' : '<i></i>') + description
  if (el(id).dataset.task !== markup) {
    el(id).innerHTML = markup
    el(id).dataset.task = markup
  }
}
function refresh() {
  const g = game
  const current = degrees(g.heading)
  set('heading', current)
  el('needle').style.transform = 'rotate(' + g.heading + 'deg)'
  el('dial').setAttribute('aria-valuenow', String(Math.round(g.course) % 360))
  set('orderHeading', Math.abs(delta(g.heading, g.course)) > 1 ? '→ ' + degrees(g.course) : '')
  set('speedVal', g.speed.toFixed(1))
  set('depthVal', String(Math.round(g.depth)))
  set('depthOrder', g.dive !== g.depth ? '→ ' + g.dive : '')
  set('speedOrder', g.targetSpeed !== g.speed ? '→ ' + g.targetSpeed : '')
  speed.value = String(g.targetSpeed)
  depth.value = String(g.dive)
  for (const input of [speed, depth])
    input.style.setProperty('--amount', (+input.value / +input.max) * 100 + '%')
  el('silent').setAttribute('aria-pressed', String(g.silent))
  set('switchStatus', g.silent ? 'On' : 'Off')
  set('clock', clock(g.time))
  set('miniClock', clock(g.time))
  set('mode', g.boosted ? 'Active' : 'Passive')
  set('range', scope.range + ' KM')
  el<HTMLButtonElement>('minus').disabled = scope.range === zoom.at(-1)
  el<HTMLButtonElement>('plus').disabled = scope.range === zoom[0]
  const wait = Math.ceil(8 - g.pingAge)
  const ping = el<HTMLButtonElement>('ping')
  ping.disabled = wait > 0
  ping.querySelector('span')!.textContent = wait > 0 ? 'Charging ' + wait + 's' : 'Active ping'
  meter('noise', g.noise)
  meter('exposure', g.exposure)
  const state = el('state')
  state.classList.toggle('alert', g.exposure < 75 && g.change > 0)
  state.classList.toggle('danger', g.exposure >= 75)
  state.querySelector('span')!.textContent =
    g.exposure >= 100 ? 'Detected' : g.exposure >= 75 ? 'Critical' : g.change > 0 ? 'Exposed' : 'Undetected'
  task(
    'taskID',
    g.identified === g.contacts.length,
    'Identify all contacts <b>' + g.identified + '/' + g.contacts.length + '</b>',
  )
  task('taskNav', g.inZone && g.depthOK, 'Reach waypoint <em>' + g.mission.beacon + '</em>')
  el('taskRelay').hidden = !g.mission.depth
  if (g.mission.depth)
    task(
      'taskRelay',
      g.depthOK,
      g.decoded ? 'Depth ' + (g.mission.depth - 20) + '–' + (g.mission.depth + 20) + ' m' : 'Tune in Comms',
    )
  for (const c of g.contacts) {
    const row = el(c.id)
    row.classList.toggle('known', c.identified)
    row.children[1].textContent = degrees(bearing(g.pos, c))
    row.children[2].textContent = distance(g.pos, c).toFixed(1) + ' km'
    row.querySelector('small')!.textContent = c.identified ? signatures[c.type].name : ''
  }
  const msg = g.messages[0]
  set('sender', msg.from)
  set('message', msg.text)
  set('stamp', clock(msg.time))
  el('unread').hidden = seen >= g.messages.length
  state.title = state.querySelector('span')!.textContent!
  sound.motor(dialog.open || !g.started || g.status !== 'live' ? null : g.speed)
}
function station(chart: boolean) {
  scope.chart = chart
  scope.hover = undefined
  el('station').classList.toggle('chart', chart)
  el('sonar').setAttribute('aria-pressed', String(!chart))
  el('chart').setAttribute('aria-pressed', String(chart))
  if (chart) toast('Tap the chart to plot a route')
  else el('toast').classList.remove('visible')
}
function scale(step: number) {
  scope.range = zoom[clamp(zoom.indexOf(scope.range) + step, 0, zoom.length - 1)]
  refresh()
}
function adjust(type: 'speed' | 'depth', value: number) {
  game.started = true
  if (type === 'speed') {
    game.throttle = clamp(value, 0, game.silent ? 4 : 20)
    if (game.silent && value > 4) toast('Silent running limits speed to 4 kn')
    if (!game.throttle) game.route = null
  } else game.dive = clamp(value, 0, 300)
  refresh()
}
function silent() {
  game.started = true
  game.silent = !game.silent
  toast(game.silent ? 'Silent running  ·  4 kn limit' : 'Standard propulsion')
  refresh()
}
function ping() {
  if (game.ping()) {
    sound.ping()
    toast('Signals amplified for 15s  ·  +30 exposure')
    refresh()
  }
}
function navigate(end = game.mission.end) {
  if (!game.navigate(end)) return toast('Outside sector boundary')
  toast(
    (end === game.mission.end ? game.mission.beacon : 'Course') +
      '  ·  ' +
      degrees(game.course) +
      '  /  ' +
      distance(game.pos, end).toFixed(1) +
      ' km',
  )
  refresh()
}
function mute() {
  sound.toggle()
  const b = el('sound')
  b.innerHTML = icon(sound.enabled ? 'audio' : 'muted')
  b.setAttribute('aria-label', (b.title = (sound.enabled ? 'Mute' : 'Enable') + ' sound (M)'))
}

// Modal stations freeze both the vessel and the mission clock.
function modal(title: string, label: string, body: string, dismiss = true) {
  dialog.innerHTML = `<div class="modalHead"><div><div class="kicker">${label}</div><h2 id="modalTitle">${title}</h2></div>
    ${dismiss ? button('close', 'close', 'Close') : ''}</div>${body}`
  if (dismiss) on('close', close)
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  refresh()
}
function close() {
  sound.hush()
  dialog.close()
  refresh()
}
dialog.oncancel = (e) => {
  e.preventDefault()
  if (game.status === 'live') close()
}
dialog.onclick = (e) => {
  const r = dialog.getBoundingClientRect()
  if (
    e.target === dialog &&
    game.status === 'live' &&
    (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
  )
    close()
}
function start(i: number) {
  game = new Voyage(i)
  seen = 0
  scope.range = i === 0 ? 8 : 12
  station(false)
  updateRate(1)
  renderMission()
  close()
}
function manual() {
  modal(
    'Field manual',
    'Nautilus  /  SSN-07',
    `
    <div class="guide">
      <h3>01 &nbsp; Listen</h3><p>Select an amber diamond or a contact row. Match its brightest signal peaks with one of the recorded profiles. A wrong match costs 12 exposure. Check Comms for intercepted clues.</p>
      <h3>02 &nbsp; Navigate</h3><p>Tap the sonar to set a heading. Tap a point on the map or the green waypoint flag to steer there and stop automatically. Your vessel moves on the first order. The contour lines show seafloor relief and are safe to cross.</p>
      <h3>03 &nbsp; Stay hidden</h3><p>Patrol zones and noise above 60% raise exposure. At 100% the mission ends. Silent running caps speed at 4 kn and lowers exposure. Depths of 180 m or more slow exposure gain.</p>
      <h3>04 &nbsp; Tune the receiver</h3><p>Open Comms and slide the tuner toward a stronger signal. Decode at 96% or above to reveal patrol zones. Missions 02 and 03 require this to recover the arrival depth.</p>
      <h3>05 &nbsp; Extend your range</h3><p>Passive analysis works within 5.6 km, or 7 km while silent. Active ping reveals patrol zones and amplifies all signals for 15 seconds at a cost of 30 exposure. Zoom only changes the display.</p>
      <h3>Controls</h3><div class="shortcuts">
      <span>A / D</span> Turn 5° <span>W / S</span> Speed <span>↑ / ↓</span> Depth
      <span>Space</span> Active ping <span>R</span> Silent running <span>1 / 2 / 3</span> Sonar / Map / Comms
      <span>Esc / P</span> Pause <span>M</span> Sound</div>
    </div><button class="primary" id="return">Return to helm</button>`,
  )
  on('return', close)
}
function brief() {
  const m = game.mission
  modal(
    m.name,
    'Mission ' + pad(game.index + 1) + '  /  ' + m.sector,
    `
    <p>${m.tip}</p><p class="quote">${game.decoded ? m.decoded : m.intercept}</p>
    <div class="coordinates">${icon('flag')} ${m.beacon} &nbsp; ${degrees(bearing(game.pos, m.end))} &nbsp; ${distance(game.pos, m.end).toFixed(1)} km</div>
    <div class="actionRow"><button class="primary" id="auto">${icon('heading')}Plot to ${m.beacon}</button><button class="option" id="list">Missions</button></div>
    ${m.depth && !game.decoded ? '<button class="primary" id="relay">Tune receiver</button>' : ''}`,
  )
  on('auto', () => {
    close()
    navigate()
  })
  on('list', pause)
  if (el('relay')) on('relay', comms)
}
function comms() {
  seen = game.messages.length
  const codes = game.contacts.map((c) => signatures[c.type])
  const clues = [...new Set(codes)]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => '<li>' + s.call + '  /  ' + s.name + '<small>' + s.clue + '</small></li>')
    .join('')
  modal(
    'Communications',
    'Receiver  /  Channel 07',
    `
    ${
      game.decoded
        ? ''
        : `<div class="tuner">
      <div class="signalHead"><label for="channel">Signal lock</label><span id="reception"></span></div>
      <canvas id="signal" width="900" height="135"></canvas>
      <input id="channel" type="range" min="0" max="100" step="1" value="${game.channel}">
      <div class="actionRow"><span>Tune to 96% to reveal ${game.mission.depth ? 'arrival depth' : 'patrol zones'}.</span><button class="primary" id="decode">Decode</button></div>
    </div>`
    }
    <div class="logs">${game.messages.map((m) => `<article><div>${clock(m.time)} &nbsp; ${m.from}</div><p>${m.text}</p></article>`).join('')}</div>
    <h3>Intercepted roll call</h3><ul class="clues">${clues}</ul><button class="primary" id="return">Return to helm</button>`,
  )
  on('return', close)
  if (game.decoded) return
  const channel = el<HTMLInputElement>('channel')
  const plot = el<HTMLCanvasElement>('signal').getContext('2d')!
  const tune = () => {
    game.channel = Number(channel.value)
    const power = game.reception
    el<HTMLButtonElement>('decode').disabled = power < 96
    set('reception', power + '%')
    channel.style.setProperty('--amount', channel.value + '%')
    plot.clearRect(0, 0, 900, 135)
    plot.beginPath()
    plot.strokeStyle = power >= 96 ? '#96ffde' : '#f6b775'
    plot.lineWidth = 2.8
    for (let i = 0; i < 900; i++) {
      const tone = Math.sin(i * 0.07) * Math.cos(i * 0.012)
      const staticNoise = (Math.random() - 0.5) * 0.8
      plot.lineTo(i, 67 + tone * power * 0.55 + staticNoise * (100 - power))
    }
    plot.stroke()
  }
  channel.oninput = () => {
    tune()
    sound.tone(150 + game.reception * 5, 0.16, 0.065)
  }
  on('decode', () => {
    if (game.decode()) {
      sound.match()
      comms()
    }
  })
  tune()
}
function spectrum(type: number, live: boolean) {
  const sig = signatures[type]
  let bars = ''
  for (let i = 1; i <= 25; i++) {
    const peak = sig.peaks.includes(i)
    const h = peak ? 54 + ((i * 32) % 25) : 6 + ((i * 41 + type * 5) % 11)
    bars += `<rect x="${i * 10 - 8}" y="${84 - h}" width="6" height="${h}" rx="1" opacity="${peak ? 1 : 0.4}"/>`
  }
  return `<svg role="img" aria-label="Peaks at ${sig.peaks.join(', ')}" class="spectrum ${live ? 'live' : ''}" viewBox="0 0 250 90" preserveAspectRatio="none">${bars}</svg>`
}
function analyze(c: Contact) {
  const sig = signatures[c.type]
  const options = [...new Set(game.contacts.map((t) => t.type))].sort((a, b) => a - b)
  const readout =
    degrees(bearing(game.pos, c)) + ' &nbsp; / &nbsp; ' + distance(game.pos, c).toFixed(1) + ' km'
  if (c.identified) {
    modal(
      sig.name + ' ' + sig.call,
      c.id + '  /  Identified',
      `
      <div class="coordinates">${readout}</div>${spectrum(c.type, true)}
      <p>${sig.clue}. ${c.type === 1 ? 'Avoid the orange patrol zone or engage silent running.' : 'This vessel is safe to approach.'}</p>
      <button class="primary" id="sample">${icon('phones')}Listen</button>`,
    )
  } else if (!game.signal(c)) {
    modal(
      c.id + ' · Weak signal',
      readout,
      `
      <p>Move within 5.6 km, engage silent running for 7 km range or send an active ping to amplify distant signals.</p>
      <div class="actionRow"><button class="option" id="approach">Approach</button><button id="boost" class="primary" ${game.pingAge < 8 ? 'disabled' : ''}>Ping +30%</button></div>`,
    )
    on('approach', () => {
      close()
      navigate({ x: c.x, y: c.y })
    })
    on('boost', () => {
      close()
      ping()
    })
    return
  } else {
    modal(
      'Identify ' + c.id,
      readout,
      `
      <div class="signalHead"><span>Incoming signal</span><button class="option" id="sample">${icon('phones')}Listen</button></div>
      ${spectrum(c.type, true)}
      <p>Match the peaks to a vessel profile.</p>
      <div class="profiles">${options.map((n) => `<button class="option profile" data-type="${n}">${spectrum(n, false)}${signatures[n].name}</button>`).join('')}</div>
      <div class="penalty" role="status" id="penalty">Wrong match adds 12% exposure</div>`,
    )
    dialog.querySelectorAll<HTMLButtonElement>('.profile').forEach(
      (b) =>
        (b.onclick = () => {
          if (game.identify(c, Number(b.dataset.type))) {
            close()
            sound.match()
            toast(c.id + '  /  ' + sig.name + ' identified')
          } else {
            sound.warning()
            b.disabled = true
            set('penalty', 'Mismatch  ·  ' + Math.round(game.exposure) + '% exposure  ·  Try again')
            refresh()
            if (game.status !== 'live') close()
          }
        }),
    )
  }
  on('sample', () => sound.sample(sig.peaks))
}
function pause() {
  modal(
    'Paused',
    'Mission ' + pad(game.index + 1) + '  /  ' + clock(game.time),
    `
    <div class="actionRow"><button class="primary" id="resume">${icon('play')}Resume</button>
    ${button('again', 'restart', 'Restart mission')}${button('guide', 'manual', 'Field manual')}
    ${document.fullscreenEnabled ? button('full', document.fullscreenElement ? 'shrink' : 'expand', 'Toggle fullscreen') : ''}</div>
    <h3>Mission select</h3>
    <div class="missions">${missions
      .map(
        (m, i) => `<button class="option" data-mission="${i}">${pad(i + 1)} &nbsp; ${m.name}
      <small>${best[i] ? clock(best[i]) : m.sector}</small>${icon('right')}</button>`,
      )
      .join('')}</div>`,
  )
  on('resume', close)
  on('again', () => restart(game.index))
  on('guide', manual)
  if (document.fullscreenEnabled)
    on('full', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
        el('full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')
      } catch {
        el('full').hidden = true
      }
    })
  dialog
    .querySelectorAll<HTMLButtonElement>('[data-mission]')
    .forEach((b) => (b.onclick = () => restart(Number(b.dataset.mission))))
}
function restart(i: number) {
  if (!game.started) return start(i)
  modal(
    'Start ' + missions[i].name + '?',
    'New deployment',
    `
    <p>Your current run will end.</p><div class="actionRow"><button class="primary" id="ok">Start mission</button>
    <button class="option" id="back">Cancel</button></div>`,
  )
  on('ok', () => start(i))
  on('back', pause)
}
function end() {
  const won = game.status === 'complete'
  if (won) {
    sound.match()
    best[game.index] = Math.min(best[game.index] || Infinity, game.time)
    try {
      localStorage.setItem('subaqua-times', JSON.stringify(best))
    } catch {
      /* storage disabled */
    }
  } else sound.warning()
  const last = game.index === missions.length - 1
  modal(
    won ? 'Mission complete' : 'Detected',
    game.mission.name,
    `
    <p>${won ? 'All contacts identified. Nautilus reached ' + game.mission.beacon + ' undetected.' : 'Exposure reached 100%. Use silent running near patrols and allow exposure to fall between pings.'}</p>
    <div class="stats"><span>Time<b>${clock(game.time)}</b></span><span>Peak exposure<b>${Math.round(game.peak)}%</b></span><span>Identified<b>${game.identified}/${game.contacts.length}</b></span></div>
    <div class="actionRow"><button class="primary" id="next">${won ? (last ? 'Play from start' : 'Next mission') : 'Try again'}${icon('next')}</button>
      ${won ? '<button class="option" id="retry">Replay</button>' : ''}</div>`,
    false,
  )
  on('next', () => start(won ? (game.index + 1) % missions.length : game.index))
  if (won) on('retry', () => start(game.index))
}

let tabbing = false
document.addEventListener('pointerdown', () => {
  tabbing = false
  sound.unlock()
})
document.addEventListener(
  'click',
  (e) => {
    if ((e.target as Element).closest('button')) sound.click()
  },
  true,
)
on('book', manual)
on('pause', pause)
on('sound', mute)
on('mission', brief)
on('intercept', comms)
on('comms', comms)
on('sonar', () => station(false))
on('chart', () => station(true))
on('ping', ping)
on('silent', silent)
on('plus', () => scale(-1))
on('minus', () => scale(1))
on('port', () => game.steer(game.course - 5))
on('starboard', () => game.steer(game.course + 5))
on('speedLess', () => adjust('speed', game.targetSpeed - 1))
on('speedMore', () => adjust('speed', game.targetSpeed + 1))
on('depthLess', () => adjust('depth', game.dive - 10))
on('depthMore', () => adjust('depth', game.dive + 10))
speed.oninput = () => adjust('speed', +speed.value)
depth.oninput = () => adjust('depth', +depth.value)
rates.forEach(
  (b) =>
    (b.onclick = () => {
      game.started = true
      updateRate(Number(b.dataset.rate))
    }),
)
const dial = el('dial')
function twist(e: PointerEvent) {
  const rect = dial.getBoundingClientRect()
  const p = { x: e.clientX - rect.x - rect.width / 2, y: e.clientY - rect.y - rect.height / 2 }
  if (Math.hypot(p.x, p.y) > 12) game.steer(bearing({ x: 0, y: 0 }, p))
}
dial.onpointerdown = (e) => {
  dial.setPointerCapture(e.pointerId)
  twist(e)
}
dial.onpointermove = (e) => {
  if (dial.hasPointerCapture(e.pointerId)) twist(e)
}
scope.canvas.onpointermove = (e) => {
  if (e.pointerType === 'touch') return
  scope.hover = scope.pointer(e)
  scope.canvas.style.cursor = scope.pick(scope.hover) ? 'pointer' : 'crosshair'
}
scope.canvas.onpointerleave = () => {
  scope.hover = undefined
}
scope.canvas.onclick = (e) => {
  const p = scope.pointer(e)
  const hit = scope.pick(p)
  if (hit === 'end') navigate()
  else if (hit) analyze(hit)
  else if (scope.chart) navigate({ x: p.x / scope.scale, y: p.y / scope.scale })
  else {
    game.steer(bearing({ x: 0, y: 0 }, p))
    toast('Heading set to ' + degrees(game.course))
  }
}
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  sound.unlock()
  const key = e.key.toLowerCase()
  if (key === 'tab') tabbing = true
  if (dialog.open) {
    if (key === 'p' && el('resume')) close()
    return
  }
  if (game.status !== 'live') return
  if (e.target instanceof HTMLInputElement && key.startsWith('arrow')) return
  if (tabbing && e.target instanceof HTMLButtonElement && key === ' ') return
  const keys: Record<string, () => void> = {
    '1': () => station(false),
    '2': () => station(true),
    '3': comms,
    ' ': ping,
    '?': manual,
    r: silent,
    m: mute,
    escape: pause,
    p: pause,
    a: () => game.steer(game.course - 5),
    d: () => game.steer(game.course + 5),
    arrowleft: () => game.steer(game.course - 5),
    arrowright: () => game.steer(game.course + 5),
    w: () => adjust('speed', game.targetSpeed + 1),
    s: () => adjust('speed', game.targetSpeed - 1),
    arrowup: () => adjust('depth', game.dive - 10),
    arrowdown: () => adjust('depth', game.dive + 10),
  }
  if (Object.hasOwn(keys, key)) {
    e.preventDefault()
    if (!e.repeat || ['a', 'd', 'w', 's'].includes(key) || key.startsWith('arrow')) keys[key]()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.started && game.status === 'live' && !dialog.open) pause()
  if (document.hidden) sound.hush()
})
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!dialog.open) {
    elapsed += dt
    const count = game.messages.length
    const alarm = game.warned
    for (let left = dt * rate; left > 0; left -= 1 / 60) game.update(Math.min(left, 1 / 60))
    if (game.messages.length > count) toast(game.messages[0].text)
    if (!alarm && game.warned) sound.warning()
    if (now - lastUpdate > 75) {
      lastUpdate = now
      refresh()
      if (!scope.reduced) drawWave(elapsed)
    }
    scope.draw(game, elapsed)
    if (game.status !== 'live') end()
  }
  requestAnimationFrame(frame)
}
renderMission()
refresh()
drawWave(0)
requestAnimationFrame(frame)
