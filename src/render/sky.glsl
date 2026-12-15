varying vec2 vUv;
float refineWave(vec2 p){return texture(tide,p*.174 + time*.013).a;}
void main(){
  vec3 ray = rayAt(vUv);
  vec3 color = waterColor(ray);
  if(ray.y > .001) {
    float dist = -cameraPosition.y / ray.y;
    vec2 p = cameraPosition.xz + ray.xz * dist;
    vec2 a = p * vec2(.037,.053);
    vec2 b = texture(tide, a*.54 + time*.008).gb - .5;
    vec2 slope = texture(tide, a + b*.09 + vec2(.008,-.021)*time).gb - .5;
    slope += .47 * (texture(tide,a*2.7 + slope*.036 - vec2(.027,.018)*time).bg-.5);
    slope += .19 * (texture(tide,a*6.9 + slope*.16 + vec2(-.024,.033)*time).gb-.5);
    vec3 n = normalize(vec3(slope.x,.9,slope.y));
    float window = dot(ray,n);
    float open = smoothstep(.50,.78,window);
    float glare = max(0.,dot(normalize(ray + vec3(slope.x,.05,slope.y)*.86),sun));
    float spec = pow(glare,24.) + 2.4 * pow(glare,96.);
    vec3 foam = vec3(.59,1.1,1.18) * (open + spec);
    vec3 surf = vec3(.0,.27,.39) + vec3(.045,.31,.32) * window + foam*.81;
    surf += vec3(.42,.85,.77) * pow(max(0.,dot(ray,sun)),16.) * (1.3+refineWave(p));
    surf += (noise(p*.026+b*.14) - .47) * vec3(.20,.39,.45);
    float f = exp(-max(0.,dist-6.)*.017) * smoothstep(.064,.345,ray.y);
    color = mix(color, surf, f * shallow(cameraPosition.y));
  }
  gl_FragColor = vec4(color,1.);
}
