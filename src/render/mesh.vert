uniform float time;
uniform float emission;
// Stroke phase and strength, then a sideways and a vertical curve of the spine.
uniform vec4 pose;
uniform vec3 hull;
varying vec3 worldPos;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 localPos;
varying vec2 vUv;
void main(){
  vec3 p = position;
  vec3 n = normal;
  mat4 m = modelMatrix;
  vColor = color;
  #ifdef USE_INSTANCING
    m *= instanceMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vColor *= instanceColor;
  #endif
  localPos = p;
  vUv = uv;
  // Deform each copy in its own coordinate system, before the world transform.
  /* MOTION */
  vec4 w = m * vec4(p,1.);
  #ifdef PLANT
    float flow = sin(w.z*.45+w.x*.41+time*1.1) + .4*sin(w.y*1.5+time*1.64);
    w.xz += uv.y * vec2(.15*flow+.075,.087*flow);
    n.x += .07 * uv.y * flow;
  #endif
  worldPos = w.xyz;
  mat3 trans = mat3(m);
  n /= vec3(dot(trans[0],trans[0]),dot(trans[1],trans[1]),dot(trans[2],trans[2]));
  vNormal = normalize(trans*n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
