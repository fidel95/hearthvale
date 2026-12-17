import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { duration } from '../ui/dom'
import { sizeOf, type City, type PlacedBuilding } from './City'
import type { CityView } from './CityView'
import { CARGO_ROUTES_BY_ID, type Cargo } from './Cargo'
import type { Docks } from './Docks'
import { cropState } from './crops'
import { BLOCKED_TEXT } from './production'
import { footprintCenter } from './grid'
import type { Services } from './Services'
import { isPlot } from './buildings'
import { repairCost } from './Disasters'
import { PRODUCTS, inputsText, soldBy } from './products'
import { MARKET_ID } from './market'
import { UTILITY_INFO, shortIcons } from './utilityRules'
import { setText, withIcons } from '../ui/icons'

// Labels floating over buildings: bubbles that say "tap me" (coins to
// collect, crops to harvest, plots to plant), "+15" pop-ups and the hover
// info card. They're HTML elements, not 3D objects: CSS2DRenderer moves each
// one to the screen position of a 3D point every frame, so we get crisp text
// and CSS styling while they still follow the map as it pans.

const POPUP_MS = 1000 // keep in sync with the .popup animation length in style.css
// Crops grow taller than the plot's soil, so farm labels sit at a fixed height above the tallest crop.
const FARM_LABEL_HEIGHT = 0.75

// What a bubble is asking you to do. Each kind has its own look in style.css.
type BubbleKind = 'coins' | 'plant' | 'harvest' | 'withered' | 'stock' | 'cargo' | 'build' | 'noroad'

// The bubbles that mean "something's ready to collect": their building hops now and then.
const READY_KINDS = new Set<BubbleKind>(['coins', 'cargo'])

interface Bubble {
  object: CSS2DObject
  key: string // kind + icon, to notice when it needs to change
}

export class IncomeView {
  private scene: THREE.Scene
  private city: City
  private cityView: CityView
  private services: Services
  private docks: Docks
  cargo?: Cargo // the airport's cargo planes (set by Game)
  private onTap: (building: PlacedBuilding) => void
  // Can an order at the Farmers' Market be delivered now? (Game wires it to the market.)
  marketReady: () => boolean = () => false
  private bubbles = new Map<number, Bubble>()
  private info: CSS2DObject
  private hovered: PlacedBuilding | null = null
  // After collecting, hide the info card briefly so it doesn't cover the "+15" pop-up.
  private hideInfoUntil = 0

  constructor(
    scene: THREE.Scene,
    city: City,
    cityView: CityView,
    services: Services,
    docks: Docks,
    onTap: (building: PlacedBuilding) => void,
  ) {
    this.docks = docks
    this.scene = scene
    this.city = city
    this.cityView = cityView
    this.services = services
    this.onTap = onTap

    const infoEl = document.createElement('div')
    infoEl.className = 'info-card'
    infoEl.append(document.createElement('strong'), document.createElement('span'))
    this.info = new CSS2DObject(infoEl)
    this.info.center.set(0.5, 1) // anchor the card's bottom-middle to the point
    this.info.visible = false
    scene.add(this.info)

    city.onChange((event) => {
      switch (event.kind) {
        case 'collected':
          this.removeBubble(event.building.id)
          this.popup(event.building, `+${event.amount} 🪙`)
          this.hideInfoUntil = Date.now() + POPUP_MS
          break
        case 'harvested':
          // Goods into storage, and coins for anything sold at the market.
          this.removeBubble(event.building.id)
          if (event.goods > 0) this.popup(event.building, `+${event.goods} 📦`, 'goods')
          if (event.amount > 0) this.popup(event.building, `+${event.amount} 🪙`)
          this.hideInfoUntil = Date.now() + POPUP_MS
          break
        case 'planted':
          this.removeBubble(event.building.id)
          if (event.cost > 0) this.popup(event.building, `−${event.cost} 🪙 seeds`, 'note')
          break
        case 'cleared':
          this.removeBubble(event.building.id)
          this.popup(event.building, `Withered ${event.crop.name.toLowerCase()} cleared`, 'note')
          break
        case 'removed':
        case 'stored':
          this.removeBubble(event.building.id)
          if (this.hovered?.id === event.building.id) this.setHovered(null)
          break
        case 'restocked':
          this.popup(event.building, `+${event.units} 📦 on the shelves`, 'note')
          break
        case 'finished':
          this.removeBubble(event.building.id)
          this.popup(event.building, `${event.building.type.name} is built! 🎉`, 'note')
          break
        case 'upgraded':
          this.popup(event.building, `Upgraded to ${'★'.repeat(event.building.level)}`, 'note')
          break
      }
    })
  }

