import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import hv from '../../assets-src/blender/hv.py?raw'
import { loadModelFile } from '../tests/modelFiles'
import { carry, FORMATION, HELICOPTER_PAINT, PUSH_UP, SOLDIER_HEIGHT } from './ArmyView'
import { CHARACTER_NAMES, HEIGHT, type Character } from './characters'
import { SEA_LEVEL } from './coast'
import { lieOnTowel, LIFT_CHAIR, SWIMMER } from './LeisureView'
import { unpackVertices } from './modelLoading'
import { ARMY_BASE, BEACH, PALETTE_GRIDS } from './models'
import { dressHead, SOLDIER_NAMES, strikePose } from './soldiers'

// The Army Base's squad and helicopter (ArmyView.ts) and the beach and ski
// people (LeisureView.ts): the numbers they're placed and posed by, checked
// against the real model files where it matters.

// A character as the game has it: unpacked, its size measured standing
// (as characters.ts measures it), and able to take up an animation's pose.
async function loadCharacter(name: string) {
  const gltf = await loadModelFile(`/public/models/people/character-${name}.glb`)
  unpackVertices(gltf.scene)
  const mixer = new THREE.AnimationMixer(gltf.scene)
  // Take up an animation's first pose (as LeisureView does: play, then a
  // step of no time).
  const pose = (clip: string) => {
    mixer.stopAllAction()
    mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, clip)!).reset().play()
    mixer.update(0)
    gltf.scene.updateMatrixWorld(true)
  }
  pose('idle')
  const standing = new THREE.Box3().setFromObject(gltf.scene, true)
  const body = gltf.scene.getObjectByName('body-mesh') as THREE.SkinnedMesh
  const head = gltf.scene.getObjectByName('head-mesh') as THREE.SkinnedMesh
  const bones: Record<string, THREE.Bone> = {}
  gltf.scene.traverse((o) => {
    if (o instanceof THREE.Bone) bones[o.name] = o
  })
  // How much the game shrinks it, to HEIGHT tall.
  const scale = HEIGHT / (standing.max.y - standing.min.y)
  return { scene: gltf.scene, body, head, bones, scale, pose }
}

// The lowest point (y) of the corners of a skinned mesh that a bone moves
// most, where they are now; for any of the bones named.
function lowest(mesh: THREE.SkinnedMesh, bones: string[]): number {
  const names = mesh.skeleton.bones.map((b) => b.name)
  const index = mesh.geometry.getAttribute('skinIndex')
  const weight = mesh.geometry.getAttribute('skinWeight')
  const point = new THREE.Vector3()
  let low = Infinity
  for (let i = 0; i < index.count; i++) {
    let most = 0
    for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, most)) most = k
    if (!bones.includes(names[index.getComponent(i, most)])) continue
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    low = Math.min(low, point.y)
  }
  return low
}

