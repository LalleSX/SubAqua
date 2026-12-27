varying vec2 vUv;
float refineWave(vec2 p){return texture(tide,p*.174 + time*.013).a;}
void main(){
  vec3 ray = rayAt(vUv);
  vec3 color = waterColor(ray);
  if(ray.y > .001 && cameraPosition.y < 0.) {
    float dist = -cameraPosition.y / ray.y;
    float surfacing=1.-smoothstep(.7,5.5,-cameraPosition.y);
    vec2 p = cameraPosition.xz + ray.xz * dist;
    vec2 chop = p * vec2(.37,.49);
    vec2 a = p * vec2(.037,.053);
    vec2 b = texture(tide, a*.54 + time*.008).gb - .5;
    vec2 slope = texture(tide, a + b*.09 + vec2(.008,-.021)*time).gb - .5;
    slope += .47 * (texture(tide,a*2.7 + slope*.036 - vec2(.027,.018)*time).bg-.5);
    slope += .19 * (texture(tide,a*6.9 + slope*.16 + vec2(-.024,.033)*time).gb-.5);
    slope += surfacing*.49*(texture(tide,chop+slope*.19+vec2(.039,.032)*time).gb-.5);
    slope += surfacing*.23*(texture(tide,chop*3.1-slope*.22-time*.037).gb-.5);
    vec3 n = normalize(vec3(slope.x,.9,slope.y));
    float window = dot(ray,n);
    float open = smoothstep(.50,.78,window);
    float glare = max(0.,dot(normalize(ray + vec3(slope.x,.05,slope.y)*.86),sun));
    float spec = pow(glare,24.) + 2.4 * pow(glare,96.);
    vec3 foam = vec3(.59,1.1,1.18) * (open + spec);
    vec3 surf = vec3(.0,.27,.39) + vec3(.045,.31,.32) * window + foam*.81;
    surf += vec3(.42,.85,.77) * pow(max(0.,dot(ray,sun)),16.) * (1.3+refineWave(p));
    surf += (noise(p*.026+b*.14) - .47) * vec3(.20,.39,.45);
    if(night>0.) {
      // Moonlight fractures on the waves. The distant sky only shows
      // through the cone of refraction above the observer.
      vec3 refracted = normalize(ray + vec3(slope.x,.035,slope.y)*.24);
      float lunar = max(0.,dot(refracted,sun));
      float disc = smoothstep(.994,.9975,lunar);
      vec2 sky = refracted.xz/(refracted.y+.83);
      vec2 cell = sky*93.;
      vec2 seed = textureLod(tide,(floor(cell)+.5)/256.,0.).gb;
      vec2 xy = fract(cell)-.5-(seed-.5)*.51;
      float star = exp(-dot(xy,xy)*65.)*smoothstep(.66,.83,seed.x);
      vec3 dark = vec3(.014,.034,.115)+vec3(.024,.121,.22)*window;
      dark += (vec3(.059,.084,.26)+vec3(.61,.88,1.)*star)*open;
      dark += vec3(.22,.42,.66)*pow(lunar,36.) + vec3(.7,1.,1.)*(disc+.12*spec);
      dark += vec3(.042,.091,.168)*refineWave(p);
      surf = mix(surf,dark,night);
    }
    surf += mix(vec3(.37,.58,.56),vec3(.1,.24,.4),night) * surfaceFoam(p);
    float f = exp(-max(0.,dist-6.)*.017) * smoothstep(.064,.345,ray.y);
    color = mix(color, surf, f * shallow(cameraPosition.y));
  }
  gl_FragColor = vec4(color,1.);
}
