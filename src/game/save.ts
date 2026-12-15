import type { CitySave } from './City'
import { STARTING_MATERIALS } from './construction'
import type { CargoSave } from './Cargo'
import type { CivicSave } from './Civic'
import type { Shipment } from './Docks'
import { LOT_SIZE } from './grid'
import type { Stack } from './Inventory'
import { MATERIAL_IDS } from './items'
import { START_LOTS, START_LOT_VALUE } from './land'
import type { NeighborsSave } from './Neighbors'
import type { PlayerSave } from './Player'
import { levelForXp, maxEnergy } from './progression'
import type { QuestsSave } from './quests'
import type { GoalsSave } from './goals'
import type { DailySave } from './daily'
import type { MarketSave } from './market'
import type { WildsSave } from './wilds'
import type { Settings } from './settings'
import type { TaxesSave } from './Taxes'
import type { ArmySave } from './Army'
import type { TownEventsSave } from './TownEvents'
import type { ProductId } from './products'
import type { FinancesSave } from './Finances'
import { TUTORIAL, type TutorialSave } from './tutorial'
import type { KeptWhy, SaveCopy, SaveVault } from './saveVault'

// Saving to the browser's localStorage, the main save, with a copy and
// backups in IndexedDB (saveVault.ts). Everything stays on this device;
// nothing is sent anywhere. See docs/DATA_MODEL.md for every field.

const STORAGE_KEY = 'hearthvale.save'
// Bump this when the save format changes, and add a step to upgradeSave.
export const SAVE_VERSION = 3
const AUTOSAVE_DELAY_MS = 1000

// The save file, grouped by what it describes. Building *definitions* are
// never saved (they're in buildings.ts); only each placed building's state
// is, pointing at its definition by id.
export interface SaveData {
  version: number
  savedAt: number // Date.now() when written
  player: PlayerSave & { level: number } // level is worked out from XP; saved for readability
  resources: { coins: number; goods: number; debt?: number; products?: Partial<Record<ProductId, number>> }
  // Worked out from the buildings on load; saved so the file reads on its own.
  population: { current: number; capacity: number }
  land: { parcels: CitySave['lots'] }
  buildings: { nextId: number; list: CitySave['buildings'] } // placed and stored
  quests: QuestsSave | null // completed quests, active quest progress, achievements
  inventory: { items: [string, Stack][]; collections: [string, number][] } // materials, collectibles, sets completed
  shipments: Shipment[]
  cargo?: CargoSave // cargo plane flights and route mastery (added with cargo planes)
  taxes: TaxesSave
  calendar: { playedMs: number }
  settings: Partial<Settings>
  tutorial: TutorialSave
  safetyNet: { lastGrantAt: number | null }
  neighbors?: NeighborsSave // friendship and today's helps, gifts and requests (added in Stage 11)
  army?: ArmySave // when the last parade was (added with parades)
  events?: TownEventsSave // this season's festival and this week's challenges (added with events)
  finances?: FinancesSave // the financial report's months and top earners (added with the report)
  tips?: string[] // the tips already read (added with tips)
  goals?: GoalsSave // mastery and milestones (added with goals)
  daily?: DailySave // the daily gift calendar (added with daily gifts)
  market?: MarketSave // the Farmers' Market's orders (added with the market)
  wilds?: WildsSave // trees and rocks growing on the town's land (added with them)
  civic?: CivicSave // the Town Hall's civic upgrades bought (added with them)
}

// The City's part of the save, pieced back together from the file's sections.
export function citySave(save: SaveData): CitySave {
  return {
    coins: save.resources.coins,
    goods: save.resources.goods,
    debt: save.resources.debt,
    products: save.resources.products,
    nextId: save.buildings.nextId,
    buildings: save.buildings.list,
    lots: save.land.parcels,
  }
}

const BACKUP_KEY = 'hearthvale.save.unreadable'

// What reading the save found: a town, or nothing (a new game). problem is
// anything the player should be told, like a save that couldn't be read and
// was kept aside as a backup instead of being thrown away.
export type ReadResult = { save: SaveData; problem: string | null } | { save: null; problem: string | null }

// A save's text, read and checked: upgraded to this version of the game, and
// loadable (canLoad). null if it can't be used: damaged, or from a newer game.
export function parseSave(text: string, canLoad: (save: SaveData) => boolean = () => true): SaveData | null {
  try {
    const save = upgradeSave(JSON.parse(text))
    return save && canLoad(save) ? save : null
  } catch {
    return null // not valid JSON, or not a save at all
  }
}

