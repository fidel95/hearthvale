import * as THREE from 'three'
import { sizeOf, type City, type PlacedBuilding } from './City'
import { cropState } from './crops'
import { footprintCenter, GRID_SIZE } from './grid'
import { isTrack, isPlot } from './buildings'
import { AIM, type Aim } from './frontierModels'
import { nearestPeak } from './terrain'
import { createBuildingObject, createConstructionSite, createCropObject, cropLookFor, disposeBuildingObject, disposeCropObject } from './models'
import { castsContactShadow, ContactShadows, type Base } from './contactShadows'

const POP_MS = 350
const POP_FROM = 0.3 // starting size, as a share of full size

// Keeps the 3D scene in sync with the City. It only reacts to City events;
// it never decides anything about the game itself.
export class CityView {
  private objects = new Map<number, THREE.Object3D>()
  private tops = new Map<number, number>() // cached results of topOf
  // Farm plots: the crop model on each one, and which look it was built for.
  private crops = new Map<number, { key: string; object: THREE.Object3D }>()
  private scene: THREE.Scene
  private city: City
  // Buildings springing into place: when it started (performance.now) and the size to settle at.
  private pops = new Map<number, { start: number; scale: number }>()
  // Set once the saved town has loaded (so loading doesn't pop every building)
  // and turned off by Reduce motion.
  popIn = false
  // Buildings giving a happy squash-and-stretch when collected from.
  private bounces = new Map<number, number>()
  // Cranes swinging round on construction sites.
  private cranes = new Map<number, THREE.Object3D>()
  // Bulldozers working on construction sites.
  private dozers = new Map<number, THREE.Object3D>()
  // Other moving parts (the Coal Mine's and Landfill's machines): each has
  // userData.animate(seconds), called every frame.
  private animated = new Map<number, ((seconds: number) => void)[]>()
  // The soft shade round each building's foot, and whether it needs redrawing
  // (it's redrawn at most once a frame, however many buildings changed).
  private shadows: ContactShadows
  private shadowsStale = true
  // Each model's outline on the ground (for its shade), measured once it's loaded.
  private bases = new Map<number, Base>()

  constructor(scene: THREE.Scene, city: City) {
    this.scene = scene
    this.city = city
    this.shadows = new ContactShadows(scene)
    city.onChange((event) => {
      if (['added', 'restored', 'finished', 'upgraded', 'moved', 'removed', 'stored'].includes(event.kind)) this.shadowsStale = true
      switch (event.kind) {
        case 'added':
        case 'restored':
          this.create(event.building, true)
          break
        case 'finished': // the construction site becomes the real building
        case 'upgraded': // it grows a little
          this.destroy(event.building.id)
          this.create(event.building, true)
          break
        case 'moved':
        case 'damaged': // knocked a little crooked until it's repaired
        case 'repaired':
          this.position(event.building)
          break
        case 'removed':
        case 'stored':
          this.destroy(event.building.id)
          break
      }
    })
  }

  // Called every frame. Crops change look as they grow, ripen and wither,
  // which depends only on the time, so we check each plot's look and rebuild
  // its crop model only when the look actually changes (a few times per crop).
  // lifeTime: seconds of town life (Game's PACE), for the machines at work.
  update(now: number, lifeTime: number) {
    if (this.shadowsStale) {
      this.shadowsStale = false
      const bases: Base[] = []
      for (const b of this.city.all()) {
        const base = castsContactShadow(b) && this.baseOf(b.id)
        if (base) bases.push(base)
      }
      this.shadows.rebuild(bases)
    }
    this.animatePops()
    this.animateBounces()
    for (const jib of this.cranes.values()) jib.rotation.y = Math.sin(lifeTime / 2.6 + jib.id) * 1.4
    // Back and forth across the site, turning at each end (the model faces +z).
    for (const dozer of this.dozers.values()) {
      const t = lifeTime * 0.6 + dozer.id
      dozer.position.x = Math.sin(t) * dozer.userData.range
      // Swinging round as it slows at each end, rather than flipping.
      dozer.rotation.y = (Math.PI / 2) * Math.max(-1, Math.min(1, Math.cos(t) * 4))
    }
    for (const [id, parts] of this.animated) for (const animate of parts) animate(lifeTime + id * 1.7)
    for (const b of this.city.all()) {
      if (!isPlot(b.type)) continue
      const state = cropState(b.crop, now)
      if (state.stage === 'empty') {
        this.removeCrop(b.id)
        continue
      }
      const look = cropLookFor(state)
      const key = `${state.crop.id}:${look}`
      if (this.crops.get(b.id)?.key === key) continue

      this.removeCrop(b.id)
      const object = createCropObject(state.crop, look, sizeOf(b))
      // A child of the plot, so it moves (and hides) with it.
      this.objects.get(b.id)!.add(object)
      this.crops.set(b.id, { key, object })
    }
  }

