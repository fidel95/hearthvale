import type { City, CityEvent, PlacedBuilding, Produce } from './City'
import { levelFactor } from './construction'
import { cropState, masteryBonus, type CropType } from './crops'
import { isPlot } from './buildings'
import { cropInSeason, IN_SEASON_BONUS, type Season } from './seasons'
import type { Economy } from './Economy'
import { soldBy, type FactoryRecipe, type Recipe, type ProductId } from './products'

// Everything buildings produce over time: collecting income, planting and
// harvesting crops, restocking shops, running factories, finishing
// construction and upgrading.
// Production runs on timestamps (readyAt, plantedAt, construction.endsAt),
// so nothing ticks: each action checks the time it's given.
// (What state a building is in, for the interface, is production.ts.)

export class ProductionSystem {
  // The season at a moment (seasons.ts), for crops in season. GameState wires
  // it to the calendar and Settings; null means no seasons (tests of the city
  // on its own).
  season: (now: number) => Season | null = () => null
  // A crop's mastery stars (goals.ts), for the harvest bonus. GameState wires it to the goals.
  cropStars: (crop: CropType) => number = () => 0
  private city: City
  private economy: Economy
  private emit: (event: CityEvent) => void

  constructor(city: City, economy: Economy, emit: (event: CityEvent) => void) {
    this.city = city
    this.economy = economy
    this.emit = emit
  }

  isReady(building: PlacedBuilding, now: number): boolean {
    return building.type.income !== undefined && !building.construction && now >= building.readyAt
  }

  // The construction timer has run out: it can be finished.
  constructionDone(building: PlacedBuilding, now: number): boolean {
    return building.construction !== null && now >= building.construction.endsAt
  }

  // What collecting from this building pays right now (levels, utilities, location).
  payout(building: PlacedBuilding): number {
    const coins = (building.type.income?.coins ?? 0) * levelFactor(building.level)
    return Math.round(coins * this.city.incomeMultiplier(building))
  }

  // What a crop on this plot sells for at the market right now (less without
  // enough water). inSeason: whether it was planted in its season (the crop
  // on the plot says, while it's there).
  harvestValue(plot: PlacedBuilding, crop: CropType, inSeason = plot.crop?.inSeason === true): number {
    return Math.round(crop.sellPrice * this.harvestFactor(plot, crop, inSeason))
  }

  // Less without enough water; more if it was planted in season, and for each mastery star.
  private harvestFactor(plot: PlacedBuilding, crop: CropType, inSeason: boolean): number {
    return this.city.incomeMultiplier(plot) * (1 + (inSeason ? IN_SEASON_BONUS : 0) + masteryBonus(this.cropStars(crop)))
  }

  // What collecting from this building puts in town storage: a pen's eggs,
  // an orchard's fruit, a Fishing Pier's catch (bigger with a Boatyard).
  produceOf(building: PlacedBuilding): Produce | undefined {
    const produce = building.type.produce
    if (produce?.product !== 'fish') return produce
    return { product: 'fish', units: produce.units + this.fishingBonus() }
  }

  // The extra fish each catch brings with a working Boatyard in town.
  fishingBonus(): number {
    let bonus = 0
    for (const b of this.city.all()) if (b.type.fishingBonus && this.city.isOperating(b)) bonus += b.type.fishingBonus
    return bonus
  }

  // Put farm products in storage, as far as there's room. Returns what went in.
  private store(produce: Produce | undefined): Produce | undefined {
    if (!produce) return undefined
    const units = Math.min(produce.units, this.economy.room())
    if (units <= 0) return undefined
    this.economy.changeProduct(produce.product, units)
    return { product: produce.product, units }
  }

  // Shops sell from their own shelves; everything else always has "stock".
  hasStock(building: PlacedBuilding): boolean {
    return building.stock >= (building.type.goodsPerSale ?? 0)
  }

  // How many goods a shop's shelves hold (more at higher levels).
  stockCapacity(building: PlacedBuilding): number {
    return Math.round((building.type.stockCapacity ?? 0) * levelFactor(building.level))
  }

