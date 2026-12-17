import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { dustWithSnow, isSnowPatched, SNOW_FRAGMENT, SNOW_VERTEX } from './snowCover'

// A pretend shader, shaped like three.js's own, to run the patch on.
function fakeShader() {
  return {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\n#include <defaultnormal_vertex>',
    fragmentShader: '#include <common>\n#include <color_fragment>',
  }
}

describe('snow on buildings', () => {
  it('adds the snow step to a building material, once', () => {
    const material = new THREE.MeshStandardMaterial()
    const house = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), material))
    dustWithSnow(house)
    dustWithSnow(house) // a second time changes nothing
    const shader = fakeShader()
    material.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader).toContain(SNOW_VERTEX)
    expect(shader.fragmentShader.split(SNOW_FRAGMENT).length).toBe(2) // in there exactly once
    expect(shader.uniforms.uSnow).toBeDefined()
    expect(material.customProgramCacheKey()).toContain('snow')
  })

  it('leaves plain glowing materials alone', () => {
    const glow = new THREE.MeshBasicMaterial()
    dustWithSnow(new THREE.Mesh(new THREE.BoxGeometry(), glow))
    expect(isSnowPatched(glow)).toBe(false)
  })
})
