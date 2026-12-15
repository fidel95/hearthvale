import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryCopyStore, memoryNote } from '../tests/helpers'
import { BACKUP_DAYS, KEPT_TOWNS, SaveVault, VAULT_WAIT_MS, keepStorageQuietly, persistAsksNobody, type CopyStore, type SaveCopy } from './saveVault'

// The save's copy and backups in IndexedDB, with a stand-in for IndexedDB
// (tests run in plain Node, which has none).

const HOUR = 3600_000
const DAY = 24 * HOUR
// Noon on Tuesday 15 December 2026, on this computer's clock, so a few hours
// either way is still the same day.
const NOON = new Date(2026, 11, 15, 12).getTime()
const copy = (savedAt: number, text = `the town at ${savedAt}`): SaveCopy => ({ savedAt, text })
const keys = (data: Map<string, SaveCopy>, prefix: string) => [...data.keys()].filter((k) => k.startsWith(prefix)).sort()

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the copy in IndexedDB', () => {
  it('keeps every save, and hands the newest to the next game', async () => {
    const { store, data } = memoryCopyStore()
    const vault = new SaveVault(store, memoryNote())
    expect(await vault.latest()).toBeNull() // a first visit: nothing yet
    vault.startedFromSave(null)
    expect(await vault.write(copy(NOON), NOON)).toBe(true)
    expect(await vault.write(copy(NOON + 1000), NOON + 1000)).toBe(true)
    expect(data.get('latest')).toEqual(copy(NOON + 1000))
    expect(await new SaveVault(store, memoryNote()).latest()).toEqual(copy(NOON + 1000))
  })

  it("keeps each day's first save as that day's backup, for the 3 newest days", async () => {
    const { store, data } = memoryCopyStore()
    // Five days of play, three saves a day, and the game closed and opened
    // again between days (a new SaveVault each day, as each visit makes one).
    for (let day = 0; day < 5; day++) {
      const vault = new SaveVault(store, memoryNote())
      vault.startedFromSave((await vault.latest())?.savedAt ?? null)
      for (const hour of [0, 2, 5]) {
        const t = NOON + day * DAY + hour * HOUR
        await vault.write(copy(t), t)
      }
    }
    expect(keys(data, 'day:')).toEqual(['day:2026-12-17', 'day:2026-12-18', 'day:2026-12-19'])
    expect(keys(data, 'day:')).toHaveLength(BACKUP_DAYS)
    for (const [i, key] of keys(data, 'day:').entries()) expect(data.get(key)!.savedAt).toBe(NOON + (i + 2) * DAY) // noon: each day's first save
    expect(keys(data, 'kept:')).toEqual([]) // each day started from its own newest save: nothing to set aside
  })

  it('stores saves in the order they were made, even when IndexedDB is slow', async () => {
    const { store, data } = memoryCopyStore()
    // The first save takes 30 ms to store, the second is quick.
    let puts = 0
    const slow: CopyStore = {
      ...store,
      put: (key, c) => (key === 'latest' && puts++ === 0 ? new Promise((done) => setTimeout(done, 30)).then(() => store.put(key, c)) : store.put(key, c)),
    }
    const vault = new SaveVault(slow, memoryNote())
    vault.startedFromSave(null)
    await Promise.all([vault.write(copy(NOON), NOON), vault.write(copy(NOON + 1), NOON + 1)])
    expect(data.get('latest')!.savedAt).toBe(NOON + 1) // the newer one, not the slow older one
  })
})

