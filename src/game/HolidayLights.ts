import * as THREE from 'three'
import type { City, PlacedBuilding } from './City'
import { glowTexture } from './lampGlow'
import { pointSize } from './view'

// Holiday lights: strings of colored bulbs along the roofs of homes and
// shops, in the holidays (holiday.ts says when). By day they're small
// colored dots; after dark each bulb glows, and the glows twinkle.
//
// Where do the bulbs go? Every model is a different shape, and nobody wrote
// down where its roof edge is. So we find it, the way you'd find it with a
// stick in the dark: poke straight down at a grid of spots over the
// building, and note how high up each poke hits something. That's a
// "height map". The roof is every spot that's high up (above the walls'
// lower half), and its edge is where a roof spot sits next to a spot that
// isn't roof. A bulb goes on each of those edges.
//
// Poking ("raycasting") checks every triangle of the model, so it's done
// once per kind of model, in the model's own coordinates, and the answer is
// shared by every building of that kind (`shapes`). Turning, moving or
// upgrading a building then only moves its bulbs: no poking.
//
// Like the street lamps' glow (lampGlow.ts), every bulb in town is in one
// set of Points, so the whole town's lights cost three draws: the bulbs,
// and two sets of glows that take turns to twinkle.

// The bulbs' colors: red, gold, blue, green and purple, round and round.
export const BULB_COLORS = ['#ff4040', '#ffc83a', '#4aa8ff', '#4ee06a', '#c06cff']
// How many spots across the longer side of a building we poke.
const GRID = 16
// Only spots above this share of the building's height count as roof.
export const ROOF_FROM = 0.4
// Bulbs sit this far above the roof, so they're not half sunk into it.
const LIFT = 0.025
// Sizes on screen, in pixels at the closest zoom (1), like the lamps' halos.
const BULB_SIZE = 3.5
const HALO_SIZE = 8
// Up close, walking about (WalkMode.ts), they're smaller: real bulbs.
const WALKING_SIZE = 0.22
// One twinkle (the two sets of glows swapping), in seconds.
const TWINKLE_SECONDS = 1.6

// Which buildings wear lights: homes and shops.
export function wearsLights(b: PlacedBuilding): boolean {
  return b.type.category === 'home' || b.type.category === 'business'
}

// A bulb on the edge of the roof, in height-map coordinates: `u` and `v` count
// cells across and down the map (a bulb on a cell's edge is half way between
// two cells, like 3.5), and `h` is the height of the roof there.
export interface EdgeBulb {
  u: number
  v: number
  h: number
}

// The bulbs round the edge of a roof, from a height map: heights[v][u] is
// how high the poke at cell (u, v) hit something (NaN: nothing there). A
// roof cell is one at or above `roofFrom`; each side of a roof cell that
// faces a cell that isn't roof (or the map's edge) gets a bulb.
export function edgeBulbs(heights: number[][], roofFrom: number): EdgeBulb[] {
  const isRoof = (u: number, v: number) => {
    const h = heights[v]?.[u]
    return h !== undefined && !Number.isNaN(h) && h >= roofFrom
  }
  const bulbs: EdgeBulb[] = []
  heights.forEach((row, v) =>
    row.forEach((h, u) => {
      if (!isRoof(u, v)) return
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isRoof(u + du, v + dv)) bulbs.push({ u: u + du / 2, v: v + dv / 2, h })
      }
    }),
  )
  return bulbs
}

export class HolidayLights {
  private scene: THREE.Scene
  private city: City
  // The 3D model of a building (CityView's), if it has one.
  private objectOf: (id: number) => THREE.Object3D | undefined
  // Each kind of model's bulbs, in the model's own coordinates (see above).
  private shapes = new Map<string, THREE.Vector3[]>()
  // Each building's bulbs, once worked out (and which shape they came from).
  private placed = new Map<number, { key: string; bulbs: THREE.Vector3[] }>()
  // Buildings whose model has loaded and whose bulbs are still to be worked out.
  private waiting = new Set<number>()
  private stale = true
  private on = false
  private glow = 0
  private time = 0
  // Twinkling stops with Reduce motion (Game sets it).
  still = false

