import { BUILDINGS_BY_ID, RENAMED_BUILDING_IDS, footprint, seaReach, type BuildingType, type Rotation } from './buildings'
import { CROPS_BY_ID, plantedCrop, type CropType, type PlantedCrop } from './crops'
import { Economy } from './Economy'
import { Emitter } from './events'
import { ProductionSystem } from './ProductionSystem'
import {
  GRID_SIZE,
  LOT_FOOTPRINT,
  footprintTiles,
  inBounds,
  lotCorner,
  lotInWorld,
  lotKey,
  lotNeighbors,
  lotOf,
  type Lot,
  type Tile,
} from './grid'
import { START_LOTS, START_LOT_VALUE, expansionPrice } from './land'
import { edgeTiles } from './communityRules'
import type { ProductId, Recipe } from './products'
import type { WildKind } from './wilds'
import { isRiver, isRock, isWater, nearMountain } from './terrain'

// The city's state: coins, which buildings exist and which tiles they cover.
// No three.js in here. CityView watches for changes and draws them, which
// keeps the rules testable (City.test.ts) and makes saving a matter of
// dumping this data (toSave / load).

// The town square stores this many goods; barns, warehouses and docks add more.
export const BASE_STORAGE = 100

// The tiles a placed building covers, given how it's turned.
export function sizeOf(b: { type: BuildingType; rotation?: Rotation }) {
  return footprint(b.type, b.rotation ?? 0)
}

export interface PlacedBuilding {
  id: number
  type: BuildingType
  tile: Tile // the footprint's lowest corner tile
  rotation: Rotation // quarter turns; see footprint()
  // When its income can next be collected, as a Date.now() timestamp.
  // Real clock time (not "seconds since the game started") so timers keep
  // running while the game is closed: rent is waiting when you come back.
  readyAt: number
  lastCollectedAt: number | null // when income was last collected, if ever
  // Farm plots only: what's planted, or null when the plot is empty.
  crop: PlantedCrop | null
  level: number // 1 to 3 (construction.ts)
  stock: number // shops: goods on the shelves
  // Under construction until endsAt; then it needs finishing (with materials).
  construction: { endsAt: number } | null
  // Hit by a storm, flood or wave (Disasters.ts): it stops working until repaired.
  damaged: boolean
}

// The plain-JSON form of a building, for the save file.
interface BuildingSave {
  id: number
  typeId: string
  tile: Tile
  rotation?: Rotation
  readyAt: number
  lastCollectedAt?: number | null
  crop?: PlantedCrop | null
  level?: number // the fields from here on were added in Stage 9; older saves lack them
  stock?: number
  construction?: { endsAt: number } | null
  damaged?: boolean
  stored?: boolean
}

// A lot of land the town owns, and what it cost (its value for property tax).
export interface OwnedLot {
  lot: Lot
  price: number
}

// The plain-JSON form of a City, for the save file. Buildings store their
// type's id, not the whole type, so catalog changes apply to old saves.
export interface CitySave {
  coins: number
  goods?: number // missing in saves from before Stage 8
  debt?: number // saved separately since the coins-never-negative rule
  products?: Partial<Record<ProductId, number>> // missing in saves from before factories
  nextId: number
  buildings: BuildingSave[]
  lots: { x: number; z: number; price: number }[]
}

export type Produce = { product: ProductId; units: number }