  // Collect a building's income if it's ready, working (built, connected) and,
  // for a shop, stocked. Returns the coins earned (0 if not).
  collect(id: number, now: number): number {
    const building = this.city.get(id)
    if (!building || !building.type.income || !this.isReady(building, now) || !this.hasStock(building)) return 0
    if (!this.city.isOperating(building)) return 0 // e.g. a shop with no road

    const amount = this.payout(building)
    // For the tax books, in goods: a product counts as the goods it was made from.
    const goodsUsed = (building.type.goodsPerSale ?? 0) * soldBy(building.type).goodsEach
    // The next timer starts when you collect, not when it became ready,
    // so leaving money uncollected doesn't stack up extra payouts.
    building.readyAt = now + building.type.income.seconds * 1000
    building.lastCollectedAt = now
    // A sale takes what it sells off the shelves, counted in what the shop
    // stocks (goods, or its product): 3 preserves at a Deli, not the 6 goods
    // they were made from (that's goodsUsed, for the tax books).
    building.stock -= building.type.goodsPerSale ?? 0
    // Pens, orchards and fishing piers: eggs, milk, fruit, fish… into storage too.
    const produce = this.store(this.produceOf(building))
    this.emit({ kind: 'collected', building, amount, goodsUsed, produce })
    this.economy.adjust(amount)
    return amount
  }

  // What's in town storage for this shop to sell: goods, or its product.
  supplyFor(b: PlacedBuilding): number {
    return b.type.sells ? this.economy.product(b.type.sells) : this.economy.goods
  }

  // Fill a shop's shelves from town storage, as far as both allow. Returns the units moved.
  restock(id: number): number {
    const b = this.city.get(id)
    if (!b || !b.type.goodsPerSale || !this.city.isBuilt(b)) return 0
    const units = Math.min(this.stockCapacity(b) - b.stock, this.supplyFor(b))
    if (units <= 0) return 0
    b.stock += units
    this.emit({ kind: 'restocked', building: b, units })
    if (b.type.sells) this.economy.changeProduct(b.type.sells, -units)
    else this.economy.changeGoods(-units)
    return units
  }

  // ---- Factories. A batch takes its goods (or a farm workshop's recipe of
  // products) when it starts (they're in the works, kept in building.stock as
  // the units being made) and its products go into storage when it's
  // collected; then the next batch starts.

  // Does storage have what a batch takes?
  hasInputs(f: FactoryRecipe): boolean {
    if (!f.recipe) return this.economy.goods >= f.input
    return Object.entries(f.recipe).every(([id, n]) => this.economy.product(id as ProductId) >= (n ?? 0))
  }

  factoryState(b: PlacedBuilding, now: number): 'idle' | 'working' | 'done' {
    if (!b.type.factory || b.stock <= 0) return 'idle'
    return now >= b.readyAt ? 'done' : 'working'
  }

  // Start a batch if the factory is idle, working (built, with a road and
  // utilities), and storage has the goods. Returns whether it started.
  startBatch(id: number, now: number): boolean {
    const b = this.city.get(id)
    const f = b?.type.factory
    if (!b || !f || b.stock > 0 || !this.city.isOperating(b)) return false
    if (!this.hasInputs(f)) return false
    b.stock = f.output
    b.readyAt = now + f.seconds * 1000
    this.emit({ kind: 'batchStarted', building: b })
    if (f.recipe) for (const [id, n] of Object.entries(f.recipe)) this.economy.changeProduct(id as ProductId, -(n ?? 0))
    else this.economy.changeGoods(-f.input)
    return true
  }

  // Collect a finished batch into storage (if there's room), and start the
  // next. Returns the units made (0 if not ready or no room).
  collectBatch(id: number, now: number): number {
    const b = this.city.get(id)
    const f = b?.type.factory
    if (!b || !f || this.factoryState(b, now) !== 'done' || this.economy.room() < b.stock) return 0
    const units = b.stock
    b.stock = 0
    this.emit({ kind: 'made', building: b, product: f.product, units })
    this.economy.changeProduct(f.product, units)
    this.startBatch(id, now)
    return units
  }

  // Start every idle factory that can (Game calls this now and then, so
  // factories pick up goods as they arrive).
  runFactories(now: number) {
    for (const b of this.city.all()) if (b.type.factory && b.stock === 0) this.startBatch(b.id, now)
  }

