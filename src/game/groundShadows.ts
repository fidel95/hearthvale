import * as THREE from 'three'
import { softTexture } from './softTexture'

// Soft dark patches on the ground under people and vehicles ("blob shadows").
//
// The sun's real shadows (lighting.ts) cost a second drawing of everything
// that casts one, every frame, and a walking person is one of the dearest
// things to draw (its bones bend every corner point). So people don't cast
// one; instead a soft round smudge sits under their feet, and an oval one
// under each vehicle (which also darkens the road right under it, where the
// sun's shadow often falls off to one side). That's what our eyes mostly use
// to see that something stands on the ground rather than floats over it.
//
// All the smudges of one kind are one InstancedMesh: a single flat square
// drawn many times, each copy with its own place, turn and size. Each frame
// the views list where their people and vehicles are (begin, add, end), and
// that's one draw call however many there are.

// A soft spot: solid in the middle, fading to nothing at the edge (tinted
// black by the material). Made once (softTexture.ts), shared by every smudge.
let softSpot: THREE.Texture | null = null
function spotTexture(): THREE.Texture {
  softSpot ??= softTexture([
    [0, 1],
    [0.45, 0.75],
    [1, 0],
  ])
  return softSpot
}

// A hair above the ground, so the smudge isn't hidden inside it.
const LIFT = 0.004

export class GroundShadows {
  private mesh: THREE.InstancedMesh
  private count = 0
  private matrix = new THREE.Matrix4()
  private turn = new THREE.Quaternion()
  private place = new THREE.Vector3()
  private size = new THREE.Vector3()
  private up = new THREE.Vector3(0, 1, 0)

  // `darkness`: how dark the middle of a smudge is (0 to 1).
  constructor(scene: THREE.Scene, capacity: number, darkness: number) {
    // A flat square lying on the ground, 1 across.
    const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    // See-through, and never hiding what's drawn after it (depthWrite off).
    const material = new THREE.MeshBasicMaterial({ map: spotTexture(), color: 0x000000, transparent: true, opacity: darkness, depthWrite: false })
    this.mesh = new THREE.InstancedMesh(square, material, capacity)
    this.mesh.count = 0
    // They move every frame, so the usual "is it on screen?" box would be
    // out of date: always draw them (they're cheap).
    this.mesh.frustumCulled = false
    // Drawn after the ground's other see-through layers (contactShadows.ts).
    this.mesh.renderOrder = 1
    this.mesh.matrixAutoUpdate = false
    scene.add(this.mesh)
  }

  // Start this frame's list.
  begin() {
    this.count = 0
  }

  // A smudge on the ground at (x, ground, z), `length` long along `heading`
  // (a turn about the up axis, like rotation.y) and `width` across.
  add(x: number, ground: number, z: number, heading: number, length: number, width: number) {
    if (this.count >= this.mesh.instanceMatrix.count) return
    this.turn.setFromAxisAngle(this.up, heading)
    this.matrix.compose(this.place.set(x, ground + LIFT, z), this.turn, this.size.set(length, 1, width))
    this.mesh.setMatrixAt(this.count++, this.matrix)
  }

  // Done listing: draw these.
  end() {
    this.mesh.count = this.count
    this.mesh.instanceMatrix.needsUpdate = true
  }

  setVisible(visible: boolean) {
    this.mesh.visible = visible
  }
}