export type CityEvent =
  // paid is what the player spent: 0 for free buildings and ones loaded from a save.
  // basis is its cost for depreciation (taxes): normally its price, but 0 for
  // a building that cost nothing at all (Admin free building).
  | { kind: 'added'; building: PlacedBuilding; paid: number; basis: number }
  | { kind: 'removed'; building: PlacedBuilding }
  | { kind: 'moved'; building: PlacedBuilding }
  // goodsUsed: what a shop sold out of storage to earn it; produce: farm
  // products it put in storage (a pen or an orchard).
  | { kind: 'collected'; building: PlacedBuilding; amount: number; goodsUsed: number; produce?: Produce }
  // auto: done by the tractor (no energy used).
  | { kind: 'planted'; building: PlacedBuilding; crop: CropType; cost: number; auto?: boolean }
  // goods went into storage; amount is coins from selling the rest at the
  // market; xp is the crop's, plus its mastery stars.
  | { kind: 'harvested'; building: PlacedBuilding; crop: CropType; goods: number; amount: number; xp: number; produce?: Produce; auto?: boolean }
  // Farm products sold at the Farmers' Market (market.ts), loose or for an order.
  | { kind: 'sold'; items: Recipe; amount: number; order: boolean }
  // Goods bought and delivered (a shipment), and what they cost.
  | { kind: 'goodsIn'; units: number; cost: number; energy?: number }
  | { kind: 'goods'; goods: number }
  | { kind: 'storage' } // storage room changed without a building (a civic upgrade)
  | { kind: 'products'; products: Record<ProductId, number> }
  // A factory started a batch (its goods went in), or one was collected (products out).
  | { kind: 'batchStarted'; building: PlacedBuilding }
  | { kind: 'made'; building: PlacedBuilding; product: ProductId; units: number }
  | { kind: 'cleared'; building: PlacedBuilding; crop: CropType; auto?: boolean } // a withered crop was cleared away
  | { kind: 'award'; amount: number; reason: string } // prize coins, e.g. a level-up reward
  | { kind: 'expense'; amount: number; reason: string } // a running cost, e.g. utility upkeep
  | { kind: 'coins'; coins: number }
  | { kind: 'debt'; debt: number }
  // The land changed: a lot was bought (bought is set), or a save was loaded.
  | { kind: 'land'; bought?: OwnedLot }
  // Construction finished; materialsCost is what the materials used had cost.
  | { kind: 'finished'; building: PlacedBuilding; materialsCost: number }
  | { kind: 'restocked'; building: PlacedBuilding; units: number }
  // cost: coins plus materials, all of it an improvement to the building.
  | { kind: 'upgraded'; building: PlacedBuilding; cost: number }
  // Taken off the map into the inventory, and put back.
  | { kind: 'stored'; building: PlacedBuilding }
  | { kind: 'restored'; building: PlacedBuilding }
  // Won (a festival prize): it arrives in storage; value is what it's worth.
  | { kind: 'gifted'; building: PlacedBuilding; value: number }
  // A disaster damaged it, or it was repaired (Disasters.ts).
  | { kind: 'damaged'; building: PlacedBuilding; cause: string }
  | { kind: 'repaired'; building: PlacedBuilding; cost: number }
  // A tree, boulder or bush on the town's land was cleared (wilds.ts); the coins come as an award.
  | { kind: 'wildCleared'; tile: Tile; wild: WildKind; coins: number; xp: number }

export class City {
  private buildings = new Map<number, PlacedBuilding>()
  // Buildings taken off the map and kept in the inventory, by id.
  private stored = new Map<number, PlacedBuilding>()
  // One slot per tile holding the id of the building on it, or null.
  // Tile (x, z) lives at index z * GRID_SIZE + x.
  private occupied: (number | null)[] = new Array(GRID_SIZE * GRID_SIZE).fill(null)
  private nextId = 1
  readonly events = new Emitter<CityEvent>()
  // Coins, goods and debt, and the rules for changing them.
  readonly economy = new Economy((e) => this.events.emit(e), () => this.storageCapacity)
  // Collecting, harvesting, restocking, finishing, upgrading.
  readonly production = new ProductionSystem(this, this.economy, (e) => this.events.emit(e))
  private land = new Map<string, OwnedLot>(
    START_LOTS.map((lot) => [lotKey(lot), { lot, price: START_LOT_VALUE }]),
  )

