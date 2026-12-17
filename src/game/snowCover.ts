import * as THREE from 'three'

// Snow settling on the buildings: roofs, pen grass, park lawns, flat tops.
//
// How it works: every surface that faces the sky gets a little extra step in
// its shader (the tiny program the graphics card runs to colour each pixel).
// That step blends the surface's own colour toward snow white. How much
// depends on two things:
//   - how much it faces up (a flat lawn gets all of it, a steep roof some,
//     a wall none), and
//   - SNOW.value, one number shared by every building: 0 = no snow, 1 = full.
// Changing that one number (setBuildingSnow) snows or thaws the whole town
// at once, without touching any building one by one.

// The shared amount, sent to every patched material's shader.
const SNOW = { value: 0 }

// Set how snowy the buildings are, 0 to 1 (Game calls this as snow settles).
export function setBuildingSnow(amount: number) {
  SNOW.value = amount
}

// The shader text we add. Exported so the tests can check it goes in.
// Vertex shader: work out how much this point faces the sky, in the world
// (so a building turned round still has its roof on top). 1 = straight up.
export const SNOW_VERTEX = /* glsl */ `
  vSnowUp = normalize(mat3(modelMatrix) * objectNormal).y;
`
// Fragment shader: surfaces facing mostly up turn white. smoothstep makes a
// gentle ramp: under 0.55 (walls, steep sides) no snow, over 0.9 full snow.
export const SNOW_FRAGMENT = /* glsl */ `
  float snowAmt = smoothstep(0.55, 0.9, vSnowUp) * uSnow;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.98), snowAmt * 0.9);
`

// Only these kinds of material have the shader parts we hook into (a normal
// and a colour step); others (plain glows, sprites) are left alone.
function canSnow(material: THREE.Material): material is THREE.MeshStandardMaterial {
  return (
    material instanceof THREE.MeshStandardMaterial ||
    material instanceof THREE.MeshLambertMaterial ||
    material instanceof THREE.MeshPhongMaterial
  )
}

// Add the snow step to one material (once: materials shared by many
// buildings are patched only the first time).
// The materials already patched. (A set kept here, not a mark on the
// material: copying a material copies its marks, but not its shader change.)
const patched = new WeakSet<THREE.Material>()
export function isSnowPatched(material: THREE.Material) {
  return patched.has(material)
}
export function patchMaterialForSnow(material: THREE.Material) {
  if (!canSnow(material) || patched.has(material)) return
  patched.add(material)
  // Keep any shader change the material already had, and run it first.
  const before = material.onBeforeCompile
  const beforeKey = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uSnow = SNOW
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n' + SNOW_VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp;\nuniform float uSnow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + SNOW_FRAGMENT)
  }
  // Tell three.js this is a different shader program from the unpatched one.
  material.customProgramCacheKey = () => beforeKey.call(material) + '|snow'
  material.needsUpdate = true
}

// Patch every material in a building (and everything inside it).
export function dustWithSnow(object: THREE.Object3D) {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of list) patchMaterialForSnow(m)
  })
}
