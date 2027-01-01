import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { FAR_ZOOM, type CameraController } from './CameraController'
import { City, sizeOf, type PlacedBuilding } from './City'
import { CityView } from './CityView'
import { CROPS_BY_ID, cropState } from './crops'
import { footprintCenter, middleOfLots, worldToTile } from './grid'
import { townBox, type GroundBox } from './viewFit'
import { LandView } from './LandView'
import { TownLights } from './lighting'
import type { Look } from './timeOfDay'
import { isSharedGeometry } from './models'
import { HELP_REWARD, dayKey, planTown, type Neighbor } from './neighborData'
import type { Neighbors } from './Neighbors'
import { PeopleView } from './PeopleView'
import { RoadView } from './RoadView'
import { withIcons } from '../ui/icons'

// A visit to a neighbor's town. It's a whole little world of its own: its own
// scene, its own City (generated from the neighbor's seed by planTown), and the
// same views the game uses for your town, so it looks and moves like a real
// town. Your town carries on untouched; Game just draws this scene instead.
//
// 🤝 bubbles mark what you can help with: rent that's ready, ripe crops,
// withered crops. Each help pays a little and builds friendship (Neighbors).

type HelpKind = 'collect' | 'harvest' | 'clear'
const HELP_ICONS: Record<HelpKind, string> = { collect: '🪙', harvest: '🧺', clear: '🥀' }

export class Visit {
  readonly scene = new THREE.Scene()
  readonly labels = new CSS2DRenderer()
  readonly neighbor: Neighbor
  onChange?: () => void // a help happened (for the HUD)
  onNotice?: (message: string) => void

  private city = new City()
  private cityView: CityView
  private roadView: RoadView
  private landView: LandView
  private peopleView: PeopleView
  private bubbles = new Map<string, CSS2DObject>()
  private neighbors: Neighbors
  private controls: CameraController
  readonly lights: TownLights

  constructor(container: HTMLElement, neighbor: Neighbor, neighbors: Neighbors, controls: CameraController, shadowMapSize: number, now = Date.now()) {
    this.neighbor = neighbor
    this.neighbors = neighbors
    this.controls = controls
    this.scene.background = new THREE.Color('#b7e0ea')
    // Lit just like your town (lighting.ts), with shadows as sharp as yours.
    this.lights = new TownLights(this.scene, shadowMapSize)

    this.labels.domElement.className = 'labels'
    container.append(this.labels.domElement)

    // Views first, so they hear the town being built.
    this.landView = new LandView(this.scene, this.city, { showSigns: false })
    this.cityView = new CityView(this.scene, this.city)
    this.roadView = new RoadView(this.scene, this.city)
    this.peopleView = new PeopleView(this.scene, this.city)
    this.build(now)
    this.refreshBubbles(now)
  }

  private build(now: number) {
    const plan = planTown(this.neighbor, this.neighbors.townLevel(this.neighbor), dayKey(now))
    // Your franchise takes the first shop lot on their Main Street (any lot, in a small town).
    const shop = this.neighbors.franchise(this.neighbor)
    const lot = shop ? (plan.find((p) => p.type.category === 'business') ?? plan.find((p) => p.type.category !== 'road')) : undefined
    if (shop && lot) {
      Object.assign(lot, { type: shop, readySecondsAgo: undefined, crop: undefined })
      plan.splice(plan.indexOf(lot), 1)
      plan.unshift(lot) // placed first, so it gets its lot even if it's a size bigger
    }
    for (const p of plan) {
      const b = this.city.place(p.type, p.tile, { free: true, now, rotation: p.rotation })
      if (!b) continue
      if (p === lot) this.sign(b, `🏪 Your ${shop!.name}`)
      if (p.readySecondsAgo !== undefined) b.readyAt = now - p.readySecondsAgo * 1000
      if (p.crop) this.city.production.plant(b.id, CROPS_BY_ID.get(p.crop.cropId)!, { now: now - p.crop.secondsAgo * 1000, free: true })
    }
  }

  // The middle of their land (grid.ts), for a town with nothing built.
  middle(): THREE.Vector3 {
    return middleOfLots([...this.city.ownedLots()].map(({ lot }) => lot))
  }

  // The box round their buildings (viewFit.ts): the camera fits it when you arrive.
  townBox(): GroundBox | null {
    return townBox(this.city.all())
  }

  // What a building needs help with right now, if anything.
  private helpFor(b: PlacedBuilding, now: number): HelpKind | null {
    if (b.type.category === 'home' && this.city.production.isReady(b, now)) return 'collect'
    const crop = cropState(b.crop, now).stage
    return crop === 'ripe' ? 'harvest' : crop === 'withered' ? 'clear' : null
  }

  private spotOf(b: PlacedBuilding): string {
    return `${b.tile.x},${b.tile.z}`
  }