  // Plant a crop on an empty farm plot, paying for the seeds.
  // free: true skips the cost, for the starting town; auto: the tractor sowed it.
  plant(id: number, crop: CropType, { now = Date.now(), free = false, auto = false } = {}): boolean {
    const plot = this.city.get(id)
    if (!plot || !isPlot(plot.type) || cropState(plot.crop, now).stage !== 'empty') return false
    if (!free && !this.economy.canAfford(crop.seedCost)) return false

    // Planted in its season, it grows faster and gives more (seasons.ts).
    // That's settled now, so a change of season later doesn't change it.
    plot.crop = { cropId: crop.id, plantedAt: now }
    if (cropInSeason(crop, this.season(now))) plot.crop.inSeason = true
    const cost = free ? 0 : crop.seedCost
    this.emit({ kind: 'planted', building: plot, crop, cost, auto })
    this.economy.adjust(-cost)
    return true
  }

  // Harvest a ripe crop. If the town has shops, the harvest goes into storage
  // as goods for them to sell, and whatever doesn't fit is sold at the market.
  // With no shops it's all sold. Some crops also give farm products (wheat,
  // grapes). Returns the coins earned (0 if not ripe, or if it all went into
  // storage). auto: the tractor harvested it.
  harvest(id: number, now: number, { auto = false } = {}): number {
    const plot = this.city.get(id)
    if (!plot) return 0
    const state = cropState(plot.crop, now)
    if (state.stage !== 'ripe') return 0

    const inSeason = plot.crop?.inSeason === true // (read before the plot is cleared)
    plot.crop = null
    const goods = Math.round(state.crop.goods * this.harvestFactor(plot, state.crop, inSeason))
    // Goods are kept if anything uses them: a shop selling goods, or a factory.
    const hasShops = [...this.city.all()].some((b) => ((b.type.goodsPerSale && !b.type.sells) || b.type.factory) && this.city.isBuilt(b))
    const stored = Math.min(goods, hasShops ? this.economy.room() : 0)
    const amount = goods > 0 ? Math.round((this.harvestValue(plot, state.crop, inSeason) * (goods - stored)) / goods) : 0
    const xp = state.crop.xp + this.cropStars(state.crop)
    this.economy.changeGoods(stored)
    const produce = this.store(state.crop.produce)
    this.emit({ kind: 'harvested', building: plot, crop: state.crop, goods: stored, amount, xp, produce, auto })
    this.economy.adjust(amount)
    return amount
  }

  // Clear a withered crop so the plot can be planted again. The seeds are lost.
  clearPlot(id: number, now: number, { auto = false } = {}): boolean {
    const plot = this.city.get(id)
    if (!plot) return false
    const state = cropState(plot.crop, now)
    if (state.stage !== 'withered') return false
    plot.crop = null
    this.emit({ kind: 'cleared', building: plot, crop: state.crop, auto })
    return true
  }

  // The tractor's work on a field (TractorView): harvest a ripe crop or clear
  // a withered one, then sow the same crop again if the seeds are affordable.
  // No energy. Returns whether it did anything.
  tend(id: number, now: number): boolean {
    const plot = this.city.get(id)
    if (!plot) return false
    const state = cropState(plot.crop, now)
    if (state.stage === 'ripe') this.harvest(id, now, { auto: true })
    else if (state.stage === 'withered') this.clearPlot(id, now, { auto: true })
    else return false
    this.plant(id, state.crop, { now, auto: true })
    return true
  }

  // Sell farm products from storage at the Farmers' Market (market.ts sets
  // the price). Returns whether storage had them all.
  sell(items: Recipe, amount: number, { order = false } = {}): boolean {
    const list = Object.entries(items) as [ProductId, number][]
    if (list.some(([id, n]) => this.economy.product(id) < n)) return false
    for (const [id, n] of list) this.economy.changeProduct(id, -n)
    this.emit({ kind: 'sold', items, amount, order })
    this.economy.adjust(amount)
    return true
  }

  // Finish construction (projects.ts checks and uses the materials first).
  finish(id: number, now: number, materialsCost = 0): boolean {
    const b = this.city.get(id)
    if (!b || !this.constructionDone(b, now)) return false
    b.construction = null
    if (b.type.income) b.readyAt = now + b.type.income.seconds * 1000
    this.emit({ kind: 'finished', building: b, materialsCost })
    return true
  }

  // Raise a building's level (projects.ts checks level and materials first).
  upgrade(id: number, coins: number, materialsCost = 0): boolean {
    const b = this.city.get(id)
    if (!b || !this.city.isBuilt(b) || !this.economy.canAfford(coins)) return false
    b.level++
    this.emit({ kind: 'upgraded', building: b, cost: coins + materialsCost })
    this.economy.adjust(-coins)
    return true
  }
}