  setHovered(building: PlacedBuilding | null) {
    this.hovered = building
  }

  // How long since the last frame (ms), to notice the moment a timer comes round.
  private frameStep = 0
  private lastNow = 0

  // Called every frame.
  update(now: number) {
    this.frameStep = this.lastNow ? Math.min(1000, now - this.lastNow) : 0
    this.lastNow = now
    for (const building of this.city.all()) {
      const want = this.bubbleFor(building, now)
      const key = want ? `${want.kind}:${want.icon}` : null
      const have = this.bubbles.get(building.id)
      if (have?.key === key) continue
      this.removeBubble(building.id)
      if (want) this.addBubble(building, want.kind, want.icon)
    }
    // Keep bubbles over their buildings (they may have moved) and hide them
    // while a building is being carried.
    for (const [id, bubble] of this.bubbles) {
      const building = this.city.get(id)
      if (!building) continue
      // A building with coins or goods waiting gives a little hop now and
      // then, as if to say "over here!" (each in its own time, every 6 to 9 s).
      if (READY_KINDS.has(bubble.key.split(':')[0] as BubbleKind)) {
        const every = 6000 + (id % 7) * 500
        if (Math.floor(now / every) !== Math.floor((now - this.frameStep) / every)) this.cityView.nudge(id)
      }
      bubble.object.position.copy(this.abovePoint(building))
      bubble.object.visible = this.cityView.isVisible(id)
    }
    this.updateInfo(now)
  }

  // Which bubble a building should show right now, if any.
  private bubbleFor(b: PlacedBuilding, now: number): { kind: BubbleKind; icon: string } | null {
    if (b.construction) return this.city.production.constructionDone(b, now) ? { kind: 'build', icon: '🔨' } : null
    if (b.damaged) return { kind: 'noroad', icon: '🔧' }
    if (b.type.requiresRoad && !this.city.hasRoadAccess(b)) return { kind: 'noroad', icon: '🚧' }
    if (b.type.requiresRail && !this.city.hasRailAccess(b)) return { kind: 'noroad', icon: '🛤️' }
    if (b.type.id === MARKET_ID) return this.marketReady() ? { kind: 'cargo', icon: '🧺' } : null
    if (b.type.factory) return this.city.production.factoryState(b, now) === 'done' ? { kind: 'cargo', icon: PRODUCTS[b.type.factory.product].icon } : null
    if (this.city.production.isReady(b, now)) return this.city.production.hasStock(b) ? { kind: 'coins', icon: '🪙' } : { kind: 'stock', icon: soldBy(b.type).icon }
    if (b.type.category === 'port') return this.docks.state(b, now).stage === 'arrived' ? { kind: 'cargo', icon: '🚢' } : null
    if (b.type.category === 'air' && this.cargo) return this.cargo.state(b, now).stage === 'landed' ? { kind: 'cargo', icon: '✈️' } : null
    if (!isPlot(b.type)) return null
    const state = cropState(b.crop, now)
    switch (state.stage) {
      case 'empty':
        return { kind: 'plant', icon: '🌱' }
      case 'ripe':
        return { kind: 'harvest', icon: state.crop.emoji }
      case 'withered':
        return { kind: 'withered', icon: '🥀' }
      case 'growing':
        return null
    }
  }

