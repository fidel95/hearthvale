import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sizeOf, type City } from './City'
import { GRID_SIZE } from './grid'
import { hillPart, mountainPart, type Part } from './mountainShape'
import { seededRandom } from './neighborData'
import { EAST_RANGE, PEAKS, mountainHeight } from './terrain'

// Mountains: a range of snow-capped peaks beyond the edge of the world along
// the back (north and west, the far side from the usual view) and past the
// east edge, where the Highlands carry on (terrain.ts EAST_RANGE), and the
// Highlands' peaks inside it (terrain.ts). Built once; never changes, except
// that a peak standing between the camera and the town's buildings you're
// looking at turns see-through (the view can be turned to look from any
// side). A peak with nothing of yours behind it stays solid: a see-through
// mountain over empty grass just looks like a ghost. Their shapes
// come from mountainShape.ts: ridged, rough, faceted rock with snow up high
// and grass low down. (The countryside under them is LandView's.)
//
// The grassy foothills round a peak's foot lie over land you can build on, so
// they give way: a foothill that a building, a construction site or a road
// stands on is levelled (and comes back if it's torn down).

const HALF = GRID_SIZE / 2

// The colors of rock, snow and grass (mountainShape.ts's ROCK, SNOW and GREEN,
// in that order), and how far each turns white in snow mode.
const COLORS = ['#7e8c84', '#f7fbff', '#68a85c']
const SNOWED = [0.35, 0, 0.75]
const SEE_THROUGH = 0.28 // opacity of a peak in the way

// A grassy foothill: a dome in the peak's mesh, where it stands (in tiles),
// which of the mesh's points are its own, and whether it's levelled now.
interface Foothill {
  x: number
  z: number
  r: number // radius at the foot
  h: number
  start: number
  count: number
  levelled: boolean
}

interface Peak {
  foothills: Foothill[]
  groundY: Float32Array // each point's height as built, to bring a foothill back
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  kinds: Uint8Array // per point: ROCK, SNOW or GREEN
  shades: Float32Array // per point: its face a little lighter or darker (1: as it is)
  base: THREE.Vector3
  top: THREE.Vector3
  radius: number
  opacity: number
}

export class MountainView {
  private peaks: Peak[] = []

