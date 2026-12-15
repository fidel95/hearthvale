import { BUILDINGS_BY_ID } from '../game/buildings'
import { GameState } from '../game/GameState'
import { SaveSystem } from '../game/SaveSystem'
import type { CopyStore, SaveCopy, VaultNote } from '../game/saveVault'

// Shared helpers for the test-plan suites (docs/TESTING.md).

// Tiles relative to the starting land, which begins at tile 20 on both axes.
export const at = (x: number, z: number) => ({ x: 20 + x, z: 20 + z })
export const b = (id: string) => BUILDINGS_BY_ID.get(id)!

// Everything the game would save, for "nothing changed" comparisons.
export const snapshot = (state: GameState) => structuredClone(new SaveSystem(state).toSave())

// Save a game and load it into a brand-new one, through JSON like the real save.
export function reload(state: GameState): GameState {
  const fresh = new GameState()
  new SaveSystem(fresh).load(JSON.parse(JSON.stringify(new SaveSystem(state).toSave())))
  return fresh
}

// A game whose player has every level's content and plenty of coins.
export function richGame(): GameState {
  const state = new GameState()
  state.player.grantXp(100_000)
  state.city.economy.adjust(100_000)
  return state
}

// A stand-in for IndexedDB's table of save copies (saveVault.ts), kept in a
// Map. Like the real one it answers a moment later (a Promise). Switches in
// `mode` make it behave like a troubled browser: refuse everything (blocked,
// or a full device), refuse only to store (full), or never answer at all (as
// IndexedDB does on a few phones).
export function memoryCopyStore() {
  const data = new Map<string, SaveCopy>()
  const mode = { refuse: false, refuseWrites: false, hang: false }
  const answer = <T>(write: boolean, work: () => T): Promise<T> => {
    if (mode.hang) return new Promise<T>(() => {})
    if (mode.refuse || (write && mode.refuseWrites)) return Promise.reject(new DOMException('IndexedDB refused', 'UnknownError'))
    return Promise.resolve().then(work)
  }
  const store: CopyStore = {
    get: (key) => answer(false, () => (data.has(key) ? structuredClone(data.get(key)) : undefined)),
    put: (key, copy) => answer(true, () => void data.set(key, structuredClone(copy))),
    delete: (key) => answer(true, () => void data.delete(key)),
    keys: () => answer(false, () => [...data.keys()]),
  }
  return { store, data, mode }
}

// A stand-in for the note SaveVault keeps in localStorage.
export function memoryNote(): VaultNote & { value: number | null } {
  return {
    value: null,
    get() {
      return this.value
    },
    set(value) {
      this.value = value
    },
    clear() {
      this.value = null
    },
  }
}

// A stand-in for the browser's localStorage. full: no room for a save, as on
// a full device (a few characters still fit, like SaveVault's note, and
// removing still works, as they do there); blocked: everything throws, as
// with site data blocked.
export function fakeLocalStorage() {
  const data = new Map<string, string>()
  const mode = { full: false, blocked: false }
  const check = () => {
    if (mode.blocked) throw new DOMException('Storage is blocked.', 'SecurityError')
  }
  return {
    data,
    mode,
    getItem: (k: string) => (check(), data.get(k) ?? null),
    setItem: (k: string, v: string) => {
      check()
      if (mode.full && String(v).length > 20) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      data.set(k, String(v))
    },
    removeItem: (k: string) => (check(), void data.delete(k)),
    clear: () => (check(), data.clear()),
  }
}

// Just enough of a page for AutoSaver: a window and a document that send
// events, with timers. Pass them to vi.stubGlobal.
export function fakePage() {
  const window = Object.assign(new EventTarget(), {
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
    clearTimeout: (id: number) => clearTimeout(id),
  })
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  return { window, document }
}
