uniform sampler2D picture;
uniform vec2 pixel;
varying vec2 vUv;
void main(){
  vec3 col = vec3(0.);
  float sum = 0.;
  for(int i=-5;i<=5;i++) {
    float x = float(i);
    float w = exp(-x*x*.12);
    vec3 tap = texture(picture, vUv+pixel*x).rgb;
    #ifdef EXTRACT
      float l = dot(tap,vec3(.25,.58,.17));
      tap *= smoothstep(.69,1.3,l);
    #endif
    col += w * tap;
    sum += w;
  }
  gl_FragColor = vec4(col/sum,1.);
}