describe('no copy is written over unseen', () => {
  it('writes over the town the game started from, or an older copy, without keeping it', async () => {
    for (const there of [NOON, NOON - HOUR]) {
      const { store, data } = memoryCopyStore()
      await store.put('latest', copy(there))
      const vault = new SaveVault(store, memoryNote())
      await vault.latest()
      vault.startedFromSave(NOON) // the town loaded (from localStorage, or this very copy)
      await vault.write(copy(NOON + 1000), NOON + 1000)
      expect(keys(data, 'kept:')).toEqual([])
    }
  })

  it("keeps a newer copy it couldn't see when the game started", async () => {
    const { store, data } = memoryCopyStore()
    await store.put('latest', copy(NOON + 500, 'the newest town'))
    const vault = new SaveVault(store, memoryNote())
    // IndexedDB didn't answer in time, so latest() was never answered, and
    // the game loaded an older town from localStorage.
    vault.startedFromSave(NOON)
    await vault.write(copy(NOON + 1000), NOON + 1000)
    const kept = keys(data, 'kept:').map((k) => data.get(k))
    expect(kept).toEqual([{ savedAt: NOON + 500, text: 'the newest town', why: 'set-aside' }])
    expect(data.get('latest')!.savedAt).toBe(NOON + 1000)
  })

  it('keeps any copy that was there when the game started a new town (it was unreadable)', async () => {
    const { store, data } = memoryCopyStore()
    await store.put('latest', copy(NOON - DAY, '{damaged'))
    const vault = new SaveVault(store, memoryNote())
    await vault.latest()
    vault.startedFromSave(null) // nothing could be loaded: a new town
    await vault.write(copy(NOON), NOON)
    expect(keys(data, 'kept:').map((k) => data.get(k)!.text)).toEqual(['{damaged'])
  })

  it("keeps a newer copy even when a whole visit couldn't reach IndexedDB (the note)", async () => {
    const { store, data, mode } = memoryCopyStore()
    const note = memoryNote()
    // Visit 1 saved only to IndexedDB at the end (localStorage was full):
    // IndexedDB has the town at +500, localStorage still the one at 0.
    await store.put('latest', copy(NOON + 500, 'visit 1, newest'))
    // Visit 2: IndexedDB doesn't answer at the start, so the game loads
    // localStorage's town (0), and IndexedDB stays out of reach all visit,
    // while localStorage works again and gets newer saves (+900).
    mode.hang = true
    const visit2 = new SaveVault(store, note)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const answer = visit2.latest()
    await vi.advanceTimersByTimeAsync(VAULT_WAIT_MS)
    expect(await answer).toBeNull()
    visit2.startedFromSave(NOON)
    expect(note.value).toBe(NOON) // where this visit started, in case IndexedDB stays out of reach
    const written = visit2.write(copy(NOON + 900), NOON + 900)
    await vi.advanceTimersByTimeAsync(VAULT_WAIT_MS)
    expect(await written).toBe(false)
    vi.useRealTimers()
    mode.hang = false
    // Visit 3: IndexedDB answers. localStorage's town (+900) is newer than
    // IndexedDB's (+500) and loads, but +500 is another line of play, so
    // before it's written over it's kept.
    const visit3 = new SaveVault(store, note)
    expect((await visit3.latest())!.savedAt).toBe(NOON + 500)
    visit3.startedFromSave(NOON + 900)
    await visit3.write(copy(NOON + 1000), NOON + 1000)
    expect(keys(data, 'kept:').map((k) => data.get(k)!.text)).toEqual(['visit 1, newest'])
    expect(note.value).toBeNull() // looked after: the note is gone
  })
})

describe('towns kept when replaced', () => {
  it('keeps the 3 most recent, whatever their age', async () => {
    const { store, data } = memoryCopyStore()
    const vault = new SaveVault(store, memoryNote())
    for (const [i, savedAt] of [50, 10, 40, 20, 30].entries()) expect(await vault.keep(copy(savedAt, `town ${i}`), 'import')).toBe(true)
    expect(keys(data, 'kept:')).toHaveLength(KEPT_TOWNS)
    expect(keys(data, 'kept:').map((k) => data.get(k)!.text)).toEqual(['town 2', 'town 3', 'town 4'])
  })

  it('puts another town in its place, or none, and lists everything newest first', async () => {
    const { store, data } = memoryCopyStore()
    const vault = new SaveVault(store, memoryNote())
    await vault.latest()
    vault.startedFromSave(null)
    await vault.write(copy(NOON), NOON)
    await vault.keep(copy(NOON + 10), 'restore')
    expect(await vault.replaceLatest(copy(NOON - DAY, 'restored'))).toBe(true)
    expect(data.get('latest')!.text).toBe('restored')
    expect(await vault.replaceLatest(null)).toBe(true) // a new town: nothing there
    expect(data.has('latest')).toBe(false)
    const list = await vault.backups()
    expect(list!.map((b) => [b.kind, b.savedAt, b.why])).toEqual([
      ['kept', NOON + 10, 'restore'],
      ['day', NOON, undefined],
    ])
  })

  it("leaves the old copy where it is if the new town can't be stored: it may be the newest save there is", async () => {
    const { store, data } = memoryCopyStore()
    await store.put('latest', copy(NOON, 'old town'))
    // A device too full for a new 'latest' (deleting would still work, as it does then).
    const full = new SaveVault({ ...store, put: (key, c) => (key === 'latest' ? Promise.reject(new Error('full')) : store.put(key, c)) }, memoryNote())
    await full.latest()
    full.startedFromSave(NOON)
    expect(await full.replaceLatest(copy(NOON - DAY, 'imported'))).toBe(false)
    expect(data.get('latest')!.text).toBe('old town')
  })

  it("after a town was replaced without it (markReplaced), doesn't load the old copy, and keeps it aside before writing over it", async () => {
    const { store, data } = memoryCopyStore()
    const note = memoryNote()
    await store.put('latest', copy(NOON + HOUR, 'the town before the import'))
    new SaveVault(store, note).markReplaced() // the import reached localStorage only
    const next = new SaveVault(store, note)
    expect(await next.latest()).toBeNull() // the newer-looking old town doesn't load...
    next.startedFromSave(NOON - DAY) // ...localStorage's imported town (an older file) does
    expect(note.value).not.toBeNull() // still noted until 'latest' is written over
    await next.write(copy(NOON + 2 * HOUR, 'the imported town, played on'), NOON + 2 * HOUR)
    expect(keys(data, 'kept:').map((k) => [data.get(k)!.text, data.get(k)!.why])).toEqual([['the town before the import', 'set-aside']])
    expect(data.get('latest')!.text).toBe('the imported town, played on')
    expect(note.value).toBeNull()
    // And with no IndexedDB at all, there's nothing to note.
    const noStore = memoryNote()
    new SaveVault(null, noStore).markReplaced()
    expect(noStore.value).toBeNull()
  })

  it("counts a save as stored once it's in, even if the day's backup then fails", async () => {
    const { store, data } = memoryCopyStore()
    const noBackups = new SaveVault({ ...store, put: (key, c) => (key.startsWith('day:') ? Promise.reject(new Error('full')) : store.put(key, c)) }, memoryNote())
    await noBackups.latest()
    noBackups.startedFromSave(null)
    expect(await noBackups.write(copy(NOON), NOON)).toBe(true)
    expect(data.get('latest')!.savedAt).toBe(NOON)
    expect(keys(data, 'day:')).toEqual([])
  })
})

