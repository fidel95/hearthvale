import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { outfit } from './characters'
import { GroundShadows } from './groundShadows'
import { VehicleLights } from './vehicleLights'
import { softTexture } from './softTexture'

describe('Outfits', () => {
  // Corner points painted from the atlas: a blue shirt, purple trousers,
  // skin on the hands, and a gray shoe. (u across, v down, as shares.)
  const at = (column: number, row: number) => [(column + 0.5) / 16, (row + 0.5) / 4]
  const body = new THREE.BufferGeometry()
  body.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3))
  body.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([...at(11, 2), ...at(15, 2), ...at(13, 3), ...at(1, 3)]), 2))
  const column = (g: THREE.BufferGeometry, i: number) => Math.floor(g.getAttribute('uv').getX(i) * 16)

  it('turns the clothes to other colors, the same step for every color', () => {
    const next = outfit(body, 1)
    expect(column(next, 0)).toBe(13) // blue to light blue
    expect(column(next, 1)).toBe(3) // purple round to green
    const two = outfit(body, 2)
    expect(column(two, 1)).toBe(5) // purple round to yellow
  })

  it('leaves skin and grays alone', () => {
    const next = outfit(body, 3)
    expect(column(next, 2)).toBe(13)
    expect(column(next, 3)).toBe(1)
  })

  it('shares everything but the colors with the body (one copy of its shape)', () => {
    const next = outfit(body, 1)
    expect(next.getAttribute('position')).toBe(body.getAttribute('position'))
    expect(next.getAttribute('uv')).not.toBe(body.getAttribute('uv'))
  })
})

describe('Smudges under people and vehicles', () => {
  it('draws one for each listed this frame, up to the room it has', () => {
    const scene = new THREE.Scene()
    const shadows = new GroundShadows(scene, 2, 0.4)
    const mesh = scene.children[0] as THREE.InstancedMesh
    shadows.begin()
    shadows.add(0, 0, 0, 0, 0.2, 0.2)
    shadows.end()
    expect(mesh.count).toBe(1)
    shadows.begin()
    for (let i = 0; i < 5; i++) shadows.add(i, 0, 0, 0, 0.2, 0.2)
    shadows.end()
    expect(mesh.count).toBe(2)
  })

  it('are soft: solid in the middle, clear at the edge', () => {
    const texture = softTexture([[0, 1], [1, 0]], 16)
    const alpha = (x: number, y: number) => (texture.image.data as Uint8Array)[(y * 16 + x) * 4 + 3]
    expect(alpha(8, 8)).toBeGreaterThan(200)
    expect(alpha(0, 0)).toBe(0)
  })
})

describe("Vehicles' lights", () => {
  const car = new THREE.Group()
  car.position.set(2, 0.03, 5)
  const spots = { front: 0.2, back: 0.2, side: 0.06, height: 0.05 }

  it("aren't drawn by day", () => {
    const scene = new THREE.Scene()
    const lights = new VehicleLights(scene, 4)
    lights.setGlow(0)
    lights.begin()
    lights.add(car, spots)
    lights.end()
    expect(scene.children.some((o) => o.visible)).toBe(false)
  })

  it('shine ahead after dark, with red lights behind', () => {
    const scene = new THREE.Scene()
    const lights = new VehicleLights(scene, 4)
    lights.setGlow(1)
    lights.begin()
    lights.add(car, spots) // facing +x (no turn)
    lights.end()
    const [pools, heads, tails] = scene.children as [THREE.InstancedMesh, THREE.Points, THREE.Points]
    expect(pools.visible && heads.visible && tails.visible).toBe(true)
    const x = (p: THREE.Points, i: number) => p.geometry.getAttribute('position').getX(i)
    expect(heads.geometry.drawRange.count).toBe(2)
    expect(x(heads, 0)).toBeCloseTo(2.2)
    expect(x(tails, 0)).toBeCloseTo(1.8)
    // The pool of light is on the road ahead.
    const pool = new THREE.Matrix4()
    pools.getMatrixAt(0, pool)
    expect(new THREE.Vector3().setFromMatrixPosition(pool).x).toBeGreaterThan(2.2)
  })
})
