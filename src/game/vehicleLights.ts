import * as THREE from 'three'
import { glowTexture } from './lampGlow'
import { pointSize } from './view'

// Vehicles' lights after dark: two warm headlights with a pool of light on
// the road ahead, and two red taillights.
//
// Painted on, like the street lamps' glow (lampGlow.ts explains why: real
// lights would cost far too much). The pools are one InstancedMesh, and the
// headlights and the taillights are one set of Points each: three draw calls
// for all the traffic, and none by day. Moving things, so TrafficView lists
// where every vehicle is each frame (begin, add, end).

// What each kind of vehicle's lights look like, in its own units (vehicles
// face +x): how far forward the lamps are from its middle, how far apart
// either side, and how high.
export interface LampSpots {
  front: number
  back: number
  side: number
  height: number
  headlights?: boolean // (a trailer only has taillights)
  taillights?: boolean // (a semi's tractor's are hidden behind its trailer)
}

const HEAD = new THREE.Color('#fff2d2')
const POOL = new THREE.Color('#ffdc9e')
const TAIL = new THREE.Color('#ff3a2a')
// How wide a lamp's halo is on screen, in pixels at the closest zoom (1).
const HEAD_SIZE = 9
const TAIL_SIZE = 6
// The pool of light ahead: how long and wide (world units), how far ahead of
// the lamps its middle is, and how bright at full glow.
const BEAM = { length: 0.55, width: 0.34, ahead: 0.26, strength: 0.5 }
// A hair above the road, so the pool isn't hidden inside it.
const LIFT = 0.006

export class VehicleLights {
  private pools: THREE.InstancedMesh
  private heads: THREE.Points
  private tails: THREE.Points
  private poolMaterial: THREE.MeshBasicMaterial
  private headMaterial: THREE.PointsMaterial
  private tailMaterial: THREE.PointsMaterial
  private glow = 0
  // How wet the road is (0 to 1): on a wet road the pools shine brighter and
  // stretch further, like headlights reflected in the water.
  private wet = 0
  private count = 0 // vehicles listed this frame
  private headCount = 0
  private tailCount = 0
  private matrix = new THREE.Matrix4()
  private turn = new THREE.Quaternion()
  private at = new THREE.Vector3()
  private size = new THREE.Vector3()
  private up = new THREE.Vector3(0, 1, 0)

  constructor(scene: THREE.Scene, capacity: number) {
    // Added on top of what's under them (they only ever brighten); no haze.
    const glowy = { map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }
    this.poolMaterial = new THREE.MeshBasicMaterial({ ...glowy, color: POOL, opacity: 0 })
    this.headMaterial = new THREE.PointsMaterial({ ...glowy, color: HEAD, opacity: 0, size: HEAD_SIZE })
    this.tailMaterial = new THREE.PointsMaterial({ ...glowy, color: TAIL, opacity: 0, size: TAIL_SIZE })
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.poolMaterial, capacity)
    this.pools.count = 0
    this.pools.renderOrder = 2 // after the ground's see-through layers, like the street lamps' pools
    this.heads = this.points(capacity * 2, this.headMaterial, HEAD_SIZE)
    this.tails = this.points(capacity * 2, this.tailMaterial, TAIL_SIZE)
    for (const o of [this.pools, this.heads, this.tails]) {
      // They move every frame: always draw them (when lit) rather than test a stale box.
      o.frustumCulled = false
      o.visible = false
      scene.add(o)
    }
  }

  // Room for `count` lamps, filled in each frame.
  private points(count: number, material: THREE.PointsMaterial, size: number): THREE.Points {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setDrawRange(0, 0)
    const points = new THREE.Points(geometry, material)
    // Points are measured in pixels: grow them with the zoom, so a lamp keeps
    // its size next to its car.
    points.onBeforeRender = (renderer, _scene, camera) => {
      material.size = pointSize(renderer, camera, size, 0.5) // (half size up close, walking)
    }
    return points
  }

  // How dark it is: 0 (by day, no lights) to 1 (at night).
  setGlow(amount: number) {
    this.glow = amount
    this.poolMaterial.opacity = BEAM.strength * amount * (1 + 0.9 * this.wet)
    this.headMaterial.opacity = 0.95 * amount
    this.tailMaterial.opacity = 0.9 * amount
  }

  setWet(amount: number) {
    if (amount === this.wet) return
    this.wet = amount
    this.setGlow(this.glow)
  }

  get lit(): boolean {
    return this.glow > 0.01
  }

  // Start this frame's list.
  begin() {
    this.count = this.headCount = this.tailCount = 0
    this.pools.count = 0
  }

  // A vehicle's lights, where it is now (its position is on the road; its
  // rotation.y is the way it faces).
  add(vehicle: THREE.Object3D, spots: LampSpots) {
    if (!this.lit || this.count >= this.pools.instanceMatrix.count) return
    this.count++
    const p = vehicle.position
    const heading = vehicle.rotation.y
    // Forward (the way it faces) and across, on the ground.
    const fx = Math.cos(heading)
    const fz = -Math.sin(heading)
    const sx = -fz
    const sz = fx
    const y = p.y + spots.height
    for (const side of [-1, 1]) {
      const ox = sx * spots.side * side
      const oz = sz * spots.side * side
      if (spots.headlights !== false) this.put(this.heads, this.headCount++, p.x + fx * spots.front + ox, y, p.z + fz * spots.front + oz)
      if (spots.taillights !== false) this.put(this.tails, this.tailCount++, p.x - fx * spots.back + ox, y, p.z - fz * spots.back + oz)
    }
    if (spots.headlights !== false) {
      // (On a wet road the reflection reaches further ahead.)
      const stretch = 1 + 0.7 * this.wet
      const ahead = spots.front + BEAM.ahead * stretch
      this.turn.setFromAxisAngle(this.up, heading)
      this.matrix.compose(this.at.set(p.x + fx * ahead, p.y + LIFT, p.z + fz * ahead), this.turn, this.size.set(BEAM.length * stretch, 1, BEAM.width))
      this.pools.setMatrixAt(this.pools.count++, this.matrix)
    }
  }

  private put(points: THREE.Points, i: number, x: number, y: number, z: number) {
    const position = points.geometry.getAttribute('position') as THREE.BufferAttribute
    if (i < position.count) position.setXYZ(i, x, y, z)
  }

  // Done listing: draw these.
  end() {
    const lit = this.lit
    this.pools.instanceMatrix.needsUpdate = true
    for (const [points, n] of [[this.heads, this.headCount], [this.tails, this.tailCount]] as const) {
      points.geometry.setDrawRange(0, n)
      points.geometry.getAttribute('position').needsUpdate = true
      points.visible = lit && n > 0
    }
    this.pools.visible = lit && this.pools.count > 0
  }
}
