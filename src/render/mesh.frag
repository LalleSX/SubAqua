uniform vec3 base;
uniform float emission;
uniform float gloss;
uniform sampler2D decal;
uniform vec4 lensTarget;
varying vec3 worldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 localPos;
varying vec2 vUv;

float rockField(vec3 p) {
  vec2 a = p.xz + p.y * vec2(.19,.62);
  vec2 b = vec2(p.z - p.x*.96, p.y + .094*p.x);
  #ifdef SOFTWARE
    return noise(b*vec2(.35,.68)+a*.083);
  #elif defined(LOW)
    return noise(b*vec2(.31,.62)+.19*noise(a*.22));
  #else
  float strata = noise(b * vec2(.23,.66) + noise(a*.25)*.21);
  float crag = noise(a*.32 + vec2(strata*.28,0.));
  float fracture = noise(p.xy*.41 + vec2(strata*.23,.22*p.z));
  return .32 * strata + .25 * crag + .43 * fracture;
  #endif
}

vec3 perturb(vec3 p, vec3 n, float h, float strength) {
  vec3 x = dFdx(p), y = dFdy(p);
  vec3 r1 = cross(y,n), r2 = cross(n,x);
  float det = dot(x,r1);
  vec3 gradient = sign(det) * (dFdx(h)*r1 + dFdy(h)*r2);
  return normalize(max(abs(det),1.e-9) * n - strength * gradient);
}

