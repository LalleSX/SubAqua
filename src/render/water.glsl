uniform sampler2D tide;
uniform float time;
uniform vec3 sun;
uniform vec3 hull;
uniform vec3 forward;
uniform vec3 rightWing;
uniform float lamps;
uniform vec3 pulse;
uniform float radius;
uniform sampler2D shadow;
uniform mat4 sunlight;
uniform mat4 viewRay;
uniform float shadowTexel;
uniform float chorus;
uniform float night;
uniform vec4 pools[2];
uniform vec3 lights[2];
uniform vec4 waterTint;
uniform vec4 splashes[4];

vec3 rayAt(vec2 uv) { return normalize((viewRay * vec4(uv * 2. - 1., 1., 1.)).xyz); }
float noise(vec2 p) { return texture(tide,p).r; }
float luma(vec3 c) { return dot(c, vec3(.24,.63,.13)); }
float shallow(float y) { return smoothstep(-85., -9., y); }
vec2 seaUV(vec3 p) { return p.xz - p.y * (sun.xz/sun.y); }
float caustics(vec2 uv) {
  vec2 p = uv * .078;
  #ifdef SOFTWARE
    return texture(tide,p+time*.013).a;
  #elif defined(LOW)
    return .6*texture(tide,p+time*.013).a+.34*texture(tide,p.yx*1.28-time*.01).a;
  #else
  vec2 offset = texture(tide,p * .65 + time * .004).gb - .5;
  float c = texture(tide,p + offset * .058 + vec2(.021,-.013)*time).a;
  float d = texture(tide,p.yx * 1.28 - offset * .044 - vec2(.014,.019)*time).a;
  return (c * .66 + d * .45) * (.44 + .90 * noise(uv * .032 - time*.006));
  #endif
}
float inSun(vec3 pos) {
  vec3 proj = (sunlight * vec4(pos,1.)).xyz * .5 + .5;
  vec2 edge = abs(proj.xy-.5);
  if (max(edge.x,edge.y) > .495) return 1.;
  return step(proj.z-.0004, texture(shadow,proj.xy).x);
}
float softShadow(vec3 pos, vec3 n) {
  #ifdef LOW
    return inSun(pos+n*.16);
  #else
  vec3 proj = (sunlight * vec4(pos + n * .075,1.)).xyz * .5 + .5;
  vec2 edge = abs(proj.xy-.5);
  if (max(edge.x,edge.y) > .495) return 1.;
  float lit = 0.;
  float bias = .00018 + .00036 * (1.-max(0.,dot(n,sun)));
  vec2 s = proj.xy / shadowTexel - .5;
  vec2 f = fract(s);
  for(int x = -1; x <= 2; x++) for(int y = -1; y <= 2; y++) {
    vec2 k = vec2(float(x),float(y));
    vec2 w = min(vec2(1.), 2.-abs(f-k));
    lit += w.x*w.y * step(proj.z-bias,texture(shadow,(floor(s)+.5+k)*shadowTexel).x);
  }
  return lit/9.;
  #endif
}
// Broken rings of foam spread from each splash. Both sides of the surface use them.
float surfaceFoam(vec2 p) {
  float sum = 0.;
  for(int i=0; i<4; i++) {
    vec4 s = splashes[i];
    if(s.w<=0.) continue;
    float r = length(p-s.xy);
    if(r>9.) continue;
    float front = r-.3-1.9*sqrt(s.z);
    float ring = exp(-front*front*(5./(.4+s.z)));
    float churn = exp(-r*r*(1.6/(.25+s.z)));
    float lace = .35+1.3*noise(p*.41+s.xy*.13)*smoothstep(-.1,1.,.6+noise(p*1.7-s.z*.05));
    sum += s.w*(.85*ring+1.5*churn)*exp(-s.z*.85)*lace;
  }
  return min(1.3,sum);
}
// The same plankton tint carries from the distant water into nearby layers.
// Let it die away before the pools of light around the wreck.
vec3 planktonTint(float depth) {
  vec3 tint = mix(vec3(.045,.76,.92),vec3(.16,.47,1.),smoothstep(410.,1250.,depth));
  tint = mix(tint,vec3(.34,.24,.68),smoothstep(1820.,3160.,depth));
  return tint * smoothstep(150.,300.,depth) * (1.-smoothstep(3575.,3700.,depth));
}
vec3 waterColor(vec3 ray) {
  float depth = -cameraPosition.y;
  float up = smoothstep(-.72,.62,ray.y);
  float glare = pow(max(0.,dot(ray,sun)),4.);
  vec3 blue = mix(vec3(.012,.115,.230), vec3(.015,.665,.786), pow(up,1.35));
  blue += vec3(.045,.23,.21) * glare;
  vec3 deep = mix(vec3(.008,.025,.089),vec3(.043,.16,.34),up);
  vec3 abyss = mix(vec3(.014,.010,.052), vec3(.048,.076,.197),up);
  vec3 water = mix(mix(blue, deep, smoothstep(13.,63.,depth)), abyss, smoothstep(62.,104.,depth));
  vec3 midnight = mix(vec3(.006,.013,.028),vec3(.024,.068,.106),up);
  water = mix(water,midnight,smoothstep(135.,1000.,depth));
  water *= 1.-.52*smoothstep(1000.,3700.,depth);
  water += planktonTint(depth)*(.008+.11*up);
  vec3 moon = mix(vec3(.022,.021,.104), vec3(.034,.145,.38), pow(up,1.42));
  moon += vec3(.09,.26,.4)*glare*glare;
  water = mix(water,moon,night*(1.-smoothstep(41.,89.,depth)));
  return water * (1.-waterTint.a*.86) + waterTint.rgb*(.18+.86*up)*(1.-.49*night*shallow(-depth));
}
vec3 waterFog(vec3 color, vec3 pos) {
  vec3 path = pos - cameraPosition;
  float d = length(path);
  float depth = smoothstep(30.,95., -pos.y);
  float t = max(0.,d-4.) * (.017 + .0013 * min(d,28.)) * (1.-depth*.26);
  #if defined(EMITTER)
    t *= .51+.49*smoothstep(42.,86.,d);
  #elif defined(RUIN)
    t *= .69+.31*smoothstep(36.,82.,d);
  #endif
  vec3 trans = exp(-t * vec3(1.26,.96,.89));
  vec3 fog = waterColor(path/max(.01,d));
  return mix(fog, color, trans);
}
float lampCone(vec3 v, float dist, float axis) {
  vec3 side = v - forward * dist;
  vec3 s = rightWing * (.99 + dist*.055);
  vec3 offset = side + cross(rightWing, forward) * (.05 + dist*.145);
  float w = .24 + dist*.22;
  float a = length(offset - s) / w;
  float b = length(offset + s) / w;
  return (exp(-a*a*1.6)+exp(-b*b*1.6)) * smoothstep(1.2,2.,dist) * (1. - smoothstep(6.,axis,dist));
}
float lampLight(vec3 p) {
  vec3 v = p-hull;
  float d = dot(v, forward);
  if (d<1.2 || d>28. || lamps<.01) return 0.;
  return lamps * lampCone(v,d,28.);
}