describe('the army', () => {
  it("paints the helicopter olive where the refinery's is hazard yellow and red (hv.py's palette)", () => {
    // The palette's colors in order, as hv.py lists them, 16 to a row.
    const start = hv.indexOf('COLORS = {')
    const names = [...hv.slice(start, hv.indexOf('}', start)).matchAll(/'(\w+)': '#/g)].map((m) => m[1])
    expect(names.length).toBeGreaterThan(60)
    for (const { name, swatch } of HELICOPTER_PAINT) {
      const i = names.indexOf(name)
      expect(i, name).toBeGreaterThanOrEqual(0)
      expect({ column: i % 16, row: Math.floor(i / 16) }, name).toEqual(swatch)
    }
    // The picture's grid (16 by 8), with its last row left black.
    expect(hv).toMatch(/COLS, ROWS = 16, 8/)
    expect(PALETTE_GRIDS.hearthvale.rows).toBe(8)
    expect(names.length).toBeLessThanOrEqual(16 * PALETTE_GRIDS.hearthvale.blank)
  })

  it("flies the refinery's helicopter, which is made nose to +z (its long tail to -z)", async () => {
    const gltf = await loadModelFile('/public/models/hearthvale/oil-refinery.helicopter.glb')
    unpackVertices(gltf.scene)
    const box = new THREE.Box3().setFromObject(gltf.scene, true)
    // (ArmyView turns it a quarter round, so the nose leads along +x.)
    expect(-box.min.z).toBeGreaterThan(box.max.z * 1.5)
  })

  it('stands the squad in formation on the parade ground, files a soldier apart', () => {
    const { x0, x1, z0, z1 } = ARMY_BASE.ground
    for (const x of FORMATION.ranks) expect(x).toBeGreaterThan(x0)
    for (const x of FORMATION.ranks) expect(x).toBeLessThan(x1)
    for (const z of FORMATION.files) expect(Math.abs(z)).toBeLessThan(Math.min(-z0, z1))
    // Side by side, helmets (about 0.3 wide) don't overlap.
    for (let i = 1; i < FORMATION.files.length; i++) expect(FORMATION.files[i] - FORMATION.files[i - 1]).toBeGreaterThanOrEqual(0.3)
    // Six soldiers: every one has a place.
    expect(FORMATION.ranks.length * FORMATION.files.length).toBe(6)
  })

  it('does push-ups on the toes, the helmet off the ground, without landing on the rank in front', async () => {
    for (const name of SOLDIER_NAMES) {
      const soldier = await loadCharacter(name)
      // The helmet, as soldiers.ts puts it on.
      const headBone = soldier.head.skeleton.bones.findIndex((b) => b.name === 'head')
      soldier.head.geometry = dressHead(soldier.head.geometry, headBone, soldier.head.skeleton.boneInverses[headBone])
      // ArmyView's soldier: an outer group that leans, the character inside
      // facing +x, grown to SOLDIER_HEIGHT.
      soldier.scene.scale.setScalar(soldier.scale)
      const inner = new THREE.Group()
      inner.rotation.y = Math.PI / 2
      inner.scale.setScalar(SOLDIER_HEIGHT / HEIGHT)
      inner.add(soldier.scene)
      const outer = new THREE.Group()
      outer.rotation.order = 'YZX'
      outer.add(inner)
      for (let k = 0; k < 2; k++) {
        strikePose(soldier.bones, 'pushup', PUSH_UP.lean[k])
        outer.rotation.z = -PUSH_UP.lean[k]
        outer.position.y = SOLDIER_HEIGHT * PUSH_UP.lift[k]
        outer.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(outer, true)
        // Resting on the ground (within a few millimetres): not in it, not floating.
        expect(box.min.y, `${name} lean ${PUSH_UP.lean[k]}`).toBeGreaterThan(-0.004)
        expect(box.min.y, `${name} lean ${PUSH_UP.lean[k]}`).toBeLessThan(0.01)
        // What touches is the boots (legs), not the helmet.
        expect(lowest(soldier.body, ['leg-left', 'leg-right']), name).toBeCloseTo(box.min.y, 3)
        // Laid out along +x: each rank's push-up ends before the next rank's heels.
        for (let r = 1; r < FORMATION.ranks.length; r++) {
          expect(FORMATION.ranks[r] + box.max.x, name).toBeLessThan(FORMATION.ranks[r - 1] + box.min.x)
        }
        // And the front rank's stays on the parade ground (its asphalt reaches 0.06 past it).
        expect(FORMATION.ranks[0] + box.max.x, name).toBeLessThan(ARMY_BASE.ground.x1 + 0.06)
      }
    }
  })

  it("holds the parade flag upright in the flag bearer's hand", () => {
    // A stand-in for a character: just the right arm's bone, holding what it's given.
    const arm = new THREE.Bone()
    const character = { bones: { 'arm-right': arm }, hold: (_bone: string, thing: THREE.Object3D) => arm.add(thing) } as unknown as Character
    const flag = carry(character, 'flag')
    strikePose({ 'arm-right': arm }, 'flag')
    arm.updateMatrixWorld(true)
    const pole = new THREE.Vector3(0, 1, 0).transformDirection(flag.matrixWorld)
    expect(pole.angleTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(0.2)
    // The arm itself is out in front, not hanging down.
    expect(new THREE.Vector3(0, -1, 0).transformDirection(arm.matrixWorld).z).toBeGreaterThan(0.9)
  })
})

describe('the beach and the ski slope', () => {
  it('lays sunbathers on their towels, face up, head on the pillow', () => {
    const { towel } = BEACH
    const along = new THREE.Vector3(Math.sin(towel.turn), 0, Math.cos(towel.turn))
    const across = new THREE.Vector3(along.z, 0, -along.x)
    for (const umbrella of BEACH.umbrellas) {
      // A person as made: standing on the origin, facing +z; marks at the
      // feet, the top of the head and the face.
      const person = new THREE.Object3D()
      const top = new THREE.Object3D()
      top.position.set(0, HEIGHT, 0)
      const face = new THREE.Object3D()
      face.position.set(0, HEIGHT * 0.7, HEIGHT * 0.15)
      person.add(top, face)
      lieOnTowel(person, umbrella)
      person.updateMatrixWorld(true)
      const middle = new THREE.Vector3(umbrella.x + towel.dx, 0, umbrella.z + towel.dz)
      // Where a mark is: how far along the towel from its middle (toward
      // the pillow), and how far to the side.
      const place = (o: THREE.Object3D) => {
        const p = o.getWorldPosition(new THREE.Vector3()).sub(middle)
        return { along: p.dot(along), side: p.dot(across), y: p.y + middle.y }
      }
      const feet = place(person)
      const head = place(top)
      expect(head.along).toBeCloseTo(HEIGHT / 2, 6) // the head toward the pillow end
      expect(feet.along).toBeCloseTo(-HEIGHT / 2, 6)
      expect(Math.abs(head.side)).toBeLessThan(1e-6) // down the towel's middle
      expect(HEIGHT).toBeLessThan(towel.length) // and they fit on it
      expect(head.y).toBeCloseTo(feet.y, 6) // lying flat
      expect(place(face).y).toBeGreaterThan(head.y + HEIGHT * 0.1) // face up
    }
  })

  it('sits chairlift riders on the seat, feet clear of the snow, the hanger clear of their heads', async () => {
    for (const name of CHARACTER_NAMES) {
      const rider = await loadCharacter(name)
      rider.pose('sit')
      const seat = lowest(rider.body, ['torso', 'root']) * rider.scale
      expect(Math.abs(seat - LIFT_CHAIR.seat), `${name}: sits ${seat.toFixed(3)} from its feet`).toBeLessThan(HEIGHT * 0.05)
      const feet = Math.min(lowest(rider.body, ['leg-left', 'leg-right']), lowest(rider.body, ['root'])) * rider.scale
      expect(LIFT_CHAIR.up + feet, `${name}: feet in the snow`).toBeGreaterThan(0.01)
      // The hanger rises LIFT_CHAIR.back behind them (and is H × 0.03 thick).
      const box = new THREE.Box3().setFromObject(rider.scene, true)
      expect(box.min.z * rider.scale, `${name}: the hanger goes through them`).toBeGreaterThan(-LIFT_CHAIR.back + HEIGHT * 0.015)
    }
  })

  it("floats swimmers with their shoulders just above the sea's resting height", async () => {
    for (const name of CHARACTER_NAMES) {
      const swimmer = await loadCharacter(name)
      for (const side of ['arm-left', 'arm-right']) {
        const shoulder = swimmer.bones[side].getWorldPosition(new THREE.Vector3()).y * swimmer.scale + SWIMMER.feet
        expect(shoulder, `${name} ${side}`).toBeGreaterThan(SEA_LEVEL)
        expect(shoulder, `${name} ${side}`).toBeLessThan(SEA_LEVEL + 0.03) // (the top of a wave)
      }
    }
  })
})
