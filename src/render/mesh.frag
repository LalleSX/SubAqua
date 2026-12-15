uniform vec3 base;
uniform float emission;
uniform float gloss;
uniform sampler2D decal;
varying vec3 worldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 localPos;
varying vec2 vUv;

float rockField(vec3 p) {
  vec2 a = p.xz + p.y * vec2(.19,.62);
  vec2 b = vec2(p.z - p.x*.38, p.y);
  float strata = noise(b * vec2(.23,.66) + noise(a*.25)*.21);
  float crag = noise(a*.32 + vec2(strata*.28,0.));
  return .54 * strata + .46 * crag;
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
  float high = shallow(p.y);
  vec3 paint = base * vColor;
  float sheen = gloss;
  float glow = emission;
  float ao = 1.;
  float alpha = 1.;
  #ifdef SAND
    vec2 g = p.xz;
    float patchiness = noise(g*.046 + noise(g*.38)*.033);
    float coarse = noise(.84*g);
    float grain = noise(6.7*g);
    float grit = noise(17.*g + .21);
    float ripples = sin(15.*g.y + g.x*2.7 + 7.8*noise(g*.18) + noise(g*.78)*1.6);
    float crests = pow(.5+.5*ripples, 2.) * (.38 + patchiness);
    float shoal = smoothstep(.47,.67,patchiness + .08*coarse - .1*(1.-n.y));
    paint *= mix(vec3(1.,.945,.84),vec3(.39,.58,.54),shoal);
    paint *= (.69 + .29*coarse + .22*grain + .13*grit + .065 * ripples);
    n = perturb(p,n,.014*crests + .021*coarse + .004*grain,1.);
    sheen = .06;
  #endif
  #if defined(STONE) || defined(RUIN)
    float shape = rockField(p);
    float veins = rockField(p * 4.65);
    float grains = rockField(p * 17.);
    float ledge = .5+.5*sin(p.y*8. + shape*15. + veins*1.8);
    #ifdef STONE
      float moss = smoothstep(.37,.73,n.y*.64 + shape * .62 + veins*.36 - .24);
      paint = mix(paint, vec3(.146,.338,.252)*(.84+.42*grains),moss * high);
      paint *= (.37 + shape*.5 + veins*.37 + grains*.27 + .076 * ledge);
      paint *= mix(vec3(.59,.67,.84),vec3(1.,1.,1.),smoothstep(-.85,.56,localPos.y));
      ao = .76+.24*smoothstep(-1.,.27,localPos.y);
      n = perturb(p,n, shape*.37 + veins*.104 + grains*.026 + ledge*.011,.93);
    #else
      float corrosion = smoothstep(.46,.79,shape+veins*.18+grains*.09);
      paint = mix(paint, vec3(.162,.284,.221),corrosion*.6);
      paint *= .7+grains*.37+veins*.19;
      n = perturb(p,n, shape*.14+veins*.08+grains*.014,.74);
    #endif
  #endif
  #ifdef REEF
    float polyps = noise((p.xy+p.zy*.45)*9.);
    paint *= .86+polyps*.28;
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
  /* PATTERN */
  float exposure = clamp(n.y*.52+.48,0.,1.);
  float sunSide = max(0.,dot(n,sun));
  float fresnel = pow(1.-clamp(dot(n,eye),0.,1.),3.);
  vec3 halfVec = normalize(eye+sun);
  float glint = pow(max(dot(n,halfVec),0.), mix(20.,110.,sheen));
  float light = 1.;
  if (high>.01) light = softShadow(p,normalize(vNormal));
  float c = caustics(seaUV(p));
  float scatter = .78 + .47 * noise(seaUV(p) * .046 + time*.004);
  vec3 ambient = mix(vec3(.097,.154,.236),vec3(.39,.58,.65),exposure);
  vec3 diffuse = vec3(.77,.74,.565) * (sunSide*.86+.14)*light*scatter;
  vec3 lighting = (ambient + diffuse) * mix(vec3(.16,.18,.38),vec3(1.),high);
  lighting += vec3(.42,.64,.59)*light*c*(.14+sunSide)*high;
  vec3 lampTint = mix(vec3(1.45,1.53,1.48),vec3(.55,.53,.39),high);
  float spot = lampLight(p);
  lighting += lampTint * spot * (.32+.68*max(0.,dot(n,-forward)));
  float warmth = max(0.,1.-length(p-beacon)/20.);
  lighting += vec3(1.7,.32,.11)*warmth*warmth;
  #ifdef SAND
    float under = max(0.,hull.y-p.y);
    vec2 h = p.xz - hull.xz + sun.xz * under/sun.y;
    float shape = exp(-dot(h,h)*.15);
    lighting *= 1.-.49*shape*exp(-under*.086);
  #endif
  vec3 metal = vec3(.47,.83,.92)*fresnel*(.09+.45*sheen)*high;
  metal += vec3(1.,1.,.88)*glint*sheen*light*1.24*high;
  #if defined(MACHINE) || defined(GLASS) || defined(LABEL)
    // Enamel, rim bounce and a reflected strip of the surface.
    float softbox = smoothstep(.50,.83,reflect(-eye,n).y);
    float kick = max(0.,dot(n,normalize(vec3(-.44,1.,.8))));
    lighting = (vec3(.46,.371,.305) + exposure*.305 + kick*.29 + sunSide*.17*light) *
      (.61+.39*high) + vec3(.109,.18,.21)*c*high;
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
    lighting += vec3(.34,.22,.154)*high;
  #endif
  vec3 col = paint * (lighting * ao + glow) + metal;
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
    col = waterFog(col,p);
  #endif
  gl_FragColor = vec4(col,alpha);
}
