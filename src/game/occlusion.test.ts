import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shadePoints, TriangleTree } from './occlusionMath'
import { bakeModel, bakeModelInBackground } from './occlusion'
import { Kit } from './kit'
import { KIT_MODELS } from './kitModels'

// Random numbers that come out the same every run (so a failure can be
// repeated): a tiny generator started from a fixed number.
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The slow, sure way to find what a ray hits: try every triangle.
function bruteForce(tris: Float32Array, origin: THREE.Vector3, direction: THREE.Vector3, far: number): number {
  const ray = new THREE.Ray(origin, direction)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const hit = new THREE.Vector3()
  let best = far
  for (let i = 0; i < tris.length; i += 9) {
    a.fromArray(tris, i)
    b.fromArray(tris, i + 3)
    c.fromArray(tris, i + 6)
    if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.min(best, hit.distanceTo(origin))
  }
  return best
}

describe('The triangle tree', () => {
  it('finds the same nearest hit as trying every triangle', () => {
    const next = random(7)
    // 400 small triangles scattered through a 4-wide box.
    const tris = new Float32Array(400 * 9)
    for (let i = 0; i < 400; i++) {
      const x = next() * 4, y = next() * 4, z = next() * 4
      for (let k = 0; k < 9; k += 3) {
        tris[i * 9 + k] = x + (next() - 0.5) * 0.6
        tris[i * 9 + k + 1] = y + (next() - 0.5) * 0.6
        tris[i * 9 + k + 2] = z + (next() - 0.5) * 0.6
      }
    }
    const tree = new TriangleTree(tris)
    let hits = 0
    for (let i = 0; i < 500; i++) {
      const origin = new THREE.Vector3(next() * 4, next() * 4, next() * 4)
      const direction = new THREE.Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize()
      const expected = bruteForce(tris, origin, direction, 3)
      const found = tree.nearest(origin.x, origin.y, origin.z, direction.x, direction.y, direction.z, 3)
      expect(found).toBeCloseTo(expected, 4)
      // The quick "anything at all?" question agrees too.
      const any = tree.nearest(origin.x, origin.y, origin.z, direction.x, direction.y, direction.z, 3, true)
      expect(any < 3).toBe(expected < 3)
      if (expected < 3) hits++
    }
    // (Enough of the rays hit something for the test to mean something.)
    expect(hits).toBeGreaterThan(100)
  })
})

describe('Corner shading', () => {
  // One point facing up, with a big flat roof a little above it (or not).
  const pointUnder = (roof: boolean, span = 0) =>
    shadePoints({
      triangles: roof ? new Float32Array([-5, 0.1, -5, 5, 0.1, -5, 5, 0.1, 5, -5, 0.1, -5, 5, 0.1, 5, -5, 0.1, 5]) : new Float32Array(9),
      points: new Float32Array([0, 0, 0, 0, 1, 0]),
      spans: new Float32Array([span]),
      ground: -1,
      width: 2,
    })[0]

  it('darkens a spot with something close above it, and leaves an open one alone', () => {
    expect(pointUnder(true)).toBeLessThan(0.7)
    expect(pointUnder(false)).toBe(1)
  })

  it("never shades a point to black: some light always bounces in", () => {
    expect(pointUnder(true)).toBeGreaterThan(0.3)
  })

  it('leaves out the rays on long triangles (where the shade would smear into a blotch)', () => {
    expect(pointUnder(true, 10)).toBe(1)
  })

  it('darkens the foot of a wall, fading out going up, and leaves the top alone', () => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial())
    const model = new THREE.Group().add(box)
    bakeModel(model, { ground: 0 })
    const position = box.geometry.getAttribute('position')
    const normal = box.geometry.getAttribute('normal')
    const color = box.geometry.getAttribute('color')
    for (let i = 0; i < position.count; i++) {
      const shade = color.getX(i)
      if (normal.getY(i) > 0.9) expect(shade).toBe(1) // the top: open sky
      else if (Math.abs(normal.getY(i)) < 0.1) {
        // a wall: darker at the bottom than the top
        if (position.getY(i) < 0.01) expect(shade).toBeLessThan(0.85)
        else expect(shade).toBe(1)
      }
    }
  })

  it('shades a real model with sensible numbers', () => {
    const kit = new Kit()
    KIT_MODELS['fountain'](kit)
    const model = kit.build()
    const result = bakeModel(model, { ground: 0 })
    expect(result.vertices).toBeGreaterThan(1000)
    let darker = 0
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const color = mesh.geometry.getAttribute('color')
      if (!color) return
      for (let i = 0; i < color.count * 3; i++) {
        const value = color.array[i]
        expect(Number.isFinite(value) && value >= 0 && value <= 1).toBe(true)
      }
      darker += color.count
    })
    expect(darker).toBeGreaterThan(0)
  })
})

describe('Baking a model', () => {
  it('gives shaded meshes a copy of their material that shows vertex colors, and leaves the original alone', () => {
    const material = new THREE.MeshStandardMaterial()
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material)
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(2, 0, 0), material)
    const model = new THREE.Group().add(a, b)
    bakeModel(model)
    expect(a.material).not.toBe(material)
    expect((a.material as THREE.MeshStandardMaterial).vertexColors).toBe(true)
    expect(material.vertexColors).toBe(false) // a mesh without the shading can still use it
    expect(b.material).toBe(a.material) // one copy, shared
  })

  it("leaves glowing (unlit) parts and people (skinned) alone", () => {
    const glow = new THREE.MeshBasicMaterial()
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glow)
    const person = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
    const model = new THREE.Group().add(lamp, person, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
    bakeModel(model)
    expect(lamp.material).toBe(glow)
    expect(lamp.geometry.getAttribute('color')).toBeUndefined()
    expect(person.geometry.getAttribute('color')).toBeUndefined()
  })

  it('gives a shape used in two places a copy for each, as each place is shaded differently', () => {
    const shape = new THREE.BoxGeometry(0.2, 0.2, 0.2)
    const material = new THREE.MeshStandardMaterial()
    const one = new THREE.Mesh(shape, material)
    const two = new THREE.Mesh(shape, material)
    two.position.x = 3
    bakeModel(new THREE.Group().add(one, two))
    expect(one.geometry).not.toBe(two.geometry)
    expect(one.geometry.getAttribute('color')).toBeDefined()
    expect(two.geometry.getAttribute('color')).toBeDefined()
  })

  it('multiplies the shade into colors a model already has', () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(0.5), 3))
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true }))
    bakeModel(new THREE.Group().add(mesh), { ground: 0 })
    const color = mesh.geometry.getAttribute('color')
    let lowest = 1
    for (let i = 0; i < color.count; i++) {
      expect(color.getX(i)).toBeLessThanOrEqual(0.5)
      lowest = Math.min(lowest, color.getX(i))
    }
    expect(lowest).toBeLessThan(0.5) // the foot of the walls got darker still
  })

  it('works without a second thread, giving the same answer', async () => {
    const make = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial()))
    const here = make()
    const there = make()
    bakeModel(here, { ground: 0 })
    await bakeModelInBackground(there, { ground: 0 })
    const colors = (g: THREE.Group) => Array.from((g.children[0] as THREE.Mesh).geometry.getAttribute('color').array)
    expect(colors(there)).toEqual(colors(here))
  })
})
