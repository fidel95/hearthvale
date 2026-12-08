import * as THREE from 'three'

// Street lamps at night: a pool of warm light on the road under each lamp,
// and a soft halo round its head.
//
// Real lights would be far too slow: the graphics card works out every light
// for every pixel on screen, so a few hundred lamps would make every frame
// hundreds of times the work. So these are painted on: see-through pictures
// of a soft glow, "added" on top of whatever is under them (additive
// blending: they only ever brighten, like light does). All the pools are one
// InstancedMesh and all the halos are one set of Points: two draw calls for
// every lamp in town, whatever their number.

// Where a lamp's head is (x, y, z), and the height of the road under it.
export interface Lamp {
  x: number
  y: number
  z: number
  ground: number
}

// Warm lamplight.
const LIGHT = new THREE.Color('#ffcf8a')
// How far the pool of light reaches from under the lamp, in tiles.
const POOL_RADIUS = 0.6
// How bright the pool is at its middle at full glow (0 to 1).
const POOL_STRENGTH = 0.35
// How wide a halo is on screen, in pixels at the closest zoom (1).
const HALO_SIZE = 18
// A hair above the road's top, so the pool isn't hidden inside it.
const POOL_LIFT = 0.012

// A soft round glow: white in the middle, fading to nothing at the edge.
// Drawn once on a small canvas and shared by the pools and the halos.
let softGlow: THREE.Texture | null = null
function glowTexture(): THREE.Texture {
  if (softGlow) return softGlow
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  softGlow = new THREE.CanvasTexture(canvas)
  return softGlow
}

export class LampGlow {
  private scene: THREE.Scene
  private pools: THREE.InstancedMesh
  private halos: THREE.Points
  private poolMaterial: THREE.MeshBasicMaterial
  private haloMaterial: THREE.PointsMaterial
  private poolShape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  private glow = 0

  constructor(scene: THREE.Scene) {
    this.scene = scene
    // Additive blending adds this color on top; depthWrite off, so a glow
    // never hides what's drawn after it. No haze (fog): fog would tint the
    // glow toward the sky color, and added on top that would lighten the ground.
    const glowy = { map: glowTexture(), color: LIGHT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }
    this.poolMaterial = new THREE.MeshBasicMaterial({ ...glowy, opacity: 0 })
    this.haloMaterial = new THREE.PointsMaterial({ ...glowy, opacity: 0, size: HALO_SIZE })
    this.pools = this.makePools(0)
    this.halos = new THREE.Points(new THREE.BufferGeometry(), this.haloMaterial)
    // The halos keep the same size in the world as you zoom: Points are
    // measured in pixels, so grow them with the zoom just before drawing.
    this.halos.onBeforeRender = (_renderer, _scene, camera) => {
      this.haloMaterial.size = HALO_SIZE * ((camera as THREE.OrthographicCamera).zoom ?? 1)
    }
    this.halos.frustumCulled = false
    this.halos.visible = false
    scene.add(this.halos)
  }

  // Put a glow at each of these lamps (called when the roads change).
  rebuild(lamps: Lamp[]) {
    // An InstancedMesh can't grow, so more lamps need a new one.
    if (lamps.length > this.pools.instanceMatrix.count) {
      this.pools.removeFromParent()
      this.pools.dispose()
      this.pools = this.makePools(Math.ceil(lamps.length * 1.5))
    }
    const matrix = new THREE.Matrix4()
    lamps.forEach((lamp, i) => {
      matrix.makeScale(POOL_RADIUS * 2, 1, POOL_RADIUS * 2).setPosition(lamp.x, lamp.ground + POOL_LIFT, lamp.z)
      this.pools.setMatrixAt(i, matrix)
    })
    this.pools.count = lamps.length
    this.pools.instanceMatrix.needsUpdate = true
    // The halos: one point at each lamp's head.
    this.halos.geometry.dispose()
    this.halos.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.x, l.y, l.z]), 3))
    this.show()
  }

  // How lit the lamps are: 0 (by day) to 1 (at night).
  setGlow(amount: number) {
    if (amount === this.glow) return
    this.glow = amount
    this.show()
  }

  private show() {
    this.poolMaterial.opacity = POOL_STRENGTH * this.glow
    this.haloMaterial.opacity = 0.8 * this.glow
    // Nothing to draw by day: skip them altogether.
    this.pools.visible = this.halos.visible = this.glow > 0.01 && this.pools.count > 0
  }

  private makePools(capacity: number): THREE.InstancedMesh {
    const pools = new THREE.InstancedMesh(this.poolShape, this.poolMaterial, Math.max(1, capacity))
    pools.count = 0
    pools.visible = false
    // Drawn after the ground's see-through layers (like the contact shadows).
    pools.renderOrder = 2
    // Its bounds would be worked out from the first lamps only; draw it always.
    pools.frustumCulled = false
    this.scene.add(pools)
    return pools
  }
}
