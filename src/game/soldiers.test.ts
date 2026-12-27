import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { strikePose } from './soldiers'

// The soldiers are townspeople in uniform (soldiers.ts): their poses.

describe('soldiers: poses', () => {
  // Bones like a character's: each a plain bone, at rest.
  const makeBones = () => Object.fromEntries(['arm-left', 'arm-right', 'leg-left', 'leg-right'].map((n) => [n, new THREE.Bone()])) as Record<string, THREE.Bone>

  it("points the arms straight down in a push-up, however far the body leans (as ArmyView leans it)", () => {
    for (const lean of [0.9, 1.1, 1.3]) {
      // ArmyView's soldier: an outer group that leans (turning about its z
      // after facing a way, 'YZX'), a character inside turned to face +x.
      const outer = new THREE.Group()
      outer.rotation.order = 'YZX'
      outer.rotation.z = -lean
      const inner = new THREE.Group()
      inner.rotation.y = Math.PI / 2
      const bones = makeBones()
      inner.add(bones['arm-left'], bones['arm-right'])
      outer.add(inner)
      strikePose(bones, 'pushup', lean)
      outer.updateMatrixWorld(true)
      for (const arm of [bones['arm-left'], bones['arm-right']]) {
        // An arm hangs down its bone's -y.
        const along = new THREE.Vector3(0, -1, 0).transformDirection(arm.matrixWorld)
        expect(along.y).toBeCloseTo(-1, 6)
      }
      // (And the body really leans forward: its head end, +y, toward +x.)
      expect(new THREE.Vector3(0, 1, 0).transformDirection(inner.matrixWorld).x).toBeGreaterThan(0.7)
    }
  })

  it('opens jumping jacks evenly, from arms down to arms up', () => {
    const bones = makeBones()
    strikePose(bones, 'jacks', 0)
    for (const bone of Object.values(bones)) expect(bone.rotation.z).toBeCloseTo(0)
    strikePose(bones, 'jacks', 1)
    expect(bones['arm-left'].rotation.z).toBeGreaterThan(Math.PI / 2) // above the shoulder
    expect(bones['arm-right'].rotation.z).toBe(-bones['arm-left'].rotation.z)
    expect(bones['leg-right'].rotation.z).toBe(-bones['leg-left'].rotation.z)
  })

  it('salutes with the right hand only, up in front', () => {
    const bones = makeBones()
    strikePose(bones, 'salute')
    expect(bones['arm-right'].rotation.x).toBeLessThan(-Math.PI / 2)
    expect(bones['arm-left'].rotation.x).toBe(0)
  })
})
