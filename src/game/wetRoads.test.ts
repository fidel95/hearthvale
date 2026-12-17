import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { letGetWet, nextWetness, setRoadWetness, WET_COLOR, WET_SHINE, WET_VERTEX } from './wetRoads'

describe('wet roads', () => {
  it('soaks in quickly while it rains and dries slowly after', () => {
    let wet = 0
    for (let s = 0; s < 8; s++) wet = nextWetness(wet, true, 1)
    expect(wet).toBe(1) // soaked after 8 seconds of rain
    for (let s = 0; s < 10; s++) wet = nextWetness(wet, false, 1)
    expect(wet).toBeCloseTo(0.75) // still mostly wet 10 seconds later
    for (let s = 0; s < 60; s++) wet = nextWetness(wet, false, 1)
    expect(wet).toBe(0) // and dry in the end
  })

  it('adds the wet look to a road material', () => {
    const road = new THREE.MeshStandardMaterial()
    letGetWet(road)
    letGetWet(road) // a second time changes nothing
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>',
    }
    road.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader).toContain(WET_VERTEX)
    expect(shader.fragmentShader.split(WET_COLOR).length).toBe(2)
    expect(shader.fragmentShader).toContain(WET_SHINE)
    setRoadWetness(0.5, new THREE.Color('#ff0000'))
    expect(shader.uniforms.uWet.value).toBe(0.5)
    expect((shader.uniforms.uWetSky.value as THREE.Color).r).toBe(1)
    // The ripples: on only while it rains, moving with the time.
    setRoadWetness(1, new THREE.Color(), 1, 12.5)
    expect(shader.uniforms.uRain.value).toBe(1)
    expect(shader.uniforms.uTime.value).toBe(12.5)
  })
})
