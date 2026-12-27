varying vec2 vUv;
uniform sampler2D depthTex;
uniform vec2 clipping;
uniform vec3 cameraAxis;

float zDistance(vec2 uv) {
  float z = texture(depthTex,uv).r;
  return clipping.x * clipping.y / mix(clipping.y,clipping.x,z);
}
void main() {
  vec3 ray = rayAt(vUv);
  float nearSun = max(dot(ray,sun),0.);
  float day = shallow(cameraPosition.y);
  float dist = min(75., zDistance(vUv) / max(.1,dot(ray,cameraAxis)));
  if(ray.y>.001) dist = min(dist, max(0.,-cameraPosition.y)/ray.y);
  float start = cameraPosition.y>0. ? min(dist,cameraPosition.y/max(.001,-ray.y)) : 0.;
  float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
  float delta = (dist-start)/float(STEPS);
  // Give the narrow headlight cones their own interval. On a long sightline
  // the first few metres would otherwise be lit by just one jittered sample.
  float facing = dot(ray,forward);
  float along = dot(cameraPosition-hull,forward);
  float lampStart=start, lampEnd=dist;
  if(abs(facing)>.001) {
    vec2 ends=(vec2(1.2,28.)-along)/facing;
    lampStart=max(start,min(ends.x,ends.y));
    lampEnd=min(dist,max(ends.x,ends.y));
  }
  float lampStep=max(0.,lampEnd-lampStart)/float(STEPS);
  vec3 tint = planktonTint(-cameraPosition.y);
  float beam = 0., lamp = 0., veil = 0., echo = 0.;
  // Sample the water column up to the nearest opaque surface. The shafts are
  // anchored to the sea surface and blocked by the same rocks as the caustics.
  for(int i=0; i<STEPS; i++) {
    float t = start+(float(i)+jitter) * delta;
    vec3 p = cameraPosition + ray*t;
    vec2 uv = seaUV(p);
    if(day > .015) {
      float broken = textureLod(tide, uv*.035 + time*vec2(.002,-.004), 1.).r;
      float narrow = textureLod(tide, uv*.079 - time*.004, 1.).r;
      float density = smoothstep(.44,.77,broken*.59+narrow*.41);
      density *= density;
      float sunLane = smoothstep(.47,.68,textureLod(tide,uv*vec2(.064,.014)+.001*time,1.).r);
      density = (density*.8+sunLane*.27)*(.36+.83*smoothstep(-.2,.51,ray.y));
      float scatter = (density+.023) * inSun(p) * exp(.038*p.y-.025*t);
      beam += scatter;
    }
    float transmission = exp(-t*.047);
    if(tint.b>0.) {
      // Narrow layers slide past the lamps. Shear the noise in both axes
      // so following the line straight down never repeats the same patch.
      vec2 flow = vec2(p.x-.46*p.z+.21*p.y-.19*time,p.y+.069*p.x+.043*p.z);
      float dust = textureLod(tide,flow*vec2(.007,.028),2.).r;
      float layer = smoothstep(.46,.79,dust)*transmission;
      veil += layer*smoothstep(8.,29.,t);
      if(radius>0.) {
        float age = radius-length(p-pulse);
        echo += layer*smoothstep(-1.,3.,age)*(1.-smoothstep(3.,18.,age));
      }
    }
    if(lamps>0. && lampStep>0.) {
      float s=lampStart+(float(i)+.5)*lampStep;
      lamp+=lampLight(cameraPosition+ray*s)*exp(-s*.047);
    }
  }
  vec3 col = day * beam * delta * vec3(.071,.113,.108) * (.33+2.35*pow(nearSun,3.));
  col *= mix(vec3(1.),vec3(.27,.32,.61),night);
  col += (tint*veil*.017 + vec3(.07,.84,1.)*tint.b*echo*.026)*delta;
  col += vec3(.81,1.,1.) * lamp * lampStep * mix(.076,.043,day*(1.-night)) * mix(.43,1.,smoothstep(1.,9.,length(cameraPosition-hull)));
  gl_FragColor = vec4(col,min(1.,zDistance(vUv)/75.));
}
