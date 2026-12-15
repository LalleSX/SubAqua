varying vec2 vUv;
uniform sampler2D picture;
uniform sampler2D shafts;
uniform sampler2D halos;
uniform sampler2D depthTex;
uniform vec2 pixel;
uniform vec2 clipping;
uniform float time;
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
void main(){
  vec2 uv = vUv;
  float z = zDistance(uv);
  vec3 col = fxaa(uv)*occlusion(uv,z);
  col += texture(shafts,uv).rgb;
  col += texture(halos,uv).rgb*.41;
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
