import * as THREE from 'three'

// The town's color grade: richer colors and a little more contrast.
//
// The town was looking washed out, pastel and soft: bright, saturated toy
// towns read as cheerful and alive. So every color, at the very end of
// drawing (the "tone mapping" step, where the light's colors are turned
// into screen colors), is pushed a little:
//   - more saturated: each color moved away from its own grey,
//   - more contrast: darks a little darker, lights a little lighter.
//
// three.js lets a game put its own step in there ("custom tone mapping"):
// a small function in the shaders. We run three.js's Neutral tone mapping
// first, as before, then our grade on its result. It's done in every
// shader, so it costs nothing extra and works at every drawing quality.

// How much more saturated (1: unchanged) and how much more contrast (1: unchanged).
export const SATURATION = 1.32
export const CONTRAST = 1.22

const GRADE = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = NeutralToneMapping( color );
  // Saturation: away from the color's grey (its brightness, as eyes see it).
  float grey = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = max( mix( vec3( grey ), color, ${SATURATION.toFixed(3)} ), 0.0 );
  // Contrast, around the middle grey. Worked out on the square root of the
  // color, which is close to how bright it looks (screens and eyes aren't
  // linear), so the darks and lights spread evenly.
  vec3 look = sqrt( color );
  look = ( look - 0.5 ) * ${CONTRAST.toFixed(3)} + 0.5;
  look = clamp( look, 0.0, 1.0 );
  return look * look;
}
`

// Put the grade into three.js's shaders (once, before anything is drawn).
let installed = false
export function installColorGrade(renderer: THREE.WebGLRenderer) {
  if (!installed) {
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment
    const stub = 'vec3 CustomToneMapping( vec3 color ) { return color; }'
    if (!chunk.includes(stub)) throw new Error('colorGrade: three.js tone mapping changed')
    THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(stub, GRADE)
    installed = true
  }
  renderer.toneMapping = THREE.CustomToneMapping
}