  private bulbs: THREE.Points
  private halos: [THREE.Points, THREE.Points]
  private bulbMaterial: THREE.PointsMaterial
  private haloMaterials: [THREE.PointsMaterial, THREE.PointsMaterial]

  constructor(scene: THREE.Scene, city: City, objectOf: (id: number) => THREE.Object3D | undefined) {
    this.scene = scene
    this.city = city
    this.objectOf = objectOf
    // The bulbs: small round dots in their own colors (vertexColors), the
    // same in any light. The soft glow picture gives them round edges.
    this.bulbMaterial = new THREE.PointsMaterial({ size: BULB_SIZE, vertexColors: true, map: glowTexture(), alphaTest: 0.35, fog: false })
    // The glows: added on top of whatever is behind them (additive blending,
    // like light), so they only ever brighten. Two materials, so the two
    // halves of the bulbs can take turns.
    const glowMaterial = () =>
      new THREE.PointsMaterial({ size: HALO_SIZE, vertexColors: true, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })
    this.haloMaterials = [glowMaterial(), glowMaterial()]
    this.bulbs = this.makePoints(this.bulbMaterial, BULB_SIZE)
    this.halos = [this.makePoints(this.haloMaterials[0], HALO_SIZE), this.makePoints(this.haloMaterials[1], HALO_SIZE)]
    // Buildings coming and going, turning and moving: put the bulbs where they are now.
    city.onChange((e) => {
      if (['added', 'restored', 'finished', 'upgraded', 'moved', 'removed', 'stored', 'damaged', 'repaired'].includes(e.kind)) this.stale = true
    })
  }

  // Turn the lights on (the holidays) or off.
  setOn(on: boolean) {
    if (on === this.on) return
    this.on = on
    this.stale = true
  }

  // How dark it is: 0 (day) to 1 (night), from the time of day (timeOfDay.ts).
  setGlow(amount: number) {
    this.glow = amount
  }

  // A building's model has loaded, been replaced, or been shown or hidden
  // (CityView tells us): its bulbs need working out, or moving.
  modelChanged(id: number) {
    this.placed.delete(id)
    this.waiting.add(id)
    this.stale = true
  }

  // Called every frame: work out at most one new kind of roof (poking is
  // slow, so a big town lights up over a few frames rather than freezing
  // for one), put the bulbs where they belong, and twinkle.
  update(dt: number) {
    for (const p of [this.bulbs, ...this.halos]) p.visible = this.on
    if (!this.on) return
    this.time += dt
    let measured = false
    for (const id of this.waiting) {
      const b = this.city.get(id)
      const obj = this.objectOf(id)
      this.waiting.delete(id)
      if (!b || !obj || !wearsLights(b)) continue
      const key = shapeKey(b, obj)
      // A kind of roof not measured yet: only one a frame.
      if (!this.shapes.has(key)) {
        if (measured) {
          this.waiting.add(id) // next frame
          break
        }
        measured = true
        this.shapes.set(key, measureRoof(obj))
      }
      this.placed.set(id, { key, bulbs: this.shapes.get(key)! })
      this.stale = true
    }
    if (this.stale) this.rebuild()
    // Twinkle: one half of the glows brightens as the other dims.
    const swap = this.still ? 0.5 : 0.5 + 0.5 * Math.sin((this.time / TWINKLE_SECONDS) * Math.PI * 2)
    this.haloMaterials[0].opacity = this.glow * (0.45 + 0.55 * swap)
    this.haloMaterials[1].opacity = this.glow * (0.45 + 0.55 * (1 - swap))
    for (const halo of this.halos) halo.visible = this.glow > 0.01 && halo.geometry.getAttribute('position')?.count > 0
  }

