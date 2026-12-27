const sprat=`<path fill="#66cee5" d="M-9 2l-10-2 6 5-1 7 7-8Z"/>
  <path fill="#fcffed" d="M-11 2C-4-7 13-5 17 4Q10 10-10 4Z"/>
  <path fill="#7edfea" d="M-11 2Q-8-2-4-3L-6-7 2-4Q10-4 16 3 6-2-11 2"/>
  <path fill="#118aaa" d="M-5 7 3 3-3 4ZM6 0Q4 4 9 6 6 4 6 0"/>
  <circle cx="11" cy="2.5" r="1.5" fill="#072741"/>`

const wheel=`<circle cx="64" cy="64" r="54" fill="#06425b"/>
  <path fill="#0b6780" d="M10 64a54 54 0 0 1 108 0Q90 56 66 64T10 64"/>
  <path fill="#15abb4" d="M46 15 24 70 60 17ZM65 15 55 60 72 16Z M72 18 101 76 81 15Z" opacity=".58"/>
  <circle cx="64" cy="64" r="17" fill="#10829b"/>
  <circle cx="64" cy="64" r="12" fill="#fdaf52"/>
  <circle cx="64" cy="62" r="10" fill="#ffe698"/>
  <path fill="#fff5c3" d="M55 60a9.3 9.3 0 0 1 18 0Z"/>
  <path fill="#075272" d="M48 65Q55 62 64 66T81 64L77 80H50Z"/>
  <path fill="#6ef0ea" d="M46 66Q54 60 65 65T82 64Q74 73 64 68T46 66M54 72Q60 69 70 73Q62 75 54 72"/>
  ${Array.from({length:6},(_,i)=>`<g transform="rotate(${i*60+8} 64 64)">
    <path fill="#54b0c9" d="M44 21q7-7 16-5-4 3-14 7l-2 3v-4l-3-1ZM70 16q8-2 12 4l-12-2-4 1 2-2-1-3Z"/>
    <path fill="#96f4f3" d="M52 43q7-5 14-1-5 1-12 3l-3 3v-3l-3-1Z"/>
    <g transform="translate(64 29)">${sprat}</g>
  </g>`).join('')}`

const flippers=`<path fill="#85efb5" d="M48 46C34 39 15 46 16 74Q29 62 45 60L48 46M50 79Q37 84 39 98L56 91Z"/>
  <path fill="#2caa91" d="M16 74Q25 51 46 49L45 60Q32 61 27 68T16 74M39 98Q46 87 54 87L56 91Q45 101 39 98"/>
  <path stroke="#085b60" stroke-width="2.4" d="M26 54l2 2m4-6 2 2m-11 9 2 1m11-6 2 1M45 90l2 1"/>`

const passage=`<circle cx="64" cy="64" r="54" fill="#073b49"/>
  <path fill="#125960" d="M14 44a54 54 0 0 1 101 3Q90 36 70 57T14 44"/>
  <path fill="#14726a" d="M25 92Q16 66 21 51L25 72 31 62 29 88 34 85 34 99Z M103 95Q99 79 112 57L109 86Z"/>
  <path stroke="#77e9c2" stroke-width="1.7" stroke-dasharray="3 5" d="M27 86Q65 128 97 91C131 51 71 8 45 24"/>
  <path stroke="#fadb79" stroke-width="5" d="M27 86h0M45 24h0"/>
  <g transform="rotate(32 64 64)">
    ${flippers}<g transform="translate(128 0) scale(-1 1)">${flippers}</g>
    <path fill="#a2f6b8" d="M57 42Q58 39 55 33C49 12 79 12 73 33Q70 39 71 42ZM60 91l4 10 4-10Z"/>
    <path fill="#399e7d" d="M56 31Q64 36 72 31L70 41H58ZM60 23l4-3 4 3-4 4Z"/>
    <path stroke="#072e3e" stroke-width="4" d="M57 27v1m14-1v1"/>
    <path stroke="#efffcf" stroke-width="1.5" d="M57 26.5h0M71 26.5h0"/>
    <path fill="#1e866d" stroke="#092e36" stroke-width="3" d="M64 37C34 37 31 82 56 93L64 96 72 93C97 82 94 37 64 37Z"/>
    <path fill="#82e799" d="M64 39C35 39 37 82 57 91L64 94 71 91C91 82 93 39 64 39"/>
    <path fill="#258d6b" d="M65 41Q42 55 49 80L64 91 80 78Q92 49 65 41"/>
    <path fill="#52c68e" stroke="#075858" stroke-width="2.2" d="M64 41 74 47 73 56 64 62 55 56 54 47ZM64 62 73 56 77 69 64 77 51 69 55 56ZM64 77 76 70 73 82 64 89 55 82 52 70Z"/>
    <path stroke="#075858" stroke-width="2.3" d="M54 47l-6 2m7 7-11 6m7 7-6 4m10 9-3 5m22-40 6 2m-7 7 11 6m-7 7 6 4M73 82l3 5"/>
    <path fill="#caf8a0" d="M57 48l6-4-4 10ZM58 60l5 4-8 3ZM56 76l7 4-4 1Z"/>
    <rect x="89" y="46" width="10" height="13" rx="3" fill="#ffc14a" stroke="#483a29" stroke-width="1.7" transform="rotate(33 94 52)"/>
    <circle cx="95" cy="50" r="1.7" fill="#60472d"/>
  </g>`

