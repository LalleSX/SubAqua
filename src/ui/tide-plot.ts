const waterline='M0 84Q45 93 90 93C160 93 200 81 270 62S380 31 450 31S560 43 630 62Q675 74 720 84'
const water=waterline+'V122H0Z'
const shoal=[[365,74,1],[384,66,.77],[389,85,.83],[409,75,.62],[343,90,.63],[352,62,.54],[370,103,.5]]
  .map(([x,y,size])=>`<path transform="translate(${x} ${y}) scale(${size})" d="M-9 0Q-3-7 7-1L13-5 12 0 13 5 7 1Q-3 7-9 0"/>`).join('')

export function tidePlot(position:number, preview:number):string {
  const x=Math.max(12,Math.min(position*180,708))
  const y=62+31*Math.cos((x-90)*Math.PI/360)
  const label=Math.max(27,Math.min(x,693))
  const phases=[93,62,31,62].map((level,i)=>{
    const active=i===preview, center=90+i*180
    if(Math.abs(x-center)<18)return ''
    return `<g transform="translate(${center} ${level})">
      <path d="M0 0V${120-level}" stroke="#68f7e4" stroke-width="2" opacity="${active?.85:.22}" stroke-dasharray="2 6"/>
      <circle r="${active?6:4}" fill="${active?'#73ffe9':'#073249'}" stroke="#88ffef" stroke-width="2"/>
    </g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" class="tide-plot" viewBox="0 0 720 120" aria-hidden="true">
    <path d="${water}" fill="#11848c"/>
    <path d="${water}" transform="translate(0 8)" fill="#0b6378"/>
    <path d="${water}" transform="translate(0 25)" fill="#0b4b65"/>
    <path d="${water}" transform="translate(0 51)" fill="#0a3652"/>
    <path fill="#92fdf6" opacity=".09" d="M391 39 424 33 354 120H289ZM433 34H444L383 120H365ZM526 42 566 48 496 120H459Z"/>
    <g fill="#061f34" opacity=".8">
      ${shoal}
      <path d="M468 78Q481 60 513 68Q522 69 526 64L525 71Q541 76 555 75Q563 61 581 66L563 79Q572 83 573 96Q559 91 554 83L514 87Q504 102 481 102L495 87Q467 86 468 78"/>
    </g>
    <path d="M0 31H720M0 62H720M0 93H720M180 0V120M360 0V120M540 0V120" stroke="#97cee4" opacity=".14" stroke-width="1.5"/>
    <g transform="translate(${preview*180} 0)" fill="#6dffe6">
      <rect width="180" height="120" opacity=".11"/>
      <path d="M4 118H176" stroke="#6dffe6" stroke-width="4"/>
    </g>
    <path d="${waterline}" stroke="#71ffe8" stroke-width="10" opacity=".14"/>
    <path d="${waterline}" stroke="#89fff0" stroke-width="3"/>
    ${phases}
    <g fill="#ffd269">
      <path d="M${label} 21L${x} ${21+Math.abs(x-label)}V120" fill="none" stroke="#ffd269" stroke-width="2"/>
      <text x="${label}" y="17" text-anchor="middle" font-family="Plex Mono,monospace" font-size="17" font-weight="500" letter-spacing="2">NOW</text>
      <circle cx="${x}" cy="${y}" r="16" opacity=".19"/>
      <circle cx="${x}" cy="${y}" r="9" stroke="#052336" stroke-width="3"/>
    </g>
  </svg>`
}