  // Gather every lit building's bulbs, placed where the building stands.
  private rebuild() {
    this.stale = false
    const positions: number[][] = [[], []]
    const colors: number[][] = [[], []]
    const color = new THREE.Color()
    const matrix = new THREE.Matrix4()
    const at = new THREE.Vector3()
    let n = 0
    for (const b of this.city.all()) {
      const lights = this.placed.get(b.id)
      const obj = this.objectOf(b.id)
      if (!lights || !obj?.visible || !this.city.isBuilt(b) || !wearsLights(b)) continue
      // Where the building stands at rest: not part way through springing
      // into place or bouncing (CityView animates its size for a moment).
      const scale = obj.userData.baseScale ?? 1
      matrix.compose(obj.position, obj.quaternion, at.set(scale, scale, scale))
      for (const bulb of lights.bulbs) {
        at.copy(bulb).applyMatrix4(matrix)
        // Odd and even bulbs in different sets of glows, so neighbors twinkle in turn.
        const half = n % 2
        positions[half].push(at.x, at.y, at.z)
        color.set(BULB_COLORS[n % BULB_COLORS.length])
        colors[half].push(color.r, color.g, color.b)
        n++
      }
    }
    const geometry = (p: number[], c: number[]) =>
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    // Every bulb, for the dots...
    this.replace(this.bulbs, geometry([...positions[0], ...positions[1]], [...colors[0], ...colors[1]]))
    // ...and each half, for its glows.
    this.halos.forEach((halo, i) => this.replace(halo, geometry(positions[i], colors[i])))
  }

  private replace(points: THREE.Points, geometry: THREE.BufferGeometry) {
    points.geometry.dispose()
    points.geometry = geometry
  }

  private makePoints(material: THREE.PointsMaterial, size: number): THREE.Points {
    const points = new THREE.Points(new THREE.BufferGeometry(), material)
    // Points are measured in pixels, so grow them with the zoom just before
    // drawing: then they keep the same size in the world as you zoom.
    points.onBeforeRender = (renderer, _scene, camera) => {
      material.size = pointSize(renderer, camera, size, WALKING_SIZE)
    }
    // Their bounds would be worked out once; they're everywhere, so draw them always.
    points.frustumCulled = false
    points.visible = false
    this.scene.add(points)
    return points
  }
}

// What a building's model is: its kind, and the shapes it's made of (the
// same shapes are shared by every copy of a model, so the same names mean the
// same model; a new look from the Design Studio has different ones).
function shapeKey(b: PlacedBuilding, obj: THREE.Object3D): string {
  const parts: string[] = [b.type.id]
  obj.traverse((o) => o instanceof THREE.Mesh && parts.push(o.geometry.uuid))
  return parts.join(':')
}

// Find the edge of a model's roof by poking down at a grid of spots (see
// the top of this file). Returns the bulbs in the model's own coordinates.
function measureRoof(obj: THREE.Object3D): THREE.Vector3[] {
  obj.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  obj.traverse((o) => {
    // Only the building itself: not a rocket that flies off, a jetty out
    // over the sea, or a hidden part.
    if (o instanceof THREE.Mesh && !o.userData.flies && !o.userData.offshore && visibleAll(o)) meshes.push(o)
  })
  const box = new THREE.Box3()
  for (const m of meshes) box.expandByObject(m)
  if (box.isEmpty()) return []
  const size = box.getSize(new THREE.Vector3())
  const step = Math.max(size.x, size.z) / GRID
  const across = Math.max(1, Math.round(size.x / step))
  const down = Math.max(1, Math.round(size.z / step))
  const ray = new THREE.Raycaster()
  const below = new THREE.Vector3(0, -1, 0)
  const from = new THREE.Vector3()
  // The height map: poke down through the middle of each cell.
  const heights: number[][] = []
  for (let v = 0; v < down; v++) {
    const row: number[] = []
    for (let u = 0; u < across; u++) {
      from.set(box.min.x + ((u + 0.5) * size.x) / across, box.max.y + 1, box.min.z + ((v + 0.5) * size.z) / down)
      ray.set(from, below)
      const hit = ray.intersectObjects(meshes, false)[0]
      row.push(hit ? hit.point.y : NaN)
    }
    heights.push(row)
  }
  // From height-map cells back to the world, then into the model's own coordinates.
  const inverse = obj.matrixWorld.clone().invert()
  return edgeBulbs(heights, box.min.y + size.y * ROOF_FROM).map(({ u, v, h }) =>
    new THREE.Vector3(box.min.x + ((u + 0.5) * size.x) / across, h + LIFT, box.min.z + ((v + 0.5) * size.z) / down).applyMatrix4(inverse),
  )
}

function visibleAll(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false
  return true
}
