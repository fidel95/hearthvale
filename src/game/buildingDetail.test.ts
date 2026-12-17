import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DETAIL_FRAGMENT, DETAIL_VERTEX, detailBuilding, hasSurfaceDetail, wallStyleOf } from './buildingDetail'

describe('building surface detail', () => {
  it('picks boards for houses, bricks for shops, plain for factories, nothing for our own models', () => {
    expect(wallStyleOf('/models/suburban/building-type-a.glb')).toBe('boards')
    expect(wallStyleOf('/models/commercial/building-a.glb')).toBe('bricks')
    expect(wallStyleOf('/models/industrial/building-c.glb')).toBe('factory')
    expect(wallStyleOf('/models/hearthvale/library.glb')).toBeNull()
    expect(wallStyleOf('kit:barn')).toBeNull()
    expect(wallStyleOf(undefined)).toBeNull()
  })

  it('adds the detail step to palette-painted materials, with the style set', () => {
    const painted = new THREE.MeshStandardMaterial({ map: new THREE.Texture() })
    const plainColor = new THREE.MeshStandardMaterial() // (no palette: left alone)
    const house = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), painted), new THREE.Mesh(new THREE.BoxGeometry(), plainColor))
    detailBuilding(house, 'bricks')
    expect(hasSurfaceDetail(painted)).toBe(true)
    expect(hasSurfaceDetail(plainColor)).toBe(false)
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>',
    }
    painted.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader).toContain(DETAIL_VERTEX)
    expect(shader.fragmentShader).toContain(DETAIL_FRAGMENT)
    expect(shader.fragmentShader).toContain('#define DETAIL_STYLE 1')
    expect(painted.customProgramCacheKey()).toContain('detail-bricks')
  })
})