  // What share of its full income a building earns right now (0 to 1).
  // Services sets this from the utility report; without it everything earns in full.
  incomeMultiplier: (building: PlacedBuilding) => number = () => 1
  // How a building's location changes its value for property tax (1 = no change).
  // Services sets this from nearby parks, schools and roads.
  valueMultiplier: (building: PlacedBuilding) => number = () => 1

  // Quick reads of the economy (changes go through city.economy).
  get coins() {
    return this.economy.coins
  }

  get goods() {
    return this.economy.goods
  }

  get products() {
    return this.economy.products
  }

  // Everything in town storage (goods and products).
  get inStorage() {
    return this.economy.stored
  }

  get debt() {
    return this.economy.debt
  }

  onChange(listener: (event: CityEvent) => void) {
    this.events.on(listener)
  }

  all(): Iterable<PlacedBuilding> {
    return this.buildings.values()
  }

  get(id: number): PlacedBuilding | undefined {
    return this.buildings.get(id)
  }

  storedBuildings(): Iterable<PlacedBuilding> {
    return this.stored.values()
  }

  getStored(id: number): PlacedBuilding | undefined {
    return this.stored.get(id)
  }

  isRoad = (tile: Tile): boolean => this.buildingAt(tile)?.type.category === 'road'
  // A road bridge (bridges.ts) is road and railway both.
  isRail = (tile: Tile): boolean => this.buildingAt(tile)?.type.id === 'rail' || this.buildingAt(tile)?.type.id === 'overpass'

  // The road rule: a road on any tile touching one side of the footprint.
  // (ignoring: pretend this road tile is gone, to check what removing it would cut off.)
  // ignoring: road tiles to treat as gone (to ask "what if these were removed?").
  hasRoadAccess(b: PlacedBuilding, ignoring: Tile[] = []): boolean {
    return edgeTiles(b).some((t) => this.isRoad(t) && !ignoring.some((i) => i.x === t.x && i.z === t.z))
  }

  hasRailAccess(b: PlacedBuilding, ignoring: Tile[] = []): boolean {
    return edgeTiles(b).some((t) => this.isRail(t) && !ignoring.some((i) => i.x === t.x && i.z === t.z))
  }

  // Buildings that need a road (or track) and would lose every one if these
  // road and track tiles went.
  cutOffBy(...tracks: PlacedBuilding[]): PlacedBuilding[] {
    const tiles = tracks.map((r) => r.tile)
    return [...this.buildings.values()].filter(
      (b) =>
        (b.type.requiresRoad && this.hasRoadAccess(b) && !this.hasRoadAccess(b, tiles)) ||
        (b.type.requiresRail && this.hasRailAccess(b) && !this.hasRailAccess(b, tiles)),
    )
  }

  // Working: built, and connected if it needs a road.
  isOperating(b: PlacedBuilding): boolean {
    return this.isBuilt(b) && !b.damaged && (!b.type.requiresRoad || this.hasRoadAccess(b)) && (!b.type.requiresRail || this.hasRailAccess(b))
  }

  buildingAt(tile: Tile): PlacedBuilding | undefined {
    if (!inBounds(tile)) return undefined
    const id = this.occupied[tile.z * GRID_SIZE + tile.x]
    return id === null ? undefined : this.buildings.get(id)
  }

  // ---- Land

  ownedLots(): Iterable<OwnedLot> {
    return this.land.values()
  }

  ownsLot(lot: Lot): boolean {
    return this.land.has(lotKey(lot))
  }

  ownsTile(tile: Tile): boolean {
    return this.ownsLot(lotOf(tile))
  }

  // How many lots have been bought beyond the starting ones.
  get expansions(): number {
    return this.land.size - START_LOTS.length
  }

  // The price of the next lot, whichever one it is.
  get nextLotPrice(): number {
    return expansionPrice(this.expansions + 1)
  }

