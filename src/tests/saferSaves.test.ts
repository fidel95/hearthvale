import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameState } from '../game/GameState'
import { seededRandom } from '../game/neighborData'
import { AutoSaver, SAVE_VERSION, importSave, keepTown, readSave, restoreBackup, startNewTown, type SaveData } from '../game/save'
import { SaveSystem } from '../game/SaveSystem'
import { SaveVault, type SaveCopy } from '../game/saveVault'
import { fakeLocalStorage, fakePage, memoryCopyStore } from './helpers'

// Test plan: safer saves. localStorage stays the main save; every save also
// goes to IndexedDB (saveVault.ts), which keeps daily backups. The game
// starts from whichever is newer, and no save is ever lost along the way.

const HOUR = 3600_000
const DAY = 24 * HOUR
const NOON = new Date(2026, 11, 15, 12).getTime()
const KEY = 'hearthvale.save'

// A real town's save: a new town with `extra` coins on top, saved at savedAt.
function townSave(extra: number, savedAt: number): SaveData {
  const state = new GameState()
  state.seedNewTown(savedAt)
  state.city.economy.adjust(extra)
  return { version: SAVE_VERSION, savedAt, ...new SaveSystem(state).toSave() }
}
const asCopy = (save: SaveData): SaveCopy => ({ savedAt: save.savedAt, text: JSON.stringify(save) })

