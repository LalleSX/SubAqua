import {
  createElement,
  Radar,
  Map,
  Radio,
  Volume2,
  VolumeX,
  BookOpen,
  Pause,
  ShipWheel,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Gauge,
  Waves,
  Scan,
  Flag,
  Info,
  RadioTower,
  AudioLines,
  Timer,
  X,
  Check,
  Play,
  RotateCcw,
  Navigation,
  LocateFixed,
  ChevronDown,
  Expand,
  Shrink,
  Headphones,
  CircleAlert,
  ArrowRight,
  LockKeyhole,
  Activity,
  RadioReceiver,
  EyeOff,
} from 'lucide'
import type { IconNode } from 'lucide'
import { rad } from './simulation.ts'

export const icons = {
  radar: Radar,
  map: Map,
  radio: Radio,
  audio: Volume2,
  muted: VolumeX,
  manual: BookOpen,
  pause: Pause,
  helm: ShipWheel,
  left: ChevronLeft,
  right: ChevronRight,
  minus: Minus,
  plus: Plus,
  speed: Gauge,
  depth: Waves,
  target: Scan,
  flag: Flag,
  info: Info,
  tower: RadioTower,
  noise: AudioLines,
  time: Timer,
  close: X,
  check: Check,
  play: Play,
  restart: RotateCcw,
  heading: Navigation,
  center: LocateFixed,
  down: ChevronDown,
  expand: Expand,
  shrink: Shrink,
  phones: Headphones,
  warn: CircleAlert,
  next: ArrowRight,
  lock: LockKeyhole,
  pulse: Activity,
  receiver: RadioReceiver,
  stealth: EyeOff,
}
export type SymbolName = keyof typeof icons
export const icon = (name: SymbolName) =>
  createElement(icons[name] as IconNode, { 'aria-hidden': 'true' }).outerHTML
export const button = (id: string, name: SymbolName, label: string, extra = '') =>
  '<button class="key ' +
  extra +
  '" type="button" id="' +
  id +
  '" title="' +
  label +
  '" aria-label="' +
  label +
  '">' +
  icon(name) +
  '</button>'

function compass() {
  let marks = ''
  for (let a = 0; a < 360; a += 3) {
    const length = a % 30 === 0 ? 13 : a % 15 === 0 ? 9 : 5
    marks +=
      '<path transform="rotate(' +
      a +
      ')" d="M0 -105v' +
      length +
      '" stroke="' +
      (a % 15 ? '#60808a' : '#b0cacf') +
      '" stroke-width="' +
      (a % 15 ? 1.5 : 2) +
      '"/>'
    if (a % 90 === 0)
      marks +=
        '<text x="' +
        Math.sin(rad(a)) * 79 +
        '" y="' +
        (-Math.cos(rad(a)) * 79 + 5) +
        '" text-anchor="middle" fill="' +
        (a ? '#b8cacf' : '#73efd9') +
        '">' +
        'NESW'[a / 90] +
        '</text>'
  }
  return '<svg viewBox="-112 -112 224 224" class="compass">' + marks + '</svg>'
}