  // A lot can be bought if it's in the world, not owned yet, next to land you
  // own, and not entirely sea or mountain.
  canBuyLot(lot: Lot): boolean {
    if (!lotInWorld(lot) || this.ownsLot(lot) || !lotNeighbors(lot).some((n) => this.ownsLot(n))) return false
    const corner = lotCorner(lot)
    return footprintTiles(corner, LOT_FOOTPRINT).some((t) => !isWater(t) && !isRock(t))
  }

  // materialsCost: what the materials used to clear it had cost, added to the
  // land's value (clearing land is part of its cost, and land isn't depreciated).
  buyLot(lot: Lot, materialsCost = 0): boolean {
    const price = this.nextLotPrice
    if (!this.canBuyLot(lot) || !this.economy.canAfford(price)) return false
    const owned = { lot, price: price + materialsCost }
    this.land.set(lotKey(lot), owned)
    this.emit({ kind: 'land', bought: owned })
    this.economy.adjust(-price)
    return true
  }

  // ---- Buildings

  canAfford(type: BuildingType): boolean {
    return this.economy.canAfford(type.cost)
  }

  // Could this tile take part of this building: in bounds, the town's land,
  // not sea or rock, and empty (ignoreId: a building being moved may overlap
  // itself)? Only roads go over the river (as bridges); offshore buildings go
  // out on the sea instead.
  tileFree(type: BuildingType, t: Tile, ignoreId?: number): boolean {
    if (!inBounds(t)) return false
    const id = this.occupied[t.z * GRID_SIZE + t.x]
    if (id !== null && id !== ignoreId) return false
    if (type.onWater) return isWater(t)
    if (!this.ownsTile(t) || isWater(t) || isRock(t)) return false
    if (isRiver(t) && type.category !== 'road') return false
    return true
  }

  // ignoreId lets a building being moved (or turned) overlap its own current spot.
  canPlace(type: BuildingType, tile: Tile, ignoreId?: number, rotation: Rotation = 0): boolean {
    if (!footprintTiles(tile, footprint(type, rotation)).every((t) => this.tileFree(type, t, ignoreId))) return false
    // Offshore buildings stand out at sea, surrounded by water on every side,
    // and clear of the harbor's piers and pontoons.
    if (type.onWater) {
      const piers = this.seaInUse(ignoreId)
      if (footprintTiles(tile, footprint(type, rotation)).some((t) => piers.has(t.z * GRID_SIZE + t.x))) return false
      return edgeTiles({ type, tile, rotation }).every((t) => inBounds(t) && isWater(t))
    }
    // Harbor buildings stand on the shore facing the sea: the water in front
    // of them, as far out as their pier or pontoons reach, must be open sea.
    if (type.facesSea !== undefined) {
      const piers = this.seaInUse(ignoreId)
      return seaReach(type, tile, rotation).every((t) => {
        const i = t.z * GRID_SIZE + t.x
        return inBounds(t) && isWater(t) && this.occupied[i] === null && !piers.has(i)
      })
    }
    // Docks stand on the shore: at least two of the tiles along their edges must be sea.
    if (type.onShore) return edgeTiles({ type, tile, rotation }).filter(isWater).length >= 2
    // Highland buildings stand at the foot of a mountain: one of their tiles right beside its rock.
    if (type.nearMountain) return footprintTiles(tile, footprint(type, rotation)).some((t) => nearMountain(t, 1.5))
    return true
  }

  // The sea tiles (as grid indexes) that the harbor's piers and pontoons
  // already stand over (seaReach), leaving out one building being moved.
  private seaInUse(ignoreId?: number): Set<number> {
    const used = new Set<number>()
    for (const b of this.buildings.values()) {
      if (b.id === ignoreId || b.type.facesSea === undefined) continue
      for (const t of seaReach(b.type, b.tile, b.rotation)) used.add(t.z * GRID_SIZE + t.x)
    }
    return used
  }