  private updateInfo(now: number) {
    const b = this.hovered
    this.info.visible = b !== null && now >= this.hideInfoUntil
    if (!b) return
    this.info.position.copy(this.abovePoint(b))
    // Sit above the bubble instead of covering it.
    this.info.element.classList.toggle('over-bubble', this.bubbles.has(b.id))
    const [title, status] = this.describe(b, now)
    // setText only touches the page when the text changes; rewriting it every
    // frame would be wasteful.
    const [titleEl, lineEl] = this.info.element.children as unknown as [HTMLElement, HTMLElement]
    setText(titleEl, title)
    setText(lineEl, status)
    lineEl.hidden = status === ''
  }

  // A building's name and a one-line status (also used by the context menu).
  describe(b: PlacedBuilding, now: number): [string, string] {
    const name = b.level > 1 ? `${b.type.name} ${'★'.repeat(b.level)}` : b.type.name
    if (b.construction) {
      return this.city.production.constructionDone(b, now)
        ? [name, '🔨 Ready to finish: tap to complete it']
        : [name, `🚧 Under construction · ready in ${duration(b.construction.endsAt - now)}`]
    }
    const [, status] = this.describeBuilt(b, now)
    return [name, status]
  }

  private describeBuilt(b: PlacedBuilding, now: number): [string, string] {
    if (b.damaged) return [b.type.name, `🔧 Damaged: tap to repair for 🪙 ${repairCost(b)}`]
    if (b.type.requiresRoad && !this.city.hasRoadAccess(b)) return [b.type.name, `🚧 ${BLOCKED_TEXT.road}`]
    if (b.type.requiresRail && !this.city.hasRailAccess(b)) return [b.type.name, `🛤️ ${BLOCKED_TEXT.rail}`]
    if (isPlot(b.type)) {
      const state = cropState(b.crop, now)
      switch (state.stage) {
        case 'empty':
          return [b.type.name, 'Empty · tap to plant']
        case 'growing':
          return [`${b.type.name} · ${state.crop.name}`, `${state.crop.emoji} ready in ${duration(state.readyAt - now)}`]
        case 'ripe':
          return [
            `${b.type.name} · ${state.crop.name}`,
            `Ripe! Tap to harvest 🪙 ${this.city.production.harvestValue(b, state.crop)}${this.shortNote(b)} · withers in ${duration(state.witherAt - now)}`,
          ]
        case 'withered':
          return [`${b.type.name} · ${state.crop.name}`, 'Withered · tap to clear']
      }
    }
    if (b.type.category === 'port') {
      const state = this.docks.state(b, now)
      if (state.stage === 'idle') return [b.type.name, 'Tap to order goods by sea']
      if (state.stage === 'sailing') return [b.type.name, `🚢 arriving in ${duration(state.shipment.arrivesAt - now)} with 📦 ${state.shipment.units}`]
      return [b.type.name, `Ship's in! Tap to unload 📦 ${state.shipment.units}`]
    }
    if (b.type.category === 'air' && this.cargo) {
      const state = this.cargo.state(b, now)
      if (state.stage === 'idle') return [b.type.name, 'Tap to send a cargo plane']
      const route = CARGO_ROUTES_BY_ID.get(state.flight.routeId)?.name ?? 'Cargo plane'
      if (state.stage === 'flying') return [b.type.name, `✈️ ${route}: back in ${duration(state.flight.returnsAt - now)} with 📦 ${state.flight.units}`]
      return [b.type.name, `Plane's in! Tap to unload 📦 ${Math.round(state.flight.units)}`]
    }
    const { amenity, supplies, upkeep } = b.type
    if (amenity && !b.type.income) return [b.type.name, `+${Math.round(amenity.bonus * 100)}% for homes & shops within ${amenity.radius} tiles · 🪙 ${upkeep}/month`]
    if (supplies) return [b.type.name, `Supplies ${UTILITY_INFO[supplies.utility].icon} ${supplies.amount} · 🪙 ${upkeep}/month`]
    const f = b.type.factory
    if (f) {
      const product = PRODUCTS[f.product]
      const state = this.city.production.factoryState(b, now)
      if (state === 'done') return [b.type.name, `Ready! Tap to collect ${product.icon} ${b.stock}`]
      if (state === 'working') return [b.type.name, `${product.icon} ${b.stock} in ${duration(b.readyAt - now)}`]
      return [b.type.name, f.recipe ? `Waiting for ${inputsText(f)}` : `Waiting for 📦 ${f.input} goods (storage has ${this.city.goods})`]
    }
    if (b.type.id === MARKET_ID) return [b.type.name, this.marketReady() ? '🧺 An order is ready to deliver: tap' : 'Tap to sell farm products and fill orders']
    if (!b.type.income) return [b.type.name, '']
    const uses = b.type.goodsPerSale
    if (uses && this.city.production.isReady(b, now) && !this.city.production.hasStock(b)) {
      const sold = soldBy(b.type)
      return [b.type.name, this.city.production.supplyFor(b) > 0 ? 'Out of stock: tap to restock' : `Out of stock, and storage has no ${sold.name.toLowerCase()}`]
    }
    const status = this.city.production.isReady(b, now)
      ? `Ready! Click to collect 🪙 ${this.city.production.payout(b)}`
      : `🪙 ${this.city.production.payout(b)} in ${duration(b.readyAt - now)}`
    return [b.type.name, status + (uses ? ` · ${soldBy(b.type).icon} ${b.stock}/${this.city.production.stockCapacity(b)}` : '') + this.shortNote(b)]
  }

