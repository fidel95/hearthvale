import * as THREE from 'three'
import { dustWithSnow } from './snowCover'
import { sizeOf, type City, type PlacedBuilding } from './City'
import { cropState } from './crops'
import { footprintCenter, GRID_SIZE } from './grid'
import { isTrack, isPlot } from './buildings'
import { AIM, type Aim } from './frontierModels'
import { nearestPeak } from './terrain'
import { createBuildingObject, createConstructionSite, createCropObject, cropLookFor, disposeBuildingObject, disposeCropObject } from './models'
import { castsContactShadow, ContactShadows, type Base } from './contactShadows'
import { CHIMNEY } from './chimneys'
import { easeOutBack, leaveScale, sproutScale } from './motion'

const POP_MS = 350
const POP_FROM = 0.3 // starting size, as a share of full size
// A removed building shrinks away quicker than a new one pops in: going
// should never keep you waiting. It's taken away at 30% of its size.
const LEAVE_MS = 200
const LEAVE_TO = 0.3
// Crops spring up when they're planted (from 60% of their height) and when
// they grow into their next look (from 80%), instead of swapping in a blink.
const SPROUT_MS = 300
const SPROUT_FROM_SEED = 0.6
const SPROUT_FROM_STAGE = 0.8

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
  private bounces = new Map<number, { start: number; size: number }>()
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
  // Each building's chimney markers (chimneys.ts), found once its model has
  // loaded, for AmbientView's smoke. Buildings without chimneys aren't here.
  private chimneys = new Map<number, THREE.Object3D[]>()
  // Crops springing up: when it started (performance.now) and the height it started from.
  private sprouting = new Map<number, { start: number; from: number }>()
  // Plots this view has looked at before. A crop that's already growing when
  // the town opens just appears; only crops planted or growing while you
  // watch spring up.
  private plotsSeen = new Set<number>()
  // Buildings shrinking away after being removed or stored: the object,
  // when it started, and its size then. They're out of the town already
  // (no taps, no shade, no smoke); only their look lingers a moment.
  private leaving: { obj: THREE.Object3D; start: number; scale: THREE.Vector3 }[] = []
  // Called when a building's model loads, is replaced, goes, or is shown or
  // hidden: for the holiday lights on its roof (HolidayLights.ts).
  onModelChanged: ((id: number) => void) | null = null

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
          // It shrinks away (unless motion is reduced, or the town is still loading).
          if (this.popIn && !isTrack(event.building.type)) this.leave(event.building.id)
          else this.destroy(event.building.id)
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
    this.animateLeaving()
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
      // Was this plot here last time we looked? (Not on the first frame after the town opens.)
      const seen = this.plotsSeen.has(b.id)
      this.plotsSeen.add(b.id)
      const state = cropState(b.crop, now)
      if (state.stage === 'empty') {
        this.removeCrop(b.id)
        continue
      }
      const look = cropLookFor(state)
      const key = `${state.crop.id}:${look}`
      if (this.crops.get(b.id)?.key === key) continue

      // A crop there already means it's growing into its next look; none means it was just planted.
      const growing = this.crops.has(b.id)
      this.removeCrop(b.id)
      const object = createCropObject(state.crop, look, sizeOf(b))
      object.userData.crop = true // (so a plot shrinking away can free it: animateLeaving)
      // A child of the plot, so it moves (and hides) with it.
      this.objects.get(b.id)!.add(object)
      this.crops.set(b.id, { key, object })
      if (this.popIn && seen) this.sprouting.set(b.id, { start: performance.now(), from: growing ? SPROUT_FROM_STAGE : SPROUT_FROM_SEED })
    }
    // After the crops above, so a crop that's just appeared starts small this very frame.
    this.animateSprouts()
  }

  // The chimney markers of a building (chimneys.ts): none until its model
  // has loaded, or if it has no chimneys.
  chimneysOf(id: number): readonly THREE.Object3D[] {
    return this.chimneys.get(id) ?? []
  }

  // The buildings that have chimneys (their ids).
  withChimneys(): Iterable<number> {
    return this.chimneys.keys()
  }

  // A building's 3D model, if it has one.
  objectOf(id: number): THREE.Object3D | undefined {
    return this.objects.get(id)
  }

  // Used to hide a building while it's being carried during a move.
  setVisible(id: number, visible: boolean) {
    const obj = this.objects.get(id)
    if (obj) obj.visible = visible
    this.shadowsStale = true
    this.onModelChanged?.(id)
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
      isTrack(b.type) ? new THREE.Group() : b.construction ? createConstructionSite(b.type) : createBuildingObject(b.type, undefined, b.id, b.level)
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
      // And where its chimneys are, if it has any (they come with the model).
      const chimneys: THREE.Object3D[] = []
      obj.traverse((o) => o.name === CHIMNEY && chimneys.push(o))
      if (chimneys.length) this.chimneys.set(b.id, chimneys)
      else this.chimneys.delete(b.id)
      // Let winter snow settle on its roof and lawns (snowCover.ts).
      dustWithSnow(obj)
    }
    collect()
    if (obj.userData.ready instanceof Promise) {
      obj.userData.ready.then(collect)
      // The real model has replaced the placeholder: measure it again for its shade.
      obj.userData.ready.then(() => {
        this.bases.delete(b.id)
        this.shadowsStale = true
        if (this.objects.get(b.id) === obj) this.onModelChanged?.(b.id)
      })
    } else {
      this.onModelChanged?.(b.id)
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
      const s = easeOutBack(t) // 0 → overshoots ~10% → 1
      obj.scale.setScalar(pop.scale * (POP_FROM + (1 - POP_FROM) * s))
    }
  }

  // Crops springing up: they shoot up to a little past their full height
  // and settle, and fill out a little sideways as they go.
  private animateSprouts() {
    const now = performance.now()
    for (const [id, sprout] of this.sprouting) {
      const crop = this.crops.get(id)?.object
      const t = Math.min(1, (now - sprout.start) / SPROUT_MS)
      if (!crop || t >= 1) {
        crop?.scale.set(1, 1, 1)
        this.sprouting.delete(id)
        continue
      }
      const height = sproutScale(t, sprout.from)
      // Sideways only a third as much: the plants stay on their spots in the rows.
      const width = 1 + (height - 1) / 3
      crop.scale.set(width, height, width)
    }
  }

  // Take a removed building out of the town now, but let its look shrink
  // away for a moment (animateLeaving) before it's gone.
  private leave(id: number) {
    const obj = this.objects.get(id)
    if (obj) {
      // Out of `objects` first, so destroy() below forgets everything about
      // the building but leaves its look on the scene.
      this.objects.delete(id)
      // Its crop goes with it (animateLeaving frees it at the end).
      this.crops.delete(id)
      this.leaving.push({ obj, start: performance.now(), scale: obj.scale.clone() })
    }
    this.destroy(id)
  }

  private animateLeaving() {
    if (!this.leaving.length) return
    const now = performance.now()
    this.leaving = this.leaving.filter((l) => {
      const t = (now - l.start) / LEAVE_MS
      if (t < 1) {
        l.obj.scale.copy(l.scale).multiplyScalar(leaveScale(t, LEAVE_TO))
        return true
      }
      // Gone: off the scene, and free what it owned (and its crop, if it was a plot).
      this.scene.remove(l.obj)
      disposeBuildingObject(l.obj)
      l.obj.traverse((o) => o.userData.crop && disposeCropObject(o))
      return false
    })
  }

  // A quick squash and spring back up, as if the building's pleased.
  bounce(id: number) {
    if (this.popIn && !this.pops.has(id)) this.bounces.set(id, { start: performance.now(), size: 1 })
  }

  // A small hop, to say "something's ready here" (IncomeView, while a
  // building has coins or goods waiting). Never cuts short a real bounce.
  nudge(id: number) {
    if (this.popIn && !this.pops.has(id) && !this.bounces.has(id)) this.bounces.set(id, { start: performance.now(), size: 0.35 })
  }

  private animateBounces() {
    const now = performance.now()
    for (const [id, { start, size }] of this.bounces) {
      const obj = this.objects.get(id)
      const t = (now - start) / 420
      const base = obj?.userData.baseScale ?? 1
      if (!obj || t >= 1) {
        obj?.scale.setScalar(base)
        this.bounces.delete(id)
        continue
      }
      const squash = Math.sin(t * Math.PI * 2) * 0.14 * size * (1 - t)
      obj.scale.set(base * (1 + squash * 0.5), base * (1 - squash), base * (1 + squash * 0.5))
    }
  }

  private destroy(id: number) {
    this.pops.delete(id)
    this.bounces.delete(id)
    this.cranes.delete(id)
    this.dozers.delete(id)
    this.animated.delete(id)
    this.chimneys.delete(id)
    this.sprouting.delete(id)
    this.plotsSeen.delete(id)
    const obj = this.objects.get(id)
    if (obj) {
      this.scene.remove(obj)
      disposeBuildingObject(obj)
    }
    this.objects.delete(id)
    this.tops.delete(id)
    this.bases.delete(id)
    this.removeCrop(id)
    this.onModelChanged?.(id)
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
