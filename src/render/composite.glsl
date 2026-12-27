varying vec2 vUv;
uniform sampler2D picture;
uniform sampler2D shafts;
uniform sampler2D halos;
uniform sampler2D depthTex;
uniform vec2 pixel;
uniform vec2 clipping;
uniform vec3 cameraAxis;
uniform float quality;
float zDistance(vec2 uv){
  return clipping.x * clipping.y / mix(clipping.y,clipping.x,texture(depthTex,uv).r);
}
float occlusion(vec2 uv, float z) {
  if(z>61. || quality<.5) return 1.;
  float occ = 0.;
  float angle = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) * 3.14159;
  vec2 dir = vec2(cos(angle),sin(angle));
  vec2 s = vec2(pixel.x/pixel.y,1.);
  for(int i=0;i<8;i++){
    float width = .052 + float(i*i)*.011;
    vec2 d = dir * s * (width/max(z,2.));
    float a = (z - zDistance(uv+d))/width;
    float b = (z - zDistance(uv-d))/width;
    float x = max(0., a*inversesqrt(a*a+1.) + b*inversesqrt(b*b+1.)-.13);
    occ += x / (1. + .24*max(max(a,b),0.));
    dir = mat2(.362,-.932,.932,.362)*dir;
  }
  return 1.-min(.47,occ*.09) * (1.-smoothstep(15.,61.,z));
}

vec3 fxaa(vec2 uv) {
  vec3 c = texture(picture, uv).rgb;
  vec3 l = vec3(.299,.587,.114);
  float A=dot(texture(picture, uv + vec2(-1.,-1.)*pixel).rgb,l);
  float B=dot(texture(picture, uv + vec2( 1.,-1.)*pixel).rgb,l);
  float C=dot(texture(picture, uv + vec2(-1., 1.)*pixel).rgb,l);
  float D=dot(texture(picture, uv + vec2( 1., 1.)*pixel).rgb,l);
  float m=dot(c,l);
  float lo=min(m,min(min(A,B),min(C,D)));
  float hi=max(m,max(max(A,B),max(C,D)));
  if(hi-lo<max(.044,hi*.088)) return c;
  vec2 v=vec2(C+D-A-B,A+C-B-D);
  float h=1./(min(abs(v.x),abs(v.y)) + max((A+B+C+D)*.022,.009));
  v=clamp(v*h,-6.,6.)*pixel;
  vec3 a=.5*(texture(picture,uv+v*(-.167)).rgb+texture(picture,uv+v*.167).rgb);
  vec3 b=.5*a+.25*(texture(picture,uv-v*.5).rgb+texture(picture,uv+v*.5).rgb);
  float y=dot(b,l);
  return (y<lo||y>hi)?a:b;
}
// Do not smear a sunbeam from the far side of a fish across its silhouette.
vec3 lightVolume(vec2 uv, float depth) {
  vec2 size=vec2(textureSize(shafts,0));
  vec2 coord=uv*size-.5;
  vec2 origin=floor(coord);
  vec2 f=fract(coord);
  vec3 sum=vec3(0.);
  float weights=0.;
  float target=min(75.,depth);
  for(int x=0;x<2;x++) for(int y=0;y<2;y++) {
    vec2 k=vec2(float(x),float(y));
    vec4 sampleLight=texture(shafts,(origin+k+.5)/size);
    vec2 w=mix(1.-f,f,k);
    float gap=(sampleLight.a*75.-target)/(.66+.052*target);
    float weight=w.x*w.y/(1.+gap*gap);
    sum+=sampleLight.rgb*weight;
    weights+=weight;
  }
  return sum/max(.12,weights);
}
void main(){
  vec2 uv = vUv;
  float z = zDistance(uv);
  #ifdef SOFTWARE
    // Let the hardware's bilinear sampler reconstruct the shafts on this
    // path. Avoid the full-resolution multi-tap filters on a CPU rasterizer.
    vec3 col = texture(picture,uv).rgb+texture(shafts,uv).rgb;
  #else
    vec3 col = fxaa(uv)*occlusion(uv,z);
    col += lightVolume(uv,z);
  #endif
  col += texture(halos,uv).rgb*.41;
  // The pilot's window and instruments sit within 60 cm of the lens.
  if(cameraPosition.y>-.45 && z>.65) {
    vec3 ray=rayAt(uv);
    float line=cameraPosition.y+.32*ray.y+.045*sin(ray.x*12.+time*3.);
    // Whatever has left the water stands in front of the sky and the sea.
    float height=cameraPosition.y+ray.y*z/max(.1,dot(ray,cameraAxis));
    float airborne=smoothstep(-.02,.04,height)*step(z,clipping.y*.8);
    col=mix(col,horizon(ray,col),smoothstep(-.09,.09,line)*(1.-airborne));
  }
  // A soft photographic shoulder keeps detail in the luminous surface.
  col = max(col-.022,vec3(0.))*1.065;
  col = min(col,.78) + .22 * (1.-exp(-max(col-.78,0.)/.26));
  float l = dot(col,vec3(.25,.58,.17));
  col = mix(vec3(l),col,1.055);
  vec2 edge = uv*2.-1.;
  float v = dot(edge,edge);
  col *= 1.-.145*pow(v*.84,1.58);
  col += (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.009;
  gl_FragColor = vec4(col,1.);
}
