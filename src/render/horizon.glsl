// The same sun and moon appear lower in the sky once the lens clears the water.
vec3 skyLight(vec3 ray, vec3 light) {
  float height=max(0.,ray.y);
  float glow=max(0.,dot(ray,light));
  float haze=exp(-height*4.);
  vec3 day=mix(vec3(.085,.42,.78),vec3(.76,.93,1.),haze);
  day+=vec3(.56,.19,-.12)*pow(glow,5.)*haze;
  vec3 dark=mix(vec3(.035,.045,.155),vec3(.19,.35,.55),haze);
  return mix(day,dark,night)+mix(vec3(.38,.36,.25),vec3(.19,.32,.49),night)*pow(glow,36.);
}

// Two distant shorelines move at different rates as the boat crosses the chart.
vec3 shoreline(vec3 ray,vec3 sky,float blur) {
  if(ray.y>.24) return sky;
  for(int i=0;i<2;i++) {
    float layer=float(i);
    vec2 coast=ray.xz+cameraPosition.xz*mix(.00045,.0011,layer)+layer*.37;
    float ridge=noise(coast*.82)+.34*noise(coast*3.1)+.09*noise(coast*12.);
    float top=(ridge-.71)*mix(.44,.28,layer);
    vec3 rock=mix(vec3(.26,.55,.69),vec3(.045,.088,.19),night)*(1.-.39*layer);
    float mist=exp(-ray.y*25.)*.36;
    sky=mix(sky,rock,(1.-mist)*smoothstep(-blur,blur,top-ray.y));
  }
  return sky;
}

vec3 openSky(vec3 ray, vec3 light) {
  vec3 sky=skyLight(ray,light);
  float glow=max(0.,dot(ray,light));
  float disc=smoothstep(.99944,.9996,glow);
  if(night>0.) {
    vec2 cell=ray.xz/(ray.y+1.)*94.;
    vec3 seed=fract(textureLod(tide,(floor(cell)+.5)*.38197,0.).rgb*13.);
    vec2 star=fract(cell)-.5-(seed.gb-.5)*.75;
    sky+=night*vec3(.74,.91,1.)*smoothstep(.04,.31,ray.y)*
      smoothstep(.8,1.,seed.r)*exp(-dot(star,star)*116.);
  }
  sky+=mix(vec3(1.,.89,.59),vec3(.72,.93,1.),night)*
    (disc*mix(2.,.84,night)+.46*pow(glow,480.));

  vec2 p=ray.xz/(ray.y+.09)*.15+cameraPosition.xz*.00035+vec2(.002,0.)*time;
  float clouds=noise(p)+.48*noise(p*2.7)+.22*noise(p*6.8)+.11*noise(p*14.);
  vec3 cloud=mix(vec3(.91,.97,1.),vec3(.19,.27,.46),night);
  cloud+=vec3(.18,.15,.09)*(clouds-.9+pow(glow,12.));
  sky=mix(sky,cloud,smoothstep(.92,1.27,clouds)*smoothstep(.02,.16,ray.y)*.87);

  return shoreline(ray,sky,.001);
}

vec3 horizon(vec3 ray, vec3 submerged) {
  vec3 light=normalize(vec3(sun.x,.28,sun.z));
  if(ray.y>=0.) return openSky(ray,light);

  float distanceToSea=max(.16,cameraPosition.y)/max(.002,-ray.y);
  vec2 p=cameraPosition.xz+ray.xz*distanceToSea;
  vec2 swell=texture(tide,p*.028+vec2(.004,-.011)*time).gb-.5;
  vec2 chop=texture(tide,p*.097+swell*.052-vec2(.013,.023)*time).bg-.5;
  vec2 ripple=texture(tide,p*.31+chop*.08+time*.039).gb-.5;
  vec2 fine=texture(tide,p*1.14+ripple*.09-time*.047).bg-.5;
  vec2 slope=.56*swell+.32*chop+.17*ripple+.083*fine;
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 reflected=reflect(ray,n);
  reflected.y=abs(reflected.y);
  float fresnel=pow(1.-clamp(dot(n,-ray),0.,1.),4.);
  float glint=max(0.,dot(reflected,light));
  vec3 water=mix(vec3(.012,.43,.54),vec3(.025,.073,.18),night);
  water*=.83+.5*swell.y+.23*chop.x;
  water=mix(water,submerged,.66*smoothstep(.21,.91,-ray.y));
  vec3 sky=skyLight(reflected,light);
  sky=mix(sky,shoreline(reflected,sky,.082),.67);
  vec3 sea=mix(water,sky,.08+.76*fresnel);
  sea+=mix(vec3(1.,.88,.59),vec3(.44,.77,1.),night)*
    (.27*pow(glint,64.)+1.6*pow(glint,590.));
  sea=mix(sea,mix(vec3(.86,.97,1.),vec3(.29,.45,.7),night),min(1.,surfaceFoam(p)));
  return mix(sea,skyLight(ray,light)*.75,smoothstep(42.,215.,distanceToSea));
}