const wing=`<path fill="#6f68dc" stroke="#9feeff" stroke-width="2.5" d="M64 78C36 77 45 59 18 46Q28 40 50 50L54 50Q47 42 53 33Q56 44 64 42"/>
  <path fill="#373a99" d="M64 74Q45 73 38 63L24 48Q45 52 64 61Z"/>
  <path fill="#43bddf" d="M21 45Q31 43 49 50T64 51Q36 49 21 45"/>
  <path stroke="#8d8df6" stroke-width="2" d="M39 58 47 68M45 58l7 11M52 59l5 8"/>
  <path stroke="#a5ffff" stroke-width="4" d="M49 51h0M41 54h0M33 51h0M55 61h0M51 67h0"/>
  <path stroke="#ffffff" stroke-width="2" d="M49 51h0M41 54h0M33 51h0M55 61h0M51 67h0"/>
  <circle cx="55" cy="48" r="3" fill="#041e4c"/>
  <circle cx="54" cy="47" r="1.5" fill="#ffffff"/>`

const veil=`<circle cx="64" cy="64" r="54" fill="#121d46"/>
  <circle cx="64" cy="64" r="42" fill="#202c66"/>
  <circle cx="64" cy="64" r="36" fill="#304585"/>
  <path fill="#b9c9ff" d="M70 16a9 9 0 1 0 12 12q-12 3-12-12"/>
  <path fill="#89f4ff" d="M35 26l2 6 5 2-5 2-2 6-2-6-5-2 5-2ZM94 77l2 6 5 2-5 2-2 6-2-6-5-2 5-2ZM39 87l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z"/>
  <path stroke="#aca2ff" stroke-width="2.8" d="M26 74h0M34 79h0M104 70h0M94 41h0M100 48h0M49 25h0M85 95h0M75 101h0"/>
  <g transform="translate(0 2) rotate(-14 64 64)">
    <path fill="#99fbff" d="M61 72C66 90 39 89 43 104 43 92 70 92 66 72Z"/>
    ${wing}<g transform="translate(128 0) scale(-1 1)">${wing}</g>
    <path fill="#94efff" d="M57 49Q64 54 71 49L64 60Z M53 67Q64 75 75 67L64 83Z"/>
    <path fill="#ffffff" d="M64 55l2 7 5 1-5 2-2 6-2-6-5-2 5-1Z"/>
  </g>`

const patches={wheel,passage,veil}
const award=`<circle cx="64" cy="64" r="61" stroke="#ffdb7c" stroke-width="3"/>
  <circle cx="64" cy="64" r="57" stroke="#ffbf52" stroke-width="2.5" stroke-dasharray="3.2 4.26"/>
  <path fill="#0e2e40" stroke="#ffd476" stroke-width="2" d="M47 109 64 101 81 109 77 119 64 127 51 119Z"/>
  <path fill="#ffdd7d" d="M64 104l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>`

export function emblem(id:keyof typeof patches,earned:boolean) {
  return `<svg class="emblem" viewBox="0 0 128 128" aria-hidden="true">
    <g stroke="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="64" cy="64" r="62" fill="#071e30" stroke="#447788" stroke-width="2"/>
      ${patches[id]}
      <circle cx="64" cy="64" r="54" stroke="${earned?'#f8bc54':'#57909d'}" stroke-width="1.6"/>
      ${earned?award:'<path stroke="#79b5bc" stroke-width="2.5" d="M13 35A59 59 0 0 1 50 7M115 93A59 59 0 0 1 78 121"/>'}
    </g>
  </svg>`
}