// Which town the game starts from: localStorage's save, or the copy in
// IndexedDB (copy, from SaveVault.latest), whichever is newer and can be
// read. A tie goes to localStorage. Either can be missing, or unreadable;
// localStorage's, if unreadable, is moved to a backup key, never thrown away.
// canLoad: a last check that the game can actually load it (SaveSystem.canLoad),
// so a save with the right version but missing parts is set aside, not a crash.
export function readSave(canLoad: (save: SaveData) => boolean = () => true, copy: SaveCopy | null = null): ReadResult {
  const local = readLocalSave(canLoad)
  const copied = copy && typeof copy.text === 'string' ? parseSave(copy.text, canLoad) : null
  if (local.save && !(copied && copied.savedAt > local.save.savedAt)) return { save: local.save, problem: null }
  if (copied) {
    // Missing or older in localStorage: nothing to say, the town is simply
    // there. Unreadable there: say what happened, and where the bad one went.
    const problem = local.unreadable
      ? `Your saved town couldn't be read, so Hearthvale opened the copy it keeps in this browser, saved ${describeWhen(copied.savedAt)}. The unreadable save was kept: you can download it from Settings.`
      : null
    return { save: copied, problem }
  }
  return { save: null, problem: local.problem }
}

// localStorage's save on its own: the town, or why there isn't one.
function readLocalSave(canLoad: (save: SaveData) => boolean): { save: SaveData | null; problem: string | null; unreadable: boolean } {
  let raw: string | null = null
  try {
    // localStorage can be missing or blocked (private windows, strict settings).
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return { save: null, unreadable: false, problem: "This browser isn't allowing the game to save (private browsing or strict settings), so progress won't be kept." }
  }
  if (!raw) return { save: null, unreadable: false, problem: null }
  const save = parseSave(raw, canLoad)
  if (save) return { save, unreadable: false, problem: null }
  // Corrupt, or from a newer version of the game: keep it, so nothing is lost for good.
  try {
    localStorage.setItem(BACKUP_KEY, raw)
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nowhere to keep it; the problem message still explains.
  }
  return { save: null, unreadable: true, problem: "Your saved town couldn't be read, so a new town was started. The unreadable save was kept: you can download it from Settings." }
}

