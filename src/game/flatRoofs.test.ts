import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { ROOF_DECK_SWATCH, dressFlatRoofs } from './modelPaints'

// A shop-like model: a box whose top samples the dark deck swatch (3, 2), and
// a dark step at its foot that must stay dark.
function shop() {
  const deckU = 3.5 / 16
  const deckV = 2.5 / 4
  const geometry = new THREE.BufferGeometry()
  // Two upward triangles: the roof at y = 1, a step at y = 0.1.
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 0.1, 0, 0, 0.1, 1, 1, 0.1, 0], 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array(6).fill([deckU, deckV]).flat(), 2))
  geometry.setIndex([0, 1, 2, 3, 4, 5])
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() })
  const group = new THREE.Group()
  group.add(new THREE.Mesh(geometry, material))
  return { group, geometry, material }
}

describe('Flat roofs', () => {
  it('turns the roof deck pale and leaves the dark step at the foot alone', () => {
    const { group, geometry, material } = shop()
    const before = material.map
    const repainted = new THREE.Texture()
    dressFlatRoofs(group, () => repainted)
    const uv = geometry.getAttribute('uv')
    expect(Math.floor(uv.getX(0) * 16)).toBe(ROOF_DECK_SWATCH.column)
    expect(Math.floor(uv.getY(0) * 4)).toBe(ROOF_DECK_SWATCH.row)
    expect(Math.floor(uv.getX(3) * 16)).toBe(3)
    expect(material.map).toBe(repainted)
    expect(material.map).not.toBe(before)
  })

  it('puts machinery on the roof, standing on it', () => {
    const { group } = shop()
    dressFlatRoofs(group, (t) => t)
    const props = group.children[1]
    expect(props.children.length).toBeGreaterThan(0)
    for (const part of props.children) expect(part.position.y).toBeGreaterThanOrEqual(1)
  })

  it('paints every roof triangle, even ones sharing corners', () => {
    // A square roof of two triangles that share two corners (as Kenney's do).
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0], 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0], 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array(5).fill([3.5 / 16, 2.5 / 4]).flat(), 2))
    geometry.setIndex([0, 1, 2, 2, 1, 3, 0, 2, 4]) // (the last one points down, so the model has a foot)
    const group = new THREE.Group().add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: new THREE.Texture() })))
    dressFlatRoofs(group, (t) => t)
    const uv = geometry.getAttribute('uv')
    for (const i of [0, 1, 2, 3]) expect(Math.floor(uv.getX(i) * 16)).toBe(ROOF_DECK_SWATCH.column)
  })
})
