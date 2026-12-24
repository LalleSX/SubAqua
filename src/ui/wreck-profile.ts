const rooms = [
  {id:'hold',x:92,shape:
    '<path d="M-26 111V93h22v18Zm0-18 22 18m0-18-22 18M0 111V93h22v18Zm0-18 22 18m0-18-22 18M-14 89V74H6v15Zm0-15L6 89m0-15-20 15"/>'},
  {id:'stairs',x:212,shape:
    '<path d="M-26 111h7v-4h7v-4h7v-4h7v-4h7v-4h7v-4h10M-22 109V97l40-23h8M-10 91v10M3 83v10m15-19v11"/>'+
    '<circle cx="-19" cy="79" r="8"/><path d="M-19 74v5l4 2"/>'},
  {id:'saloon',x:292,shape:
    '<path d="M-27 90v21m0-8h8v8M-20 95h15m-8 0v15m-5 0h10M27 90v21m0-8h-8v8M20 95H5m8 0v15m5 0H8M0 74v14m-7-8q7 12 14 0"/>'},
  {id:'boilers',x:370,shape:
    [-14,14].map(x=>`<g transform="translate(${x} 98)">
      <circle r="12"/><path d="M-5-4H5m-10 8h.1M0 4h.1M5 4h.1" stroke-width="3.5"/>
      <path d="M0-12v-3q0-3 3-3h4"/></g>`).join('')},
  {id:'engines',x:510,shape:
    '<path d="M-35 105h70M-24 73v-5h48v5"/>'+
    [-24,0,24].map(x=>`<g transform="translate(${x} 0)">
      <path d="M-8 74H8v10H-8Zm-1 35 5-25m13 25L4 84M0 84v12l4 6"/>
      <circle cy="105" r="5" fill="#061d2f"/></g>`).join('')}
]

export function wreckProfile(recorded:ReadonlySet<string>, selected:string):string {
  const stations=rooms.map(({id,x,shape},i)=>{
    const active=id===selected, known=recorded.has(id)
    const ink=active?'#ffd269':known?'#6dffe6':'#91b7c8'
    return `<g transform="translate(${x} 0)" stroke="${ink}">
      <path d="M0 40V55" stroke-width="1.5"/>
      <path d="M-4 54 0 59 4 54Z" fill="${ink}"/>
      ${active?'<circle cy="23" r="21" opacity=".22" stroke-width="3"/>':''}
      <circle cy="23" r="17" fill="${active||known?ink:'#0b293e'}"/>
      <text y="29" text-anchor="middle" font-family="Plex Mono,monospace" font-size="17" font-weight="500" fill="${active||known?'#061d2f':ink}" stroke="none">0${i+1}</text>
      <g stroke-width="2.4">${shape}</g>
    </g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" class="wreck-profile" width="100%" viewBox="0 0 640 144" aria-hidden="true"
    style="display:block;width:100%;height:auto;fill:none;stroke:none;stroke-linecap:round;stroke-linejoin:round">
    <rect width="640" height="144" rx="12" fill="#061d2f"/>
    <path d="M10 24H630M10 48H630M10 72H630M10 96H630M10 120H630" stroke="#26485b" opacity=".5"/>
    <g stroke="#618fa4" stroke-width="1.6">
      <path fill="#12394b" d="M14 54 70 58v7h44v-6h15v11h26V47h40v17h37V47h98v18h67l13 7-14 4 10 5-7 11 15 11-11 3 12 14H71Q35 120 25 95Z
        M454 120l16-15-10-2 12-15-7-18 14 4 6-14h54l12 10h26v-9h49q0 26-31 31l-26 4-10 24Z"/>
      <path d="M14 54v-9l55 4v9M24 46v8m13-7v9m15-8v9M123 57l57-25m-27 2 12 12M151 47h47m31 0h104M259 46l-6-9h-8m68 9 6-9h8M577 61v-8h49v8m-13-8v8m-18-8v8"/>
      <path d="M30 65h33m64 13h49M244 56h34m28 0h18m15 17h53M555 80h56" stroke-dasharray="1 7" stroke-width="3"/>
      <path fill="#082235" d="M55 71h73v42H68L55 103ZM178 67h68v46h-68ZM254 72h76v41h-76ZM338 77h60v36h-60ZM474 113V80l14-17h49l10 13v37Z"/>
      <path d="M135 82v31l16-31v31l17-31v31M135 82l33 31m-40 0h50m370-26h31l-25 25V88m-78 20-10 5M398 85l18-6m-15 17 21 5m46-11-18 12m19-20-20-13"/>
      <path d="M74 117H400m77 0h77" stroke-dasharray=".1 5" stroke-width="2.2"/>
      <circle cx="40" cy="74" r="3"/>
      <path d="M40 77v20m-6-16h12m-16 7q10 18 20 0M565 106h28" stroke-width="2.6"/>
      <path fill="#618fa4" transform="rotate(32 593 106)" d="M593 106q-9-13 0-13t0 13q13-9 13 0t-13 0q9 13 0 13t0-13q-13 9-13 0t13 0"/>
    </g>
    <path d="M10 124l37-2 35 4 91-2 55 2 84-3 33 2 59-2 22-4 14 5 19-3 89 4 42-3 40 4m-222-11 12-3 10 4 9-5 9 3m-17-10 12 2M42 133h48m8 0h10m255-1h69m82 2h53" stroke="#40677b" stroke-width="2"/>
    ${stations}
  </svg>`
}