function lever(id: 'speed' | 'depth', unit: string, max: number, step: number) {
  return `<div class="lever">
    <div class="reading"><label for="${id}">${icon(id)}${id}</label><span id="${id}Order" class="order"></span><strong id="${id}Val"></strong><small>${unit}</small></div>
    <div class="adjust">
      ${button(id + 'Less', 'minus', 'Decrease ' + id)}
      <div class="track"><input type="range" min="0" max="${max}" step="${step}" id="${id}" aria-label="${id} in ${unit}"><div class="scale"><span>0</span><span>${max / 2}</span><span>${max}</span></div></div>
      ${button(id + 'More', 'plus', 'Increase ' + id)}
    </div>
  </div>`
}
function meter(id: string, label: string) {
  return `<div class="meter" id="${id}"><div>${label} <b></b></div><div class="segments"></div></div>`
}
export const chrome = `
<header>
  <div class="brand"><img src="/mark.svg" alt=""><span>SUBAQUA</span></div>
  <nav aria-label="Stations">
    <button id="sonar" aria-pressed="true">${icon('radar')}Sonar</button>
    <button id="chart" aria-pressed="false">${icon('map')}Map</button>
    <button id="comms">${icon('radio')}Comms<i id="unread"></i></button>
  </nav>
  <div class="utilities">
    <div id="state"><i class="led"></i><span>Undetected</span><span id="miniClock"></span></div>
    ${button('sound', 'audio', 'Mute sound (M)')}
    ${button('book', 'manual', 'Field manual (?)')}
    ${button('pause', 'pause', 'Pause (Esc)')}
  </div>
</header>
<main id="deck">
  <section class="panel helm">
    <div class="panelTitle">${icon('helm')}Helm control<i class="stripes"></i></div>
    <div class="helmBody">
      <div class="steering">
        ${button('port', 'left', 'Turn to port (A)')}
        <div class="dial" id="dial" role="slider" aria-label="Heading" aria-valuemin="0" aria-valuemax="359" tabindex="0">
          <div class="ring">${compass()}<div id="needle"></div><div class="hub">
          <strong id="heading">032°</strong><span>Heading</span></div></div>
        </div>
        ${button('starboard', 'right', 'Turn to starboard (D)')}
      </div>
      <div id="orderHeading"></div>
      ${lever('speed', 'kn', 20, 1)}
      ${lever('depth', 'm', 300, 10)}
      <button id="silent" aria-pressed="false"><span>${icon('stealth')}Silent running</span><span id="switchStatus">Off</span><i class="switch"></i></button>
    </div>
  </section>
  <section id="station" aria-label="Navigation display">
    <div class="scopeInfo mode"><span id="modeLabel">Sonar mode</span><b><i class="led"></i><span id="mode">Passive</span></b></div>
    <div class="scopeInfo range"><span>Range</span><b id="range">8 KM</b></div>
    <div id="screen">
      <div id="bezel">
        <canvas id="scope" width="1000" height="1000" aria-label="Sonar. Select contacts to analyze them, or select a bearing to steer."></canvas>
      </div>
    </div>
    <div class="stationBottom">
      <div class="vent" aria-hidden="true"></div>
      <button id="ping">${icon('radio')}<span>Active ping</span><kbd>Space</kbd></button>
      <div class="zoom">${button('minus', 'minus', 'Zoom out')}${button('plus', 'plus', 'Zoom in')}</div>
    </div>
    <div id="toast" role="status"></div>
  </section>
  <aside>
    <button class="panel mission" id="mission">
      <span class="kicker">${icon('flag')}<span id="missionNo"></span>${icon('info')}</span>
      <strong id="missionName"></strong>
      <span class="objectives"><span id="taskID"></span><span id="taskNav"></span><span id="taskRelay"></span></span>
    </button>
    <section class="panel contacts">
      <div class="panelTitle">${icon('target')}Contacts<span id="count"></span><i class="stripes"></i></div>
      <div class="table"><div class="columns"><span>ID</span><span>BRG</span><span>RNG</span></div>
        <div id="rows"></div>
      </div>
    </section>
    <button class="panel intercept" id="intercept">
      <span class="panelTitle">${icon('tower')}<span id="sender">Intercept</span><span id="stamp"></span></span>
      <canvas id="wave" width="640" height="100"></canvas>
      <span id="message"></span>
    </button>
  </aside>
</main>
<footer>
  <div id="boat"><img src="/nautilus.svg" alt=""><div><strong>Nautilus</strong><span>SSN - 07</span></div></div>
  ${meter('noise', 'Noise level')}${meter('exposure', 'Exposure')}
  <div class="timer">${icon('time')}<span id="clock">00:00:00</span></div>
  <div class="rates" aria-label="Time compression">
    <button data-rate="1" aria-pressed="true">1×</button><button data-rate="2" aria-pressed="false">2×</button><button data-rate="4" aria-pressed="false">4×</button>
  </div>
</footer>
<dialog id="dialog" aria-labelledby="modalTitle"></dialog>
`
