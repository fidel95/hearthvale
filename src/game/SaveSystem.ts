import { GameState } from './GameState'
import { citySave, readSave, type SaveData } from './save'
import type { SaveCopy } from './saveVault'

// Turns the whole game state into a save and back. save.ts handles storage
// (the browser's localStorage and the copy in IndexedDB, versions and
// upgrades, backups, files); this knows which system owns which part of the
// save, and the order to restore them in.

export type SaveContents = Omit<SaveData, 'version' | 'savedAt'>

export class SaveSystem {
  private state: GameState

  constructor(state: GameState) {
    this.state = state
  }

  // Can this save be loaded? Tried on a throwaway game first, so a damaged
  // save can't leave the real one half-loaded or stop the game from starting.
  static canLoad(save: SaveContents): boolean {
    try {
      new SaveSystem(new GameState()).load(structuredClone(save))
      return true
    } catch (err) {
      console.warn("Save couldn't be loaded", err)
      return false
    }
  }

  toSave(): SaveContents {
    const s = this.state
    const city = s.city.toSave()
    const report = s.services.report
    return {
      player: { ...s.player.toSave(), level: s.player.level },
      resources: { coins: city.coins, goods: city.goods ?? 0, debt: city.debt ?? 0, products: city.products },
      population: { current: report.population, capacity: report.capacity },
      land: { parcels: city.lots },
      buildings: { nextId: city.nextId, list: city.buildings },
      quests: s.quests.toSave(),
      goals: s.goals.toSave(),
      daily: s.daily.toSave(),
      market: s.market.toSave(),
      wilds: s.wilds.toSave(),
      inventory: { items: s.inventory.toSave(), collections: s.collections.toSave() },
      shipments: s.docks.toSave(),
      cargo: s.cargo.toSave(),
      taxes: s.taxes.toSave(),
      calendar: { playedMs: s.clock.playedMs },
      settings: s.settings.values,
      tutorial: s.tutorial.toSave(),
      safetyNet: { lastGrantAt: s.safetyNet.lastGrantAt },
      neighbors: s.neighbors.toSave(),
      civic: s.civic.toSave(),
      army: s.army.toSave(),
      events: s.townEvents.toSave(),
      finances: s.finances.toSave(),
      tips: s.tips.toSave(),
    }
  }

  // Order matters: the clock first (Taxes reads it), then the town, then the
  // tax books, which replace the records City's 'added' events created.
  load(save: SaveContents) {
    const s = this.state
    s.goals.pause()
    s.clock.playedMs = save.calendar.playedMs
    s.city.load(citySave(save as SaveData))
    s.taxes.load(save.taxes)
    s.player.load(save.player)
    s.docks.load(save.shipments)
    if (save.cargo) s.cargo.load(save.cargo)
    s.collections.load(save.inventory.collections)
    if (save.quests) s.quests.load(save.quests)
    s.inventory.load(save.inventory.items)
    s.settings.load(save.settings)
    s.tutorial.load(save.tutorial)
    s.safetyNet.lastGrantAt = save.safetyNet.lastGrantAt
    if (save.neighbors) s.neighbors.load(save.neighbors)
    if (save.civic) s.civic.load(save.civic)
    s.army.load(save.army)
    s.townEvents.load(save.events)
    s.finances.load(save.finances)
    s.tips.load(save.tips)
    if (save.goals) s.goals.load(save.goals)
    else s.goals.startFromTown()
    if (save.daily) s.daily.load(save.daily)
    s.market.load(save.market)
    s.wilds.load(save.wilds)
  }

  // Load the town saved in this browser, or start a new one. copy: the save's
  // copy in IndexedDB (SaveVault.latest), loaded instead if localStorage's
  // save is missing, unreadable or older. Returns when the loaded town was
  // saved (null for a new town) and anything the player should be told.
  restoreOrStart(copy: SaveCopy | null = null): { savedAt: number | null; problem: string | null } {
    const result = readSave(SaveSystem.canLoad, copy)
    if (result.save) {
      this.load(result.save)
      return { savedAt: result.save.savedAt, problem: result.problem }
    }
    this.state.seedNewTown()
    return { savedAt: null, problem: result.problem }
  }

  // Call changed whenever anything that's saved changes. (Docks change only
  // through City events, so City covers them.)
  watch(changed: () => void) {
    const s = this.state
    s.city.onChange(changed)
    s.taxes.onChange(changed)
    s.player.onChange(changed)
    s.inventory.onChange(changed)
    s.quests.onChange(changed)
    s.goals.onChange(changed)
    s.daily.onChange(changed)
    s.market.onChange(changed)
    s.wilds.onChange(changed)
    s.collections.onChange(changed)
    s.cargo.onChange(changed)
    s.neighbors.onChange(changed)
    s.civic.onChange(changed)
    s.tutorial.onChange(changed)
    s.settings.onChange(changed)
    s.army.onChange(changed)
    s.townEvents.onChange(changed)
    s.finances.onChange(changed)
    s.tips.onChange(changed)
  }
}