  private refreshBubbles(now: number) {
    for (const bubble of this.bubbles.values()) bubble.removeFromParent()
    this.bubbles.clear()
    if (this.neighbors.helpsLeft(this.neighbor, now) <= 0) return
    for (const b of this.city.all()) {
      const kind = this.helpFor(b, now)
      const spot = this.spotOf(b)
      if (!kind || this.neighbors.hasHelped(this.neighbor, spot, now)) continue
      const el = document.createElement('button')
      el.className = 'bubble bubble-help'
      const face = document.createElement('span')
      face.className = 'bubble-face'
      face.append(withIcons(`🤝${HELP_ICONS[kind]}`))
      el.append(face)
      el.title = `Help ${this.neighbor.name}`
      el.addEventListener('click', () => this.help(b))
      const bubble = new CSS2DObject(el)
      bubble.center.set(0.5, 1)
      bubble.position.copy(footprintCenter(b.tile, sizeOf(b))).setY(1.6)
      this.bubbles.set(spot, bubble)
      this.scene.add(bubble)
    }
  }

  // A tap on their town: help with the building there, if it needs it.
  click(clientX: number, clientY: number) {
    const point = this.controls.groundPointAt(clientX, clientY)
    const tile = point && worldToTile(point)
    const b = tile && this.city.buildingAt(tile)
    if (b && this.bubbles.has(this.spotOf(b))) this.help(b)
  }

  private help(b: PlacedBuilding) {
    const now = Date.now()
    const kind = this.helpFor(b, now)
    if (!kind) return
    if (!this.neighbors.help(this.neighbor, this.spotOf(b), now)) {
      this.onNotice?.(`You've helped ${this.neighbor.name} all you can today. Come back tomorrow.`)
      return
    }
    // Do it in their town too, so you see the result.
    if (kind === 'harvest') this.city.production.harvest(b.id, now)
    if (kind === 'clear') this.city.production.clearPlot(b.id, now)
    if (kind === 'collect') b.readyAt = now + (b.type.income?.seconds ?? 0) * 1000
    this.popup(b, `+${HELP_REWARD.coins} 🪙 +${HELP_REWARD.xp} ⭐`)
    this.refreshBubbles(now)
    this.onChange?.()
  }

  // A name board over your franchise.
  private sign(b: PlacedBuilding, text: string) {
    const el = document.createElement('div')
    el.className = 'franchise-sign'
    el.append(withIcons(text))
    const sign = new CSS2DObject(el)
    sign.center.set(0.5, 1)
    sign.position.copy(footprintCenter(b.tile, sizeOf(b))).setY(1.9)
    this.scene.add(sign)
  }

  private popup(b: PlacedBuilding, text: string) {
    const el = document.createElement('div')
    el.className = 'popup popup-coins'
    el.append(withIcons(text))
    const popup = new CSS2DObject(el)
    popup.center.set(0.5, 1)
    popup.position.copy(footprintCenter(b.tile, sizeOf(b))).setY(1.2)
    el.addEventListener('animationend', () => popup.removeFromParent())
    this.scene.add(popup)
  }

  // The time of day, the same as in your own town (timeOfDay.ts).
  setLook(look: Look) {
    this.lights.setLook(look)
    ;(this.scene.background as THREE.Color).copy(look.background)
    this.roadView.setGlow(look.glow)
    this.landView.unlitTint.copy(look.unlit)
  }

  // Called every frame instead of drawing your town.
  // dt and lifeTime are at the town's pace (Game's PACE); seconds is real time.
  update(dt: number, seconds: number, now: number, lifeTime: number, camera: THREE.Camera) {
    this.lights.aim(this.controls.target, this.controls.viewYaw)
    this.cityView.update(now, lifeTime)
    this.roadView.update()
    this.landView.update(seconds)
    this.peopleView.update(dt, camera)
  }

  // draw: how to draw a scene (Game's, which adds the miniature look if it's on).
  render(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera, draw = (scene: THREE.Scene, cam: THREE.Camera) => renderer.render(scene, cam)) {
    draw(this.scene, camera)
    // Zoomed out, the labels shrink, as in your own town.
    this.labels.domElement.classList.toggle('far', camera.zoom < FAR_ZOOM)
    this.labels.render(this.scene, camera)
  }

  resize(width: number, height: number) {
    this.labels.setSize(width, height)
  }

  // Leaving: remove the labels layer and free the GPU memory this town used
  // (but not geometry shared with model copies in your own town).
  dispose() {
    this.labels.domElement.remove()
    this.peopleView.setVisible(false)
    this.scene.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose()
      if (o instanceof THREE.Mesh && !isSharedGeometry(o.geometry)) o.geometry.dispose()
    })
  }
}