  // " · 📍 +15%" for a good location, " · ⚠️ short on 💧🔌" when utilities cut income.
  private shortNote(b: PlacedBuilding): string {
    const bonus = this.services.bonus(b).total
    let note = bonus > 0 ? ` · 📍 +${Math.round(bonus * 100)}%` : ''
    if (this.services.utilityShare(b) < 1) note += ` · ⚠️ short on ${shortIcons(this.services.report)}`
    return note
  }

  private abovePoint(b: PlacedBuilding): THREE.Vector3 {
    const top = isPlot(b.type) ? FARM_LABEL_HEIGHT : this.cityView.topOf(b.id) + 0.3
    return footprintCenter(b.tile, sizeOf(b)).setY(top)
  }

  private addBubble(building: PlacedBuilding, kind: BubbleKind, icon: string) {
    // The button stays still and takes the clicks; only the face inside it bobs.
    // (When the clicked element itself was animating, clicks fell through to the canvas.)
    const el = document.createElement('button')
    el.className = `bubble bubble-${kind}`
    const face = document.createElement('span')
    face.className = 'bubble-face'
    // The game's own coin and crate pictures where the bubble asks for them.
    face.append(withIcons(icon))
    el.append(face)
    el.title = { coins: 'Collect', plant: 'Plant a crop', harvest: 'Harvest', withered: 'Clear the withered crop', stock: 'Restock', cargo: 'Unload', build: 'Finish building', noroad: 'Needs a road' }[kind]
    el.addEventListener('click', () => this.onTap(building))

    const object = new CSS2DObject(el)
    object.center.set(0.5, 1)
    this.bubbles.set(building.id, { object, key: `${kind}:${icon}` })
    this.scene.add(object)
  }

  private removeBubble(id: number) {
    // removeFromParent also deletes the HTML element (CSS2DObject listens for it).
    this.bubbles.get(id)?.object.removeFromParent()
    this.bubbles.delete(id)
  }

  // A short message that floats up from a building and fades out.
  // variant 'note' is the smaller dark one, for sales tax, seed costs and the like;
  // 'xp' is the blue one beside the coins.
  popup(building: PlacedBuilding, text: string, variant: 'coins' | 'note' | 'xp' | 'goods' = 'coins') {
    const el = document.createElement('div')
    el.className = `popup popup-${variant}`
    el.append(withIcons(text))
    const popup = new CSS2DObject(el)
    popup.center.set(0.5, 1)
    popup.position.copy(this.abovePoint(building))
    // The float-up-and-fade is a CSS animation; clean up when it finishes.
    el.addEventListener('animationend', () => popup.removeFromParent())
    this.scene.add(popup)
  }
}