// When a save was made, the way Settings and messages say it: "Tue, 15 Dec, 8:02 am"
// (in the player's own language and time zone).
export function describeWhen(savedAt: number): string {
  return new Date(savedAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

// A save in a few words, to tell backups apart: "Level 12 · 🪙 45,210 · 👥 230".
export function describeSave(save: SaveData): string {
  return `Level ${levelForXp(save.player.xp)} · 🪙 ${save.resources.coins.toLocaleString()} · 👥 ${(save.population?.current ?? 0).toLocaleString()}`
}

// The unreadable save kept by readSave, if there is one.
export function unreadableBackup(): string | null {
  try {
    return localStorage.getItem(BACKUP_KEY)
  } catch {
    return null
  }
}

// Replacing the town (Settings: Import, Restore, Start a new town) takes
// three steps, and SettingsPanel runs them in this order:
//   1. check the new town can be opened (importProblem, parseSave);
//   2. keep the town you have now in Backups (keepTown), or ask the player
//      whether to go on without a backup;
//   3. replace it (importSave, restoreBackup, startNewTown), then reload.

// What's wrong with a save file someone wants to import, or null if the game
// can open it.
export function importProblem(text: string, canLoad: (save: SaveData) => boolean = () => true): string | null {
  let save: SaveData | null = null
  try {
    save = upgradeSave(JSON.parse(text))
  } catch {
    return "That file isn't a Hearthvale save."
  }
  return save && canLoad(save) ? null : 'That save is from a newer version of the game, or is damaged.'
}

// Keep the town you have now (current: AutoSaver.snapshot) in IndexedDB's
// backups before it's replaced, so a change of mind can be undone. Resolves
// false if it couldn't be kept (no IndexedDB, or it refused).
export function keepTown(current: SaveData, vault: SaveVault | null, why: KeptWhy): Promise<boolean> {
  return vault ? vault.keep({ savedAt: current.savedAt, text: JSON.stringify(current) }, why) : Promise.resolve(false)
}

// Make an imported save file the current town, in both places. Returns an
// error message, or null on success (then reload the page).
export async function importSave(text: string, canLoad: (save: SaveData) => boolean = () => true, vault: SaveVault | null = null): Promise<string | null> {
  const problem = importProblem(text, canLoad)
  if (problem) return problem
  const save = upgradeSave(JSON.parse(text))! // checked just above
  const stored = await replaceTown({ savedAt: save.savedAt, text: JSON.stringify(save) }, vault)
  return stored ? null : "The browser wouldn't store the save."
}

// Make a backup the current town again (Settings → Restore), in both places.
// Returns an error message, or null on success (then reload the page).
export async function restoreBackup(backup: SaveCopy, canLoad: (save: SaveData) => boolean, vault: SaveVault | null): Promise<string | null> {
  const save = parseSave(backup.text, canLoad)
  if (!save) return "That backup can't be opened by this version of the game."
  const stored = await replaceTown({ savedAt: save.savedAt, text: backup.text }, vault)
  return stored ? null : "The browser wouldn't store it, so your town is unchanged."
}

// Start a new town (Settings → Start a new town): the saved town goes from
// both places. Resolves true on success (then reload the page).
export function startNewTown(vault: SaveVault | null): Promise<boolean> {
  return replaceTown(null, vault)
}

// Put another town (next) in place of the current one, in localStorage and in
// IndexedDB's copy, or no town at all (next null: a new town starts on the
// next load).
//
// When the game starts again it loads the newer of the two places, so the
// old town mustn't be left where it could win. Resolves false if neither
// place would take the new town; then the old town is still the one that
// loads, so nothing is lost.
//
// Turn the AutoSaver off before calling this (and back on if it fails), so a
// save of the old town can't land in between.
export async function replaceTown(next: SaveCopy | null, vault: SaveVault | null): Promise<boolean> {
  let stored = false
  try {
    if (next) localStorage.setItem(STORAGE_KEY, next.text)
    else localStorage.removeItem(STORAGE_KEY)
    stored = true
  } catch {
    // Out of space, or blocked: IndexedDB may still take it.
  }
  const copied = vault ? await vault.replaceLatest(next) : false
  // localStorage has the new town, but IndexedDB still has the old one: a
  // note tells the next visit not to load it, but to keep it aside. (It
  // isn't deleted: it may be the only copy of the old town left.)
  if (stored && !copied) vault?.markReplaced()
  if (!stored && copied) {
    // IndexedDB has the new town, but localStorage still has the old one,
    // which could be newer and win. Take it out (removing frees space, so
    // this works even when the device is full).
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Blocked entirely: then the game can't read it on the next load either.
    }
  }
  return stored || copied
}

// Offer text as a file to download (export a save, keep a backup).
export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

// Bring a save from any older version up to the current one, one version at a
// time, so each step only has to know about the version right before it.
// Returns null for saves it can't understand (corrupt, or from a newer game).
export function upgradeSave(data: { version: number } & Record<string, unknown>): SaveData | null {
  if (data.version === 1) data = upgradeV1(data)
  if (data.version === 2) data = upgradeV2(data)
  if (data.version !== SAVE_VERSION) {
    console.warn(`Save is version ${data.version}, expected ${SAVE_VERSION}; starting fresh`)
    return null
  }
  return data as unknown as SaveData
}

// Version 1 (Stages 0–5) had a fixed 20×20 map. Version 2's world is 60×60
// with the starting land in the middle, so every building moves 20 tiles
// along each axis to land on the same spot of the same land, and the town
// owns the starting lots.
function upgradeV1(data: Record<string, unknown>): { version: number } & Record<string, unknown> {
  const offset = START_LOTS[0].x * LOT_SIZE // the lowest starting lot's first tile: 20
  const city = data.city as Omit<CitySave, 'lots'>
  return {
    ...data,
    version: 2, // then upgradeV2 takes it to 3
    city: {
      ...city,
      buildings: city.buildings.map((b) => ({ ...b, tile: { x: b.tile.x + offset, z: b.tile.z + offset } })),
      lots: START_LOTS.map((lot) => ({ ...lot, price: START_LOT_VALUE })),
    },
  }
}

// Version 2 (Stages 5.5–9.5) kept most things inside a "city" object and the
// rest at the top level. Version 3 groups the file into sections, and adds
// settings and tutorial progress. Players with a version 2 town have played
// already, so they skip the tutorial.
function upgradeV2(d: Record<string, unknown>): { version: number } & Record<string, unknown> {
  const city = d.city as CitySave
  const player = (d.player as PlayerSave | undefined) ?? { xp: 0, energy: maxEnergy(1), energyAt: 0 }
  // Towns from before Stage 9 had no inventory: they get the new-town materials.
  const items =
    (d.inventory as [string, Stack][] | undefined) ??
    MATERIAL_IDS.filter((id) => STARTING_MATERIALS[id]).map((id): [string, Stack] => [id, { count: STARTING_MATERIALS[id]!, cost: 0 }])
  return {
    version: 3,
    savedAt: d.savedAt,
    player: { ...player, level: levelForXp(player.xp) },
    resources: { coins: city.coins, goods: city.goods ?? 40 },
    population: { current: 0, capacity: 0 },
    land: { parcels: city.lots },
    buildings: { nextId: city.nextId, list: city.buildings },
    quests: d.quests ?? null,
    inventory: { items, collections: (d.collections as [string, number][] | undefined) ?? [] },
    shipments: d.shipments ?? [],
    taxes: d.taxes,
    calendar: d.clock,
    settings: {},
    tutorial: { step: TUTORIAL.length, skipped: false },
    safetyNet: { lastGrantAt: (d.lastGrantAt as number | null | undefined) ?? null },
  }
}

// Saves a moment after things change (so a burst of changes is one write),
// and immediately when the page is hidden or closed. Each save goes to
// localStorage at once and to the copy in IndexedDB (vault) a moment later.
export class AutoSaver {
  // Hears how each automatic save went (true: stored somewhere), so the game
  // can tell you when the browser stops letting it save (SaveHealth decides
  // when). "Save now" in Settings reports its own result instead.
  onResult?: (ok: boolean) => void
  private collect: () => Omit<SaveData, 'version' | 'savedAt'>
  private vault: SaveVault | null
  private timer: number | undefined
  private enabled = true

  // vault: where the copy goes (null: localStorage only, as in some tests).
  constructor(collect: () => Omit<SaveData, 'version' | 'savedAt'>, vault: SaveVault | null = null) {
    this.collect = collect
    this.vault = vault
    // 'pagehide' fires on close and on mobile app-switching more reliably than 'beforeunload'.
    window.addEventListener('pagehide', () => this.autoSave())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.autoSave()
    })
  }

  requestSave() {
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.autoSave(), AUTOSAVE_DELAY_MS)
  }

  // A save nobody pressed a button for. Its result goes to onResult (unless
  // saving was turned off on purpose, for a new town: then there's no news).
  private autoSave() {
    if (!this.enabled) return
    void this.saveNow().then((ok) => this.onResult?.(ok))
  }

  // Save now, in both places. localStorage is written straight away, before
  // anything waits, so even a closing page gets it; the IndexedDB copy
  // follows. Resolves true if at least one of them kept it: the game starts
  // from whichever is newer, so either is enough.
  async saveNow(): Promise<boolean> {
    window.clearTimeout(this.timer)
    if (!this.enabled) return false
    const save = this.snapshot()
    const text = JSON.stringify(save)
    let stored = false
    try {
      localStorage.setItem(STORAGE_KEY, text)
      stored = true
    } catch (err) {
      console.warn("Couldn't save the game in localStorage", err)
    }
    const copied = this.vault ? await this.vault.write({ savedAt: save.savedAt, text }) : false
    return stored || copied
  }

  // The save as it would be written now (also used to export it).
  snapshot(): SaveData {
    return { version: SAVE_VERSION, savedAt: Date.now(), ...this.collect() }
  }

  // Used while replacing the town (a new town, an import, a restored
  // backup), so the old town isn't saved again on the way out.
  disable() {
    this.enabled = false
    window.clearTimeout(this.timer)
  }

  // Saving on again, after a replacement that didn't work out. Saves soon,
  // in case anything changed while it was off.
  enable() {
    this.enabled = true
    this.requestSave()
  }
}

// How often to remind you while saving keeps failing.
export const SAVE_WARNING_EVERY_MS = 5 * 60_000

// Decides when to tell you about saving, from how each automatic save went.
// The browser can refuse to store the save: the device is out of space, or
// site data is blocked. Saving then fails quietly, and a player who isn't
// told keeps building a town that will be gone on the next visit. So: warn
// at the first failure, remind every few minutes while it keeps failing, and
// say so once when it works again. Successes in between say nothing.
export class SaveHealth {
  private failing = false
  private warnedAt = -Infinity

  // What to tell the player after a save: 'warn', 'recovered', or null for nothing.
  report(ok: boolean, now: number): 'warn' | 'recovered' | null {
    if (ok) {
      const wasFailing = this.failing
      this.failing = false
      this.warnedAt = -Infinity // so a new failure later warns straight away
      return wasFailing ? 'recovered' : null
    }
    this.failing = true
    if (now - this.warnedAt < SAVE_WARNING_EVERY_MS) return null
    this.warnedAt = now
    return 'warn'
  }
}