  constructor(scene: THREE.Scene, city?: City) {
    const rand = seededRandom(7)
    // The Highlands' peaks, inside the world (terrain.ts): each a main peak
    // over its rock tiles, a lower shoulder or two, and snow on the tall ones.
    for (const p of PEAKS) {
      const parts: Part[] = []
      const hills: { part: number; x: number; z: number; r: number; h: number }[] = []
      const x = p.x - HALF
      const z = p.z - HALF
      const base = p.radius + 0.4
      // The shape terrain.ts describes (mountainHeight: broad flanks, then a
      // steeper summit). Its lower half is kept to exactly that shape (the
      // cable car's top station and the tunnel stand on it), so the ridges
      // are on the summit, and its roughness is small.
      const surface = (d: number) => mountainHeight(p, d)
      parts.push(mountainPart({ x, z, height: p.height, radius: base, surface, rand, ridges: 0.16, rough: 0.1, snowline: p.height >= 8 ? 0.66 : null, treeline: 0.1, sides: 11, rings: 7, exactFoot: 0.5 }))
      // Lower shoulders, poking out of its flanks.
      const turn = rand() * Math.PI
      for (let i = 0; i < 2; i++) {
        const a = turn + i * 2.6 + rand()
        const h = p.height * (0.35 + rand() * 0.12)
        const r = p.radius * 0.6
        const d = p.radius - r * 0.6
        const surface = (dd: number) => h * Math.pow(Math.max(0, 1 - dd / r), 1.2)
        parts.push(mountainPart({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, height: h, radius: r, surface, rand, ridges: 0.12, rough: 0.12, snowline: null, treeline: 0.25, sides: 8, rings: 4 }))
      }
      // Grassy foothills round the foot.
      for (let i = 0; i < 3; i++) {
        const a = turn + i * 2.1 + rand() * 0.8
        const h = 0.9 + rand() * 0.6
        const r = 1.3 + rand() * 0.5
        const d = p.radius - 0.6
        hills.push({ part: parts.length, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r, h })
        parts.push(hillPart(x + Math.cos(a) * d, z + Math.sin(a) * d, r, h, rand))
      }
      this.add(scene, parts, new THREE.Vector3(x, 0, z), p.height, base, hills)
    }

    // Close behind the edge of the world, so they rise just past the far lots.
    const peak = (x: number, z: number) => {
      const height = 7 + rand() * 6
      const radius = height * (0.8 + rand() * 0.25)
      // Concave flanks: steep near the summit, spreading wide at the foot.
      const surface = (h: number, r: number) => (d: number) => h * Math.pow(Math.max(0, 1 - d / r), 1.4)
      const parts: Part[] = [mountainPart({ x, z, height, radius, surface: surface(height, radius), rand, ridges: 0.16, rough: 0.3, snowline: 0.5, treeline: 0.12, sides: 12, rings: 7 })]
      // Often a lower second summit beside it, so it reads as a range, not a row of cones.
      if (rand() < 0.6) {
        const a = rand() * Math.PI * 2
        const h = height * (0.5 + rand() * 0.2)
        const r = radius * 0.65
        parts.push(mountainPart({ x: x + Math.cos(a) * radius * 0.55, z: z + Math.sin(a) * radius * 0.55, height: h, radius: r, surface: surface(h, r), rand, ridges: 0.14, rough: 0.25, snowline: 0.55, treeline: 0.15, sides: 10, rings: 5 }))
      }
      // A low, rolling foothill in front.
      const hill = 1.4 + rand() * 1.4
      parts.push(hillPart(x + (rand() - 0.5) * 6, z + 4 + rand() * 2, hill * 2.2, hill, rand))
      this.add(scene, parts, new THREE.Vector3(x, 0, z), height, radius)
    }
    for (let x = -HALF - 10; x < HALF + 30; x += 6 + rand() * 4) peak(x, -HALF - 8 - rand() * 6)
    for (let z = -HALF; z < HALF - 4; z += 6 + rand() * 4) peak(-HALF - 8 - rand() * 6, z)
    // Past the east edge: placed where terrain.ts says, so the countryside's
    // trees (scenery.ts) keep off their slopes. Shaped like the back range.
    for (const p of EAST_RANGE) {
      const x = p.x - HALF
      const z = p.z - HALF
      const surface = (h: number, r: number) => (d: number) => h * Math.pow(Math.max(0, 1 - d / r), 1.4)
      const parts: Part[] = [mountainPart({ x, z, height: p.height, radius: p.radius, surface: surface(p.height, p.radius), rand, ridges: 0.16, rough: 0.3, snowline: 0.5, treeline: 0.12, sides: 12, rings: 7 })]
      // A lower second summit behind it (further east), so it reads as a range.
      const h = p.height * (0.55 + rand() * 0.15)
      const r = p.radius * 0.65
      const a = (rand() - 0.5) * 1.6
      parts.push(mountainPart({ x: x + Math.cos(a) * p.radius * 0.6, z: z + Math.sin(a) * p.radius * 0.6, height: h, radius: r, surface: surface(h, r), rand, ridges: 0.14, rough: 0.25, snowline: 0.55, treeline: 0.15, sides: 10, rings: 5 }))
      this.add(scene, parts, new THREE.Vector3(x, 0, z), p.height, p.radius)
    }
    this.setSnow(0)
    if (city) {
      // Whenever the town's buildings change (once a frame at most), and now.
      let stale = true
      city.onChange((e) => {
        if (['added', 'removed', 'moved', 'stored', 'restored'].includes(e.kind)) stale = true
      })
      this.refresh = () => {
        if (!stale) return
        stale = false
        this.clearFoothills(city)
        // Where each building stands (its middle, a little off the ground),
        // for telling which peaks hide one.
        this.buildings = [...city.all()].map((b) => {
          const size = sizeOf(b)
          return new THREE.Vector3(b.tile.x + size.x / 2 - HALF, 0.5, b.tile.z + size.z / 2 - HALF)
        })
      }
      this.refresh()
    }
  }

  private refresh: () => void = () => {}
  private buildings: THREE.Vector3[] = []