  // free: true skips the cost, for the starting town.
  place(
    type: BuildingType,
    tile: Tile,
    { now = Date.now(), free = false, rotation = 0 as Rotation, basis = type.cost } = {},
  ): PlacedBuilding | null {
    if (!this.canPlace(type, tile, undefined, rotation)) return null
    if (!free && !this.canAfford(type)) return null

    // Bigger buildings start as a construction site (unless they're free, like the starting town).
    const construction = type.build && !free ? { endsAt: now + type.build.seconds * 1000 } : null
    const readyAt = type.income && !construction ? now + type.income.seconds * 1000 : 0
    const building: PlacedBuilding = {
      id: this.nextId++,
      type,
      tile,
      rotation,
      readyAt,
      lastCollectedAt: null,
      crop: null,
      level: 1,
      stock: 0,
      construction,
      damaged: false,
    }
    this.buildings.set(building.id, building)
    this.mark(building, building.id)
    const paid = free ? 0 : type.cost
    this.emit({ kind: 'added', building, paid, basis })
    this.economy.adjust(-paid)
    return building
  }

  remove(id: number) {
    const building = this.buildings.get(id)
    if (!building) return
    this.mark(building, null)
    this.buildings.delete(id)
    this.emit({ kind: 'removed', building })
  }

  // Move a building, optionally turning it too.
  move(id: number, tile: Tile, rotation?: Rotation): boolean {
    const building = this.buildings.get(id)
    const turn = rotation ?? building?.rotation ?? 0
    if (!building || !this.canPlace(building.type, tile, id, turn)) return false
    this.mark(building, null)
    building.tile = tile
    building.rotation = turn
    this.mark(building, id)
    this.emit({ kind: 'moved', building })
    return true
  }

  // ---- Construction state and storing

  // Built and working: not a construction site.
  isBuilt(building: PlacedBuilding): boolean {
    return building.construction === null
  }

  // Take a finished building off the map and keep it for later.
  store(id: number): boolean {
    const b = this.buildings.get(id)
    if (!b || !this.isBuilt(b)) return false
    this.mark(b, null)
    this.buildings.delete(id)
    this.stored.set(id, b)
    this.emit({ kind: 'stored', building: b })
    return true
  }

  // A building that arrives in storage, ready to place: a prize.
  gift(type: BuildingType, value = type.cost): PlacedBuilding {
    const building: PlacedBuilding = {
      id: this.nextId++,
      type,
      tile: { x: 0, z: 0 },
      rotation: 0,
      readyAt: 0,
      lastCollectedAt: null,
      crop: null,
      level: 1,
      stock: 0,
      construction: null,
      damaged: false,
    }
    this.stored.set(building.id, building)
    this.emit({ kind: 'gifted', building, value })
    return building
  }

  // Put a stored building back on the map, free.
  restore(id: number, tile: Tile, now = Date.now(), rotation: Rotation = 0): boolean {
    const b = this.stored.get(id)
    if (!b || !this.canPlace(b.type, tile, undefined, rotation)) return false
    this.stored.delete(id)
    b.tile = tile
    b.rotation = rotation
    if (b.type.income) b.readyAt = now + b.type.income.seconds * 1000
    this.buildings.set(id, b)
    this.mark(b, id)
    this.emit({ kind: 'restored', building: b })
    return true
  }

  // ---- Goods

  // How many goods town storage holds: the town square plus storage buildings.
  // Extra storage from outside the buildings (the Town Hall's storehouse, Civic.ts).
  storageBonus: () => number = () => 0

  // Tell everyone storage room changed (when storageBonus's answer does).
  storageChanged() {
    this.events.emit({ kind: 'storage' })
  }

  get storageCapacity(): number {
    let capacity = BASE_STORAGE + this.storageBonus()
    for (const b of this.buildings.values()) if (this.isBuilt(b)) capacity += b.type.storage ?? 0
    return capacity
  }

