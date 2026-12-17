import * as THREE from 'three'

// A breeze through the town: the yards' trees and bushes, café parasols and
// flower buckets sway, and the scalloped edges of shop awnings ripple.
//
// How? Moving thousands of little parts one by one every frame would be
// slow. Instead the swaying is done on the graphics card, in the shader (the
// small program that places every corner, or "vertex", of a shape on
// screen). Each frame we only change two numbers shared by every swaying
// material: the time, and how windy it is. The shader then nudges each
// corner sideways by a wave that depends on the time and on where the corner
// is, so neighbouring trees don't sway in step.
//
// Which corners move, and how much, is baked into the shape when it's built
// (kit.ts, swaying()): an extra number per corner called "sway". 0 holds
// still (a trunk's foot on the ground), 1 moves the most (the top of a tree).

// The two numbers every swaying material shares.
const WIND_TIME = { value: 0 }
const WIND_STRENGTH = { value: 1 }

// Called by Game every frame: the time in seconds, and how windy (1 is a
// normal breeze, more in a storm, 0 holds everything still: Reduce motion).
export function setWind(seconds: number, strength: number) {
  WIND_TIME.value = seconds
  WIND_STRENGTH.value = strength
}

// How a part moves in the wind:
// - 'sway': leans side to side, more the higher up it is (trees, bushes, parasols).
// - 'flap': bobs up and down in a ripple along its length (an awning's edge).
export type SwayMode = 'sway' | 'flap'

// The shader code, added just after three.js has worked out where the corner
// is in the shape's own space ("transformed"), before it goes on screen.
const SWAY_VERTEX = /* glsl */ `
  {
    // Where this corner is in the world, so each spot sways in its own time.
    vec3 windAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float windWeight = sway * uWindStrength;
    #ifdef WIND_FLAP
      // A ripple running along the edge: neighbouring corners at different points of the wave.
      transformed.y += sin(uWindTime * 3.2 + windAt.x * 9.0 + windAt.z * 7.0) * 0.01 * windWeight;
    #else
      // Two waves added together, a slow lean and a quicker flutter, so it
      // doesn't look like a metronome. Squared weight: the top moves far
      // more than the middle, like a real bending tree.
      float lean = sin(uWindTime * 1.6 + windAt.x * 1.3 + windAt.z * 0.9)
                 + 0.35 * sin(uWindTime * 4.1 + windAt.x * 5.0 + windAt.z * 3.0);
      transformed.x += lean * 0.016 * windWeight * windWeight;
      transformed.z += lean * 0.008 * windWeight * windWeight;
    #endif
  }
`

// The swaying copy of a material, made once per material and mode and shared.
const made = new Map<string, THREE.Material>()
export function swayMaterial(base: THREE.Material, mode: SwayMode): THREE.Material {
  const key = `${base.uuid}:${mode}`
  let material = made.get(key)
  if (!material) {
    material = base.clone()
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = WIND_TIME
      shader.uniforms.uWindStrength = WIND_STRENGTH
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float sway;\nuniform float uWindTime;\nuniform float uWindStrength;${mode === 'flap' ? '\n#define WIND_FLAP' : ''}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY_VERTEX)
    }
    // Each mode is its own shader program (three.js keeps compiled programs by this key).
    material.customProgramCacheKey = () => `wind-${mode}`
    material.userData.sway = mode
    made.set(key, material)
  }
  return material
}

// How much a corner at height y (above the ground it stands on) sways: none
// at the foot, all of it from SWAY_HEIGHT up.
const SWAY_HEIGHT = 0.45
export function swayWeight(mode: SwayMode, y: number): number {
  if (mode === 'flap') return 1
  return Math.max(0, Math.min(1, y / SWAY_HEIGHT))
}