  // One mesh per peak, colored by its points, so each can turn see-through on its own.
  private add(scene: THREE.Scene, parts: Part[], base: THREE.Vector3, height: number, radius: number, hills: { part: number; x: number; z: number; r: number; h: number }[] = []) {
    // Where each part's points begin in the merged mesh, and how many there are in all.
    const starts: number[] = []
    let count = 0
    for (const part of parts) {
      starts.push(count)
      count += part.geometry.attributes.position.count
    }
    const kinds = new Uint8Array(count)
    const shades = new Float32Array(count)
    parts.forEach((part, i) => {
      kinds.set(part.kinds, starts[i])
      shades.set(part.shades, starts[i])
    })
    const foothills = hills.map((f) => ({ x: f.x, z: f.z, r: f.r, h: f.h, start: starts[f.part], count: parts[f.part].geometry.attributes.position.count, levelled: false }))
    const geometry = mergeGeometries(parts.map((part) => part.geometry))
    for (const part of parts) part.geometry.dispose()
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }))
    mesh.receiveShadow = true
    mesh.castShadow = true
    scene.add(mesh)
    const positions = geometry.attributes.position
    const groundY = new Float32Array(positions.count)
    for (let i = 0; i < positions.count; i++) groundY[i] = positions.getY(i)
    this.peaks.push({ mesh, kinds, shades, base, top: base.clone().setY(height), radius, opacity: 1, foothills, groundY })
  }

  // Level the foothills that anything stands on, and bring back the ones
  // that are clear again. A foothill's grass is only in the way where it
  // rises above about a hand's width, so that's the part that counts.
  private clearFoothills(city: City) {
    const spots = [...city.all()].map((b) => {
      const size = sizeOf(b)
      return { x: b.tile.x, z: b.tile.z, w: size.x, d: size.z }
    })
    for (const peak of this.peaks) {
      let changed = false
      for (const f of peak.foothills) {
        const reach = f.r * (1 - 0.08 / f.h)
        const covered = spots.some((s) => {
          const dx = Math.max(s.x - f.x, 0, f.x - (s.x + s.w))
          const dz = Math.max(s.z - f.z, 0, f.z - (s.z + s.d))
          return Math.hypot(dx, dz) < reach
        })
        if (covered === f.levelled) continue
        f.levelled = covered
        changed = true
        const positions = peak.mesh.geometry.attributes.position
        for (let i = f.start; i < f.start + f.count; i++) positions.setY(i, covered ? -2 : peak.groundY[i])
      }
      if (changed) peak.mesh.geometry.attributes.position.needsUpdate = true
    }
  }

  // How snowy the mountains are (0 to 1), for snow mode.
  setSnow(amount: number) {
    const white = new THREE.Color('#f4f8fb')
    const colors = COLORS.map((c, kind) => new THREE.Color(c).lerp(white, amount * SNOWED[kind]))
    for (const p of this.peaks) {
      const attribute = p.mesh.geometry.attributes.color as THREE.BufferAttribute
      p.kinds.forEach((kind, i) => {
        const shade = p.shades[i]
        attribute.setXYZ(i, colors[kind].r * shade, colors[kind].g * shade, colors[kind].b * shade)
      })
      attribute.needsUpdate = true
    }
  }

  // Every frame: fade the peaks that stand in front of the middle of the view.
  update(camera: THREE.OrthographicCamera, target: THREE.Vector3, dt: number) {
    this.refresh()
    const view = camera.matrixWorldInverse
    const middle = target.clone().applyMatrix4(view)
    // Around the middle of the screen: a third of the way out to each side.
    const margin = (camera.top - camera.bottom) / camera.zoom / 6
    const at = new THREE.Vector3()
    for (const p of this.peaks) {
      const base = at.copy(p.base).applyMatrix4(view)
      const [bx, by, bz] = [base.x, base.y, base.z]
      const topY = at.copy(p.top).applyMatrix4(view).y
      // In front of the middle (nearer the camera), not the mountain being
      // looked at itself, and covering the middle of the screen.
      const inWay =
        bz > middle.z + 1 &&
        Math.hypot(p.base.x - target.x, p.base.z - target.z) > p.radius &&
        Math.abs(bx - middle.x) < p.radius + margin &&
        middle.y > by - p.radius * 0.6 - margin &&
        middle.y < topY + margin
      const goal = inWay && this.hidesBuilding(view, bx, by, bz, topY, p.radius) ? SEE_THROUGH : 1
      if (p.opacity === goal) continue
      p.opacity = Math.abs(goal - p.opacity) < 0.01 ? goal : p.opacity + (goal - p.opacity) * Math.min(1, dt * 6)
      const material = p.mesh.material
      const clear = p.opacity < 1
      if (material.transparent !== clear) {
        material.transparent = clear
        material.depthWrite = !clear
        material.needsUpdate = true
      }
      material.opacity = p.opacity
    }
  }

  // Whether one of the town's buildings is behind this peak on screen. The
  // peak is taken as a triangle in the view: as wide as its foot at its base
  // (by, a little lower for the foot's near side), narrowing to its top
  // (topY). bx, by, bz: its base in view space (z: nearer the camera is
  // larger).
  private hidesBuilding(view: THREE.Matrix4, bx: number, by: number, bz: number, topY: number, radius: number): boolean {
    const at = new THREE.Vector3()
    for (const b of this.buildings) {
      at.copy(b).applyMatrix4(view)
      if (at.z > bz - 0.5) continue // in front of the peak, or level with it
      if (at.y < by - radius * 0.6 || at.y > topY) continue
      const up = Math.max(0, (at.y - by) / (topY - by))
      if (Math.abs(at.x - bx) < radius * (1 - up)) return true
    }
    return false
  }
}