  // Used to hide a building while it's being carried during a move.
  setVisible(id: number, visible: boolean) {
    const obj = this.objects.get(id)
    if (obj) obj.visible = visible
    this.shadowsStale = true
  }

  isVisible(id: number): boolean {
    return this.objects.get(id)?.visible ?? false
  }

  // The building a ray hits first (a tap on a tall building's upper floors
  // lands on the ground behind it, so taps check the buildings themselves).
  hit(ray: THREE.Raycaster): { id: number; distance: number } | null {
    let best: { id: number; distance: number } | null = null
    for (const [id, obj] of this.objects) {
      if (!obj.visible) continue
      const first = ray.intersectObject(obj, true).find((h) => shown(h.object))
      if (first && (!best || first.distance < best.distance)) best = { id, distance: first.distance }
    }
    return best
  }

  // Height of the building's top, for placing labels above it. Measuring
  // means walking every mesh, so we remember the answer once the model has
  // loaded. Until then we guess a typical height.
  topOf(id: number): number {
    const cached = this.tops.get(id)
    if (cached !== undefined) return cached
    const obj = this.objects.get(id)
    const box = obj ? measure(obj) : null
    if (!box || box.isEmpty()) return 1.2
    this.tops.set(id, box.max.y)
    return box.max.y
  }

  // The ground a building's model covers, from above, for its contact shadow.
  // Measured from the model itself (a cottage is narrower than its lot), and
  // remembered. null for a building being carried (hidden while it's moved),
  // which leaves no shade behind.
  private baseOf(id: number): Base | null {
    const obj = this.objects.get(id)
    if (!obj?.visible) return null
    const known = this.bases.get(id)
    if (known) return known
    const box = measure(obj)
    if (box.isEmpty()) return null
    // While it springs into place it's smaller than it will be: measure what
    // it will be (it grows from its middle, at obj.position).
    const growth = obj.scale.x / (obj.userData.baseScale ?? 1)
    const center = box.getCenter(new THREE.Vector3()).sub(obj.position).divideScalar(growth).add(obj.position)
    const size = box.getSize(new THREE.Vector3()).divideScalar(growth)
    const base = { x: center.x, z: center.z, w: size.x, d: size.z }
    this.bases.set(id, base)
    return base
  }

  private create(b: PlacedBuilding, pop = false) {
    // Roads and track are drawn together by RoadView and RailView; here they only get an empty placeholder.
    const obj =
      isTrack(b.type) ? new THREE.Group() : b.construction ? createConstructionSite(b.type) : createBuildingObject(b.type, undefined, b.id)
    // Upgraded buildings stand a little taller: 8% per level.
    const scale = 1 + 0.08 * (b.level - 1)
    obj.scale.setScalar(scale)
    obj.userData.baseScale = scale
    if (pop && this.popIn && !isTrack(b.type)) {
      this.pops.set(b.id, { start: performance.now(), scale })
      obj.scale.setScalar(scale * POP_FROM)
    }
    this.objects.set(b.id, obj)
    const jib = obj.getObjectByName('crane-jib')
    if (jib) this.cranes.set(b.id, jib)
    const dozer = obj.getObjectByName('site-dozer')
    if (dozer) this.dozers.set(b.id, dozer)
    // Its moving parts; again once a model has loaded (a ride's wheel or
    // train arrives with its body), unless it's been replaced by then.
    const collect = () => {
      if (this.objects.get(b.id) !== obj) return
      const parts: ((seconds: number) => void)[] = []
      obj.traverse((o) => o.userData.animate && parts.push(o.userData.animate))
      if (parts.length) this.animated.set(b.id, parts)
      else this.animated.delete(b.id)
    }
    collect()
    if (obj.userData.ready instanceof Promise) {
      obj.userData.ready.then(collect)
      // The real model has replaced the placeholder: measure it again for its shade.
      obj.userData.ready.then(() => {
        this.bases.delete(b.id)
        this.shadowsStale = true
      })
    }
    this.scene.add(obj)
    this.position(b)
  }