void main(){
  vec3 p = worldPos;
  vec3 n = normalize(vNormal);
  if(!gl_FrontFacing) n = -n;
  vec3 eye = normalize(cameraPosition - p);
  float d = length(cameraPosition - p);
  #ifdef KELP
    // Fade fronds in the narrow corridor between the chase camera and the
    // pressure hull. A fish or a distant stand is still visible through it.
    vec3 arm=hull-cameraPosition;
    float t=clamp(dot(p-cameraPosition,arm)/max(.001,dot(arm,arm)),0.,1.);
    float gap=length(p-cameraPosition-arm*t);
    float thickness=mix(.92,2.13,t);
    float coverage=smoothstep(thickness*.74,thickness*1.36,gap)*smoothstep(.85,2.05,d);
    // In the viewfinder or a slipstream, part the fronds up to the subject
    // or the next ring.
    // Keep the foliage behind it and around the edge of the frame.
    if(lensTarget.w>0.) {
      vec3 line=lensTarget.xyz-cameraPosition;
      float along=clamp(dot(p-cameraPosition,line)/max(.01,dot(line,line)),0.,1.);
      float offset=length(p-cameraPosition-line*along);
      float span=mix(.85,lensTarget.w,along);
      coverage*=smoothstep(.83*span,1.35*span,offset);
    }
    if(coverage<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
  #endif
  #ifdef ANIMAL
    // Seen from below, the waves hide whatever has left the water.
    if(cameraPosition.y<0. && p.y>.05*sin(p.x*2.7+time*2.1)+.04*sin(p.z*3.9-time*1.6)) discard;
  #endif
  float high = shallow(p.y);
  vec3 paint = base * vColor;
  float sheen = gloss;
  float glow = emission;
  float ao = 1.;
  float alpha = 1.;
  #ifdef SAND
    vec2 g = p.xz;
    // Sample the rock face in elevation on steep trench walls.
    bool cliff = abs(n.y)<.2;
    if(cliff) g = vec2(p.z-.96*p.x,p.y+.094*p.x);
    float patchiness = noise(g*.046 + noise(g*.38)*.033);
    float coarse = cliff ? rockField(p) : noise(.84*g);
    float grain = noise(6.7*g);
    float grit = noise(17.*g + .21);
    float ripples = sin(15.*g.y + g.x*2.7 + 7.8*noise(g*.18) + noise(g*.78)*1.6);
    float crests = pow(.5+.5*ripples, 2.) * (.38 + patchiness);
    float shoal = smoothstep(.47,.67,patchiness + .08*coarse - .1*(1.-n.y));
    paint *= mix(vec3(1.,.945,.84),vec3(.39,.58,.54),shoal);
    paint *= (.69 + .29*coarse + .22*grain + .13*grit + .065 * ripples);
    n = perturb(p,n,cliff ? .54*coarse+.036*grain : .014*crests + .021*coarse + .004*grain,1.);
    sheen = .06;
  #endif
  #if defined(STONE) || defined(RUIN)
    float shape = rockField(p);
    #ifdef SOFTWARE
      float veins=.47+.1*shape;
      float grains=noise(p.xy*.41+p.zy*.79);
    #else
      float veins = rockField(p * 4.65);
      #ifdef LOW
        float grains = noise(p.xy*1.54+p.z*2.);
      #else
        float grains = rockField(p * 17.);
      #endif
    #endif
    float ledge = .5+.5*sin(p.y*8. + shape*15. + veins*1.8);
    #ifdef STONE
      float moss = smoothstep(.37,.73,n.y*.64 + shape * .62 + veins*.36 - .24);
      paint = mix(paint, vec3(.146,.338,.252)*(.84+.42*grains),moss * high);
      float grainBand = smoothstep(.08,.31,abs(veins+grains*.21-.56));
      paint *= (.28 + shape*.46 + veins*.29 + grains*.44 + .076 * ledge + .136*grainBand);
      float sponge = smoothstep(.51,.68,grains*.46 + veins*.34 + shape*.36 - n.y*.22);
      paint = mix(paint,vec3(.39,.207,.29),sponge*.5*high);
      paint *= mix(vec3(.59,.67,.84),vec3(1.,1.,1.),smoothstep(-.85,.56,localPos.y));
      ao = .76+.24*smoothstep(-1.,.27,localPos.y);
      #ifdef SOFTWARE
        n = normalize(n+.21*(grains-.5));
      #else
        n = perturb(p,n, shape*.37 + veins*.104 + grains*.026 + ledge*.011,.93);
      #endif
    #else
      float corrosion = smoothstep(.46,.79,shape+veins*.18+grains*.09);
      paint = mix(paint, vec3(.162,.284,.221),corrosion*.6);
      paint *= .7+grains*.37+veins*.19;
      n = perturb(p,n, shape*.14+veins*.08+grains*.014,.74);
    #endif
  #endif
  #ifdef REEF
    float polyps = noise((p.xy+p.zy*.45)*9.);
    float flesh = noise((p.zy + p.xy*.69)*2.1);
    paint *= .65+polyps*.47+flesh*.26;
    glow += .06+vUv.x*(.10+.32*(1.-high));
  #endif
  #ifdef PLANT
    paint *= .89+.18*noise(p.zy*.92);
    glow += .12;
  #endif
  #ifdef LABEL
    vec4 mark = texture(decal,vUv);
    if(mark.a<.45) discard;
    paint *= mark.rgb;
  #endif
  #ifdef MACHINE
    float grain = noise((p.xy+p.zy)*16.);
    paint *= .98+grain*.04;
  #endif
  float exposure = clamp(n.y*.52+.48,0.,1.);
  float sunSide = max(0.,dot(n,sun));
  float fresnel = pow(1.-clamp(dot(n,eye),0.,1.),3.);
  {
    /* PATTERN */
  }
  vec3 halfVec = normalize(eye+sun);
  #if defined(SOFTWARE) && (defined(PLANT) || defined(REEF) || defined(STONE) || defined(SAND))
    float glint=0.;
  #else
    float glint = pow(max(dot(n,halfVec),0.), mix(20.,110.,sheen));
  #endif
  float light = 1.;
  if (high>.01) light = softShadow(p,normalize(vNormal));
  float c = caustics(seaUV(p));
  #ifdef LOW
    float scatter = 1.;
  #else
    float scatter = .78 + .47 * noise(seaUV(p) * .046 + time*.004);
  #endif
  vec3 ambient = mix(vec3(.097,.154,.236),vec3(.39,.58,.65),exposure);
  vec3 diffuse = vec3(.77,.74,.565) * (sunSide*.86+.14)*light*scatter;
  vec3 lighting = (ambient + diffuse) * mix(vec3(.16,.18,.38),vec3(1.),high);
  lighting += vec3(.42,.64,.59)*light*c*(.14+sunSide)*high;
  float moon = high*night;
  lighting *= mix(vec3(1.),vec3(.113,.237,.51),moon);
  vec3 lampTint = mix(vec3(1.45,1.53,1.48),vec3(.55,.53,.39),high-moon);
  float spot = lampLight(p);
  lighting += lampTint * spot * (.32+.68*max(0.,dot(n,-forward)));
  vec3 localLight=vec3(0.);
  vec3 reflection=vec3(0.);
  for(int i=0; i<2; ++i) {
    vec3 delta = pools[i].xyz-p;
    float dist=length(delta);
    vec3 dir=delta/max(.01,dist);
    float falloff=max(0.,1.-dist*pools[i].w);
    vec3 energy=lights[i]*falloff*falloff;
    localLight+=energy*(.31+.93*max(0.,dot(dir,n)));
    #ifndef LOW
    reflection+=energy*(.72*pow(max(0.,dot(normalize(dir+eye),n)),27.)+.32*fresnel);
    #endif
  }
  lighting+=localLight;
  #ifdef SAND
    float under = max(0.,hull.y-p.y);
    vec2 h = p.xz - hull.xz + sun.xz * under/sun.y;
    float shape = exp(-dot(h,h)*.15);
    lighting *= 1.-.49*shape*exp(-under*.086);
  #endif
  vec3 metal = vec3(.47,.83,.92)*fresnel*(.09+.45*sheen)*high + reflection*sheen;
  metal += vec3(1.,1.,.88)*glint*sheen*light*1.24*high;
  #if defined(MACHINE) || defined(GLASS) || defined(LABEL)
    // Enamel, rim bounce and a reflected strip of the surface.
    float softbox = smoothstep(.50,.83,reflect(-eye,n).y);
    float kick = max(0.,dot(n,normalize(vec3(-.44,1.,.8))));
    lighting = (vec3(.46,.371,.305) + exposure*.305 + kick*.29 + sunSide*.17*light) *
      (.61+.39*high) + vec3(.109,.18,.21)*c*high + localLight*.37;
    metal += (softbox * vec3(.29,.42,.49)*sheen + .31*pow(kick,24.)*sheen) * (.36+.64*high);
    metal += vec3(.10,.27,.39)*fresnel*sheen;
    #ifdef GLASS
      vec3 r = reflect(-eye,n);
      vec2 sky = r.xz/max(.18,r.y+.42);
      float refraction = texture(tide,sky*.18 + time*.007).g;
      paint = mix(vec3(.009,.032,.066),vec3(.02,.49,.59),smoothstep(.15,.95,r.y)*(.63+.5*refraction));
      paint += vec3(.014,.195,.25) * max(0.,-r.y);
      metal += vec3(.35,.76,.88) * (pow(max(0.,dot(r,sun)),24.) + .3*softbox*refraction);
      metal += .26 * fresnel;
    #endif
  #endif
  #if defined(PLANT) || defined(REEF) || defined(ANIMAL)
    lighting += vec3(.34,.22,.154)*(high-moon);
  #endif
  #ifdef RUIN
    lighting+=vec3(.39,.29,.21)*(.51+.49*exposure);
  #endif
  vec3 col = paint * (lighting * ao + glow) + metal;
  if(moon>0.) {
    #if defined(REEF)
      // The coral's own pigments decide which colonies fluoresce turquoise
      // or violet. A wave of light passes through the exposed polyps.
      float crest=sin(p.x*.69+p.z*.55+time*1.17);
      float fleck=smoothstep(.59,.78,noise((p.xy+p.zy*.45)*1.58)+.067*crest);
      float fluorescent=smoothstep(-.04,.34,paint.r-paint.b);
      vec3 luminous=mix(vec3(.056,.84,1.),vec3(.89,.18,.76),fluorescent);
      luminous=mix(luminous,vec3(1.,.69,.13),smoothstep(.087,.31,paint.g-paint.b));
      float fringe=smoothstep(.09,.66,fresnel);
      float tips=smoothstep(.22,.74,vUv.x)*(.71+.23*crest);
      col+=moon*(luminous*(.042+.31*fringe+.84*fleck+tips)+paint*.22);
    #elif defined(PLANT)
      float reach=smoothstep(.06,1.35,vUv.y);
      float edge=smoothstep(.36,.86,paint.g);
      col+=moon*vec3(.004,.61,.55)*(.04+.29*fresnel+.35*edge)*reach;
    #elif defined(ANIMAL)
      col+=moon*(paint*.33+vec3(.077,.38,.63)*fresnel);
    #elif defined(MACHINE) || defined(GLASS)
      col=mix(col,col*vec3(.71,.81,1.)+vec3(.019,.065,.16)*fresnel,moon);
    #elif defined(SAND)
      float dust=smoothstep(.69,.85,grit+.08*grain);
      col+=moon*vec3(.01,.56,.9)*dust*(.21+crests);
    #endif
  }
  #ifdef EMITTER
    col = paint * glow;
  #endif
  if (radius>0.) {
    float dist = length(p-pulse);
    float band = abs(dist-radius);
    float wave = exp(-band*band*1.8) + .17*exp(-abs(band)*.23);
    col += vec3(.16,1.14,1.34)*wave*(1.-smoothstep(27.,98.,radius))*(.36+.7*fresnel);
  }
  #if !defined(MACHINE) && !defined(GLASS) && !defined(LABEL)
    #ifdef ANIMAL
    if(p.y<0.)
    #endif
    col = waterFog(col,p);
  #endif
  gl_FragColor = vec4(col,alpha);
}
