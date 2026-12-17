import * as THREE from 'three'

// Roads after rain: darker, with shiny puddles that show the sky.
//
// The same trick as snowCover.ts: one extra step in the road's shader (the
// tiny program the graphics card runs for every pixel), steered by numbers
// shared by every road:
//   - WET.value: 0 = dry, 1 = soaked. It rises while it rains and falls
//     slowly afterwards, so roads stay wet a while after a shower.
//   - SKY.value: the sky's color now. Puddles are like little mirrors, and
//     from above a mirror on the ground shows the sky.
// Wet asphalt is darker than dry, and where water pools (a soft pattern of
// patches, the same every time for the same spot) it shines with the sky.

const WET = { value: 0 }
const SKY = { value: new THREE.Color('#9fc4e8') }

// Set how wet the roads are (0 to 1) and the sky they reflect.
export function setRoadWetness(amount: number, sky: THREE.Color) {
  WET.value = amount
  SKY.value.copy(sky)
}

// Vertex shader: where this point is in the world, and how much it faces up
// (puddles only lie on flat ground, not on curbs' sides).
export const WET_VERTEX = /* glsl */ `
  vWetPos = (modelMatrix * vec4(transformed, 1.0)).xz;
  vWetUp = normalize(mat3(modelMatrix) * objectNormal).y;
`
// Fragment shader, two parts. First the color: soaked ground is darker.
export const WET_COLOR = /* glsl */ `
  float wetFlat = smoothstep(0.8, 0.95, vWetUp) * uWet;
  diffuseColor.rgb *= 1.0 - 0.35 * wetFlat;
`
// Then the shine, added as light the surface gives off by itself (like the
// windows' glow), so it shows whatever the sun is doing. Puddles are where a
// few overlapping waves add up high: soft-edged patches of different sizes.
export const WET_SHINE = /* glsl */ `
  {
    vec2 p = vWetPos;
    float waves = sin(p.x * 1.7 + sin(p.y * 0.9)) * sin(p.y * 1.3 + sin(p.x * 0.7)) + 0.5 * sin((p.x - p.y) * 2.9);
    float puddle = smoothstep(0.35, 0.75, waves);
    totalEmissiveRadiance += uWetSky * wetFlat * (0.08 + 0.32 * puddle);
  }
`

// The materials already patched (kept here, not as a mark on the material:
// copying a material would copy a mark, but not the shader change).
const patched = new WeakSet<THREE.Material>()

export function isWetPatched(material: THREE.Material) {
  return patched.has(material)
}

// Let a road material get wet.
export function letGetWet(material: THREE.MeshStandardMaterial) {
  if (patched.has(material)) return
  patched.add(material)
  const before = material.onBeforeCompile
  const beforeKey = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uWet = WET
    shader.uniforms.uWetSky = SKY
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWetPos;\nvarying float vWetUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + WET_VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWetPos;\nvarying float vWetUp;\nuniform float uWet;\nuniform vec3 uWetSky;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + WET_COLOR)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WET_SHINE)
  }
  material.customProgramCacheKey = () => beforeKey.call(material) + '|wet'
  material.needsUpdate = true
}

// How wetness changes each frame: soaking in quickly while it rains (about
// 8 seconds), drying slowly once it stops (about 40). Snow doesn't wet roads.
export function nextWetness(wet: number, raining: boolean, dt: number): number {
  return raining ? Math.min(1, wet + dt / 8) : Math.max(0, wet - dt / 40)
}