describe("IndexedDB never holds the game up", () => {
  it('works on without IndexedDB, with one that refuses, and with one that never answers', async () => {
    const none = new SaveVault(null, memoryNote())
    expect(none.available).toBe(false)
    expect(await none.latest()).toBeNull()
    expect(await none.write(copy(NOON))).toBe(false)
    expect(await none.backups()).toBeNull() // Settings then says it can't keep backups

    const refusing = memoryCopyStore()
    refusing.mode.refuse = true
    const vault = new SaveVault(refusing.store, memoryNote())
    expect(vault.available).toBe(true)
    expect(await vault.latest()).toBeNull()
    expect(await vault.write(copy(NOON))).toBe(false)
    expect(await vault.keep(copy(NOON), 'new-town')).toBe(false)
    expect(await vault.backups()).toBeNull() // Settings: "couldn't be read just now"

    const silent = memoryCopyStore()
    silent.mode.hang = true
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const quiet = new SaveVault(silent.store, memoryNote())
    const answers = Promise.all([quiet.latest(), quiet.write(copy(NOON)), quiet.backups()])
    await vi.advanceTimersByTimeAsync(VAULT_WAIT_MS) // each gives up after VAULT_WAIT_MS
    await vi.advanceTimersByTimeAsync(VAULT_WAIT_MS)
    expect(await answers).toEqual([null, false, null])
  })
})

describe('asking the browser to keep the storage', () => {
  // A stand-in navigator: which browser (vendor), and its storage manager.
  function browser(vendor: string, persisted = false, agrees = true) {
    const persist = vi.fn(async () => agrees)
    return { vendor, storage: { persisted: vi.fn(async () => persisted), persist } as unknown as StorageManager, persist }
  }

  it('asks only where that never shows a prompt: Chromium and WebKit, not Firefox', async () => {
    expect(persistAsksNobody('Google Inc.')).toBe(true) // Chrome, Edge, Samsung Internet, …
    expect(persistAsksNobody('Apple Computer, Inc.')).toBe(true) // Safari, every iPhone browser
    expect(persistAsksNobody('')).toBe(false) // Firefox: it would ask the player
    for (const vendor of ['Google Inc.', 'Apple Computer, Inc.']) {
      const nav = browser(vendor)
      expect(await keepStorageQuietly(nav)).toBe(true)
      expect(nav.persist).toHaveBeenCalledOnce()
    }
    const firefox = browser('')
    expect(await keepStorageQuietly(firefox)).toBeNull()
    expect(firefox.persist).not.toHaveBeenCalled()
  })

  it("doesn't ask again once it's kept, says when the browser says no, and copes without the API", async () => {
    const kept = browser('', true)
    expect(await keepStorageQuietly(kept)).toBe(true)
    expect(kept.persist).not.toHaveBeenCalled()
    expect(await keepStorageQuietly(browser('Google Inc.', false, false))).toBe(false)
    expect(await keepStorageQuietly({ vendor: 'Google Inc.', storage: undefined as unknown as StorageManager })).toBeNull()
  })
})