  // A quick spring: grow past full size a little, then settle ("ease out back").
  private animatePops() {
    const now = performance.now()
    for (const [id, pop] of this.pops) {
      const obj = this.objects.get(id)
      const t = Math.min(1, (now - pop.start) / POP_MS)
      if (!obj || t >= 1) {
        obj?.scale.setScalar(pop.scale)
        this.pops.delete(id)
        continue
      }
      const s = 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2 + 1 // 0 → overshoots ~10% → 1
      obj.scale.setScalar(pop.scale * (POP_FROM + (1 - POP_FROM) * s))
    }
  }

  // A quick squash and spring back up, as if the building's pleased.
  bounce(id: number) {
    if (this.popIn && !this.pops.has(id)) this.bounces.set(id, performance.now())
  }

  private animateBounces() {
    const now = performance.now()
    for (const [id, start] of this.bounces) {
      const obj = this.objects.get(id)
      const t = (now - start) / 420
      const base = obj?.userData.baseScale ?? 1
      if (!obj || t >= 1) {
        obj?.scale.setScalar(base)
        this.bounces.delete(id)
        continue
      }
      const squash = Math.sin(t * Math.PI * 2) * 0.14 * (1 - t)
      obj.scale.set(base * (1 + squash * 0.5), base * (1 - squash), base * (1 + squash * 0.5))
    }
  }

  private destroy(id: number) {
    this.pops.delete(id)
    this.bounces.delete(id)
    this.cranes.delete(id)
    this.dozers.delete(id)
    this.animated.delete(id)
    const obj = this.objects.get(id)
    if (obj) {
      this.scene.remove(obj)
      disposeBuildingObject(obj)
    }
    this.objects.delete(id)
    this.tops.delete(id)
    this.bases.delete(id)
    this.removeCrop(id)
  }

  private removeCrop(id: number) {
    const crop = this.crops.get(id)
    if (!crop) return
    crop.object.removeFromParent()
    disposeCropObject(crop.object)
    this.crops.delete(id)
  }

  private position(b: PlacedBuilding) {
    const obj = this.objects.get(b.id)!
    this.bases.delete(b.id) // its shade is measured again where it now stands
    obj.position.copy(footprintCenter(b.tile, sizeOf(b)))
    // A quarter turn each; the model is centered, so turning it in place fits the turned footprint.
    obj.rotation.y = (-b.rotation * Math.PI) / 2
    obj.rotation.z = b.damaged ? 0.07 : 0
    // Highland buildings turn their working part to face the nearest peak (frontierModels.ts).
    const aim = obj.getObjectByName(AIM)
    if (aim) {
      const center = footprintCenter(b.tile, sizeOf(b)).add(new THREE.Vector3(GRID_SIZE / 2, 0, GRID_SIZE / 2))
      const peak = nearestPeak(center.x, center.z)
      const dx = peak.x - center.x
      const dz = peak.z - center.z
      aim.rotation.y = Math.atan2(-dz, dx) - obj.rotation.y
      ;(aim.userData.aim as Aim | undefined)?.(Math.hypot(dx, dz), peak)
    }
  }
}

// The box round a model, leaving out anything that flies off (the Spaceport's
// rocket) and anything standing out over the sea (a pier's jetty: kit.ts offshore).
function measure(obj: THREE.Object3D): THREE.Box3 {
  const flying: [THREE.Object3D, THREE.Object3D][] = []
  obj.traverse((o) => (o.userData.flies || o.userData.offshore) && o.parent && flying.push([o, o.parent]))
  for (const [o] of flying) o.removeFromParent()
  const box = new THREE.Box3().setFromObject(obj)
  for (const [o, parent] of flying) parent.add(o)
  return box
}

// Whether an object and everything it sits in are visible.
export function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false
  return true
}
