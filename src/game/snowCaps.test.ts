import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildCap } from './snowCaps'
import { findWindows } from './windowFinder'

describe('snow caps', () => {
  it('caps a roof, starting flat on it, and leaves walls bare', () => {
    // A box house, 1 tall: its top is the roof.
    const house = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0))
    const cap = buildCap(house)!
    const box = new THREE.Box3().setFromBufferAttribute(cap.getAttribute('position') as THREE.BufferAttribute)
    expect(box.max.y).toBeGreaterThan(1.02) // thick snow on top
    expect(box.min.y).toBeGreaterThan(0.9) // nothing down the walls (drips hang just under the eaves)
    // Where each corner grows from: flat on the roof.
    const base = new THREE.Box3().setFromBufferAttribute(cap.getAttribute('capBase') as THREE.BufferAttribute)
    expect(base.max.y).toBeLessThan(1.01)
  })

  it('has nothing to cap on a shape with no top above the ground', () => {
    const flat = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2))
    expect(buildCap(flat)).toBeNull()
  })
})

describe('window finder', () => {
  it('finds a window painted from the window swatch on a wall', () => {
    // A square on the +z wall, its texture spot in the swatch (column 11, row 1 of 16 × 4).
    const glass = new THREE.PlaneGeometry(0.2, 0.2).translate(0, 0.5, 0.5)
    const uv = glass.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 11.5 / 16, 1.5 / 4)
    const windows = findWindows(new THREE.Mesh(glass))
    expect(windows).toHaveLength(1)
    expect(windows[0].face).toBe('+z')
    expect(windows[0].a1 - windows[0].a0).toBeCloseTo(0.2)
  })
})