  toSave(): CitySave {
    return {
      coins: this.economy.coins,
      goods: this.economy.goods,
      debt: this.economy.debt,
      products: { ...this.economy.products },
      nextId: this.nextId,
      buildings: [
        ...[...this.buildings.values()].map((b) => this.saveBuilding(b, false)),
        ...[...this.stored.values()].map((b) => this.saveBuilding(b, true)),
      ],
      lots: [...this.land.values()].map(({ lot, price }) => ({ x: lot.x, z: lot.z, price })),
    }
  }

  // Buildings the last load moved into storage because the river runs where they stood.
  movedForRiver: string[] = []

  // Rebuild a City from a save. Meant for a fresh, empty City. Buildings whose
  // type no longer exists, or that would overlap, are skipped with a warning
  // rather than breaking the whole save.
  load(save: CitySave) {
    // Land first: buildings can only be placed on land the town owns.
    this.land = new Map(save.lots.map(({ x, z, price }) => [lotKey({ x, z }), { lot: { x, z }, price }]))
    this.emit({ kind: 'land' })
    this.movedForRiver = []
    for (let saved of save.buildings) {
      const type = BUILDINGS_BY_ID.get(RENAMED_BUILDING_IDS[saved.typeId] ?? saved.typeId)
      // The river came after some towns had built in the Highlands: anything
      // standing in it (but a road, which becomes a bridge) goes into
      // storage, finished, to be placed again.
      const inRiver = type && !saved.stored && type.category !== 'road' && footprintTiles(saved.tile, footprint(type, saved.rotation ?? 0)).some(isRiver)
      if (type && inRiver) {
        saved = { ...saved, stored: true, construction: null }
        this.movedForRiver.push(type.name)
      }
      if (!type || (!saved.stored && !this.canPlace(type, saved.tile, undefined, saved.rotation ?? 0))) {
        console.warn('Skipping saved building that no longer fits:', saved)
        continue
      }
      // Saves from before Stage 4 have no crop field; a crop that was removed from the catalog is dropped.
      const crop = saved.crop && CROPS_BY_ID.has(saved.crop.cropId) ? plantedCrop(saved.crop) : null
      const building: PlacedBuilding = {
        id: saved.id,
        type,
        tile: saved.tile,
        rotation: saved.rotation ?? 0,
        readyAt: saved.readyAt,
        lastCollectedAt: saved.lastCollectedAt ?? null,
        crop,
        level: saved.level ?? 1,
        stock: saved.stock ?? 0,
        construction: saved.construction ?? null,
        damaged: saved.damaged ?? false,
      }
      this.nextId = Math.max(this.nextId, building.id + 1)
      if (saved.stored) {
        this.stored.set(building.id, building)
        continue
      }
      this.buildings.set(building.id, building)
      this.mark(building, building.id)
      this.emit({ kind: 'added', building, paid: 0, basis: building.type.cost }) // the saved books replace this
    }
    this.nextId = Math.max(this.nextId, save.nextId)
    this.economy.load(save)
  }

  private saveBuilding(b: PlacedBuilding, stored: boolean): BuildingSave {
    return {
      id: b.id,
      typeId: b.type.id,
      tile: b.tile,
      rotation: b.rotation,
      readyAt: b.readyAt,
      lastCollectedAt: b.lastCollectedAt,
      crop: b.crop,
      level: b.level,
      stock: b.stock,
      construction: b.construction,
      ...(b.damaged ? { damaged: true } : {}),
      ...(stored ? { stored } : {}),
    }
  }

  private mark(building: PlacedBuilding, value: number | null) {
    for (const t of footprintTiles(building.tile, sizeOf(building))) {
      this.occupied[t.z * GRID_SIZE + t.x] = value
    }
  }

  // For systems that change a building's state themselves (Disasters.ts).
  announce(event: CityEvent) {
    this.emit(event)
  }

  private emit(event: CityEvent) {
    this.events.emit(event)
  }
}