let storage: ReturnType<typeof fakeLocalStorage>
beforeEach(() => {
  storage = fakeLocalStorage()
  vi.stubGlobal('localStorage', storage)
  const page = fakePage()
  vi.stubGlobal('window', page.window)
  vi.stubGlobal('document', page.document)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// The game opening: read IndexedDB's newest copy, then load the newer of it
// and localStorage's save into a fresh game, as main.ts and Game do. The
// vault keeps its note in (the stand-in) localStorage, as in the game.
async function openGame(idb: ReturnType<typeof memoryCopyStore>) {
  const vault = new SaveVault(idb.store)
  const state = new GameState()
  const result = new SaveSystem(state).restoreOrStart(await vault.latest())
  vault.startedFromSave(result.savedAt)
  return { state, vault, ...result }
}

describe('Starting from the newer save', () => {
  it('loads the newer of localStorage and IndexedDB, whatever state each is in', async () => {
    const copy = townSave(300, NOON)
    const older = townSave(100, NOON - HOUR)
    const sameTime = townSave(200, NOON)
    const newer = townSave(400, NOON + HOUR)
    const coins = (save: SaveData) => save.resources.coins
    const locals: [string, string | null][] = [
      ['missing', null],
      ['damaged', '{not json'],
      ['older', JSON.stringify(older)],
      ['saved at the same time', JSON.stringify(sameTime)],
      ['newer', JSON.stringify(newer)],
    ]
    const copies: [string, SaveCopy | null][] = [
      ['no copy', null],
      ['a damaged copy', { savedAt: NOON + DAY, text: '{"version":3' }],
      ['a good copy', asCopy(copy)],
    ]
    for (const [localIs, raw] of locals) {
      for (const [copyIs, c] of copies) {
        storage.data.clear()
        if (raw !== null) storage.setItem(KEY, raw)
        const result = readSave(SaveSystem.canLoad, c)
        const usable = { older, 'saved at the same time': sameTime, newer }[localIs]
        // The expected town: the good copy if localStorage's is missing,
        // damaged or older; localStorage's if it's as new or newer; else none.
        const expected = c === copies[2][1] && (!usable || usable.savedAt < copy.savedAt) ? copy : usable ?? null
        expect(result.save && coins(result.save), `${localIs} in localStorage, ${copyIs}`).toBe(expected && coins(expected))
        if (localIs === 'damaged') {
          expect(storage.getItem('hearthvale.save.unreadable')).toBe('{not json') // kept, never thrown away
          expect(result.problem).toMatch(expected ? /opened the copy it keeps/ : /a new town was started/)
        } else expect(result.problem).toBeNull()
      }
    }
  })

  it('starts from the copy when localStorage is blocked altogether', async () => {
    const idb = memoryCopyStore()
    await idb.store.put('latest', asCopy(townSave(777, NOON)))
    storage.mode.blocked = true
    const game = await openGame(idb)
    expect(game.problem).toBeNull() // IndexedDB works, so the town is kept: nothing to warn about
    expect(game.state.city.coins).toBe(townSave(777, NOON).resources.coins)
  })

  it('loads older versions of the save from either place', async () => {
    // A save from Stages 0-5 (version 1) as IndexedDB's copy, nothing in localStorage.
    const v1 = {
      version: 1,
      savedAt: NOON,
      city: { coins: 300, nextId: 2, buildings: [{ id: 1, typeId: 'cottage', tile: { x: 9, z: 9 }, readyAt: 0, crop: null }] },
      clock: { playedMs: 0 },
      taxes: { ledger: { year: 1 }, salesTaxHeld: 0, lastReturn: null, assets: [] },
    }
    const idb = memoryCopyStore()
    await idb.store.put('latest', { savedAt: NOON, text: JSON.stringify(v1) })
    let game = await openGame(idb)
    expect(game.state.city.coins).toBe(300)
    expect(game.savedAt).toBe(NOON)
    // The same save in localStorage, with an older version 3 copy in IndexedDB: the version 1 one is newer and loads.
    storage.setItem(KEY, JSON.stringify(v1))
    await idb.store.put('latest', asCopy(townSave(5, NOON - DAY)))
    game = await openGame(idb)
    expect(game.state.city.coins).toBe(300)
  })
})

describe('No save is ever lost', () => {
  // Random play, 200 times over: saves where either place (or both) may
  // refuse; the game closed and opened again, now and then with IndexedDB
  // not answering in time (and then sometimes out of reach the whole visit,
  // as on an iPhone until the page reloads); and now and then the town
  // replaced, as Settings does it (an import of an old file, or a new town),
  // while either place refuses. Each town remembers the town it grew from,
  // so "lost" is exact: a saved town is lost if neither the town that opens
  // nor anything stored anywhere grew from it.
  it('keeps every saved town, opens the newest, and never brings back a replaced one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const seen = { unanswered: 0, wholeVisit: 0, copyOnly: 0, replaced: 0, noted: 0, noBackup: 0 } // how often the rare paths ran
    for (let seed = 1; seed <= 200; seed++) {
      const random = seededRandom(seed)
      storage = fakeLocalStorage()
      vi.stubGlobal('localStorage', storage)
      const idb = memoryCopyStore()
      const grewFrom = new Map<number, number>() // each town: the town it grew from (-1: none)
      let nextTown = 0
      const freshTown = () => (grewFrom.set(nextTown, -1), nextTown++)
      // Is `town` the town `tip` grew from (or `tip` itself)?
      const onLineOf = (town: number, tip: number) => {
        for (let t = tip; t >= 0; t = grewFrom.get(t)!) if (t === town) return true
        return false
      }
      const townIn = (text: string | null | undefined) => (text ? (JSON.parse(text) as { town: number }).town : -1)
      // A save of town `town` as the game writes it (AutoSaver.snapshot).
      const saveOf = (town: number, savedAt: number) => ({ version: SAVE_VERSION, savedAt, town }) as unknown as SaveData

      let saved: number[] = [] // towns that reached at least one place since the last replacement
      let expected = -1 // the town the next open must load when IndexedDB answers (-1: a new town)
      let unanswered = 0
      let outOfReach = false // IndexedDB refusing everything until the next reload
      let now = NOON
      let current = freshTown()
      let vault = new SaveVault(idb.store) // its note goes in localStorage, as in the game
      vault.startedFromSave(null)
      let saver = new AutoSaver(() => ({ town: current }) as never, vault)

      // Close the game and open it again: a new page, a new vault, the newer
      // of the two places loaded. Now and then (at most twice a run, fewer
      // than the 3 towns kept) IndexedDB doesn't answer in time.
      const reopen = async (where: string) => {
        storage.mode.full = false
        idb.mode.refuse = false
        const answers = unanswered >= 2 || random() >= 0.15
        if (!answers) {
          unanswered++
          seen.unanswered++
        }
        outOfReach = !answers && random() < 0.5
        if (outOfReach) seen.wholeVisit++
        const page = fakePage()
        vi.stubGlobal('window', page.window)
        vi.stubGlobal('document', page.document)
        vault = new SaveVault(idb.store)
        const result = readSave(() => true, answers ? await vault.latest() : null)
        const opened = result.save ? townIn(JSON.stringify(result.save)) : freshTown()
        vault.startedFromSave(result.save?.savedAt ?? null)
        // Nothing lost: every saved town is on the line of the town that
        // opened, or of something stored somewhere.
        const stored = [townIn(storage.data.get(KEY)), ...[...idb.data.values()].map((c) => townIn(c.text))]
        for (const town of saved) expect([opened, ...stored].some((tip) => onLineOf(town, tip)), `${where}: town ${town} lost`).toBe(true)
        // When IndexedDB answered: the newest save opened, or the town that
        // replaced it (never the town replaced).
        if (answers) expect(result.save ? opened : -1, where).toBe(expected)
        current = opened
        saver = new AutoSaver(() => ({ town: current }) as never, vault)
      }

      for (let step = 0; step < 40; step++) {
        const where = `seed ${seed}, step ${step}`
        const what = random()
        now += 1000 + (random() < 0.15 ? DAY : 0)
        vi.setSystemTime(now)
        if (what < 0.65) {
          // Play on, then save, with each place refusing a quarter of the time.
          grewFrom.set(nextTown, current)
          current = nextTown++
          storage.mode.full = random() < 0.25
          idb.mode.refuse = outOfReach || random() < 0.25
          const ok = await saver.saveNow()
          expect(ok, where).toBe(!storage.mode.full || !idb.mode.refuse)
          if (ok) {
            saved.push(current)
            expected = current
            if (storage.mode.full) seen.copyOnly++ // only IndexedDB took it
          }
        } else if (what < 0.8) {
          // Replace the town, as Settings does: keep the town now, then put
          // the new one in, with either place refusing a quarter of the time.
          storage.mode.full = random() < 0.25
          idb.mode.refuse = outOfReach || random() < 0.25
          const kept = await keepTown(saveOf(current, now), vault, 'import')
          if (kept) expect([...idb.data].some(([key, c]) => key.startsWith('kept:') && townIn(c.text) === current), where).toBe(true)
          if (!kept) seen.noBackup++
          if (!kept && random() < 0.3) continue // asked, the player chose not to go on without a backup
          const imported = random() < 0.5 ? freshTown() : null // null: a new town
          const done =
            imported === null
              ? await startNewTown(vault)
              : (await importSave(JSON.stringify(saveOf(imported, now - (1 + Math.floor(random() * 5)) * DAY)), () => true, vault)) === null
          if (!done) continue // neither place took it: nothing changed, play on
          seen.replaced++
          if (storage.data.get('hearthvale.save.unchecked') === '-1') seen.noted++ // IndexedDB still had the old town
          saved = imported === null ? [] : [imported] // the old town is in Backups now (checked above)
          expected = imported ?? -1
          await reopen(where) // the page reloads into the new town
        } else {
          await reopen(where)
        }
      }
    }
    // The rare paths all ran, many times over. (The runs are seeded, so the
    // counts are the same every time: 293, 146, 933, 1061, 206 and 337.)
    expect(seen.unanswered).toBeGreaterThan(150)
    expect(seen.wholeVisit).toBeGreaterThan(70)
    expect(seen.copyOnly).toBeGreaterThan(500)
    expect(seen.replaced).toBeGreaterThan(500)
    expect(seen.noted).toBeGreaterThan(100)
    expect(seen.noBackup).toBeGreaterThan(150)
  })
})

describe('Replacing the town', () => {
  // A town saved in both places, as the game leaves it, with a daily backup.
  async function playedTown() {
    const idb = memoryCopyStore()
    const game = await openGame(idb)
    const save = townSave(1000, NOON)
    storage.setItem(KEY, JSON.stringify(save))
    await game.vault.write(asCopy(save), NOON)
    return { idb, vault: game.vault, save }
  }
  const coinsOf = (save: SaveData) => save.resources.coins
  const kept = async (vault: SaveVault) => (await vault.backups())!.filter((b) => b.kind === 'kept').map((b) => [b.why, b.savedAt])

  it('imports a town into both places, even a file older than the town it replaces, and keeps that town', async () => {
    const { idb, vault, save } = await playedTown()
    const file = townSave(50, NOON - 10 * DAY)
    expect(await keepTown(save, vault, 'import')).toBe(true)
    expect(await importSave(JSON.stringify(file), SaveSystem.canLoad, vault)).toBeNull()
    const game = await openGame(idb)
    expect(game.state.city.coins).toBe(coinsOf(file))
    expect(await kept(game.vault)).toEqual([['import', NOON]])
  })

  it('restores a backup, and keeps the town it replaced', async () => {
    const { idb, vault, save } = await playedTown()
    const lastWeek = townSave(5, NOON - 7 * DAY)
    await idb.store.put('day:2026-12-08', asCopy(lastWeek))
    const backup = (await vault.backups())!.find((b) => b.key === 'day:2026-12-08')!
    await keepTown(save, vault, 'restore')
    expect(await restoreBackup(backup, SaveSystem.canLoad, vault)).toBeNull()
    const game = await openGame(idb)
    expect(game.state.city.coins).toBe(coinsOf(lastWeek))
    expect(await kept(game.vault)).toEqual([['restore', NOON]])
    // Changed your mind? The town you had is a backup too: restore it.
    const undo = (await game.vault.backups())!.find((b) => b.why === 'restore')!
    await keepTown(lastWeek, game.vault, 'restore')
    expect(await restoreBackup(undo, SaveSystem.canLoad, game.vault)).toBeNull()
    expect((await openGame(idb)).state.city.coins).toBe(coinsOf(save))
  })

  it("won't restore a backup this version can't open", async () => {
    const { vault } = await playedTown()
    expect(await restoreBackup({ savedAt: NOON - DAY, text: '{"version":99}' }, SaveSystem.canLoad, vault)).toMatch(/can't be opened/)
    expect(JSON.parse(storage.getItem(KEY)!).savedAt).toBe(NOON) // unchanged
  })

  it('starts a new town: gone from both places, but kept in the backups', async () => {
    const { idb, vault, save } = await playedTown()
    await keepTown(save, vault, 'new-town')
    expect(await startNewTown(vault)).toBe(true)
    const game = await openGame(idb)
    expect(game.savedAt).toBeNull() // a new town
    expect(await kept(game.vault)).toEqual([['new-town', NOON]])
    expect((await game.vault.backups())!.some((b) => b.kind === 'day')).toBe(true) // the day's backup stays too
  })

  it('replaces the town in IndexedDB alone when localStorage is full, and the old town in localStorage stays out of the way', async () => {
    const { idb, vault } = await playedTown()
    storage.mode.full = true
    const file = townSave(60, NOON - 10 * DAY)
    expect(await importSave(JSON.stringify(file), SaveSystem.canLoad, vault)).toBeNull()
    expect(storage.getItem(KEY)).toBeNull() // taken out: it was newer, and would have won
    storage.mode.full = false
    expect((await openGame(idb)).state.city.coins).toBe(coinsOf(file))
  })

  it("doesn't bring the old town back when IndexedDB was out of reach, and keeps it aside once it's back", async () => {
    // IndexedDB never answers while the town is replaced (as after an iPhone
    // has had the game in the background for a while), then works again
    // after the reload. Both an import and a new town.
    for (const replacement of ['import', 'new town'] as const) {
      const { idb, vault, save } = await playedTown()
      idb.mode.hang = true
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const file = townSave(80, NOON - 10 * DAY)
      const steps = (async () => {
        const kept = await keepTown(save, vault, 'import') // the player is asked, and goes on
        const problem = replacement === 'import' ? await importSave(JSON.stringify(file), SaveSystem.canLoad, vault) : (await startNewTown(vault)) ? null : 'failed'
        return { kept, problem }
      })()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(await steps).toEqual({ kept: false, problem: null })
      vi.useRealTimers()
      idb.mode.hang = false
      const game = await openGame(idb)
      if (replacement === 'import') expect(game.state.city.coins).toBe(coinsOf(file))
      else expect(game.savedAt).toBeNull()
      // The town it replaced comes back on the first save, kept in Backups.
      await game.vault.write(asCopy(townSave(1, NOON + HOUR)), NOON + HOUR)
      expect(await kept(game.vault), replacement).toEqual([['set-aside', save.savedAt]])
      storage.data.clear()
    }
  })

  it('changes nothing when neither place will take the new town', async () => {
    const { idb, vault, save } = await playedTown()
    storage.mode.full = true
    idb.mode.refuseWrites = true
    expect(await importSave(JSON.stringify(townSave(70, NOON - DAY)), SaveSystem.canLoad, vault)).toMatch(/wouldn't store/)
    storage.mode.full = false
    idb.mode.refuseWrites = false
    expect((await openGame(idb)).state.city.coins).toBe(coinsOf(save))
  })

  it("never deletes the newest save when a replacement fails: here it's only in IndexedDB", async () => {
    const { idb, vault } = await playedTown()
    // localStorage filled up, so the newest save went to IndexedDB alone.
    storage.mode.full = true
    const newest = townSave(2000, NOON + HOUR)
    await vault.write(asCopy(newest), NOON + HOUR)
    // An import now: localStorage is still full, and IndexedDB has no room
    // for another copy either, though deleting would work.
    idb.store.put = () => Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))
    expect(await importSave(JSON.stringify(townSave(70, NOON - DAY)), SaveSystem.canLoad, vault)).toMatch(/wouldn't store/)
    storage.mode.full = false
    expect((await openGame(idb)).state.city.coins).toBe(coinsOf(newest))
  })
})
