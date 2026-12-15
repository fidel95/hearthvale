import { dayKey } from './daily'

// The save's second home: the browser's IndexedDB.
//
// localStorage (save.ts) stays the main save. It's simple, and it's written
// at once, even while the page is closing. But it only holds about 5 MB, and
// a save that won't fit there would be lost. So every save is copied here
// too, a moment later. IndexedDB has far more room, and it keeps backups:
//
//   latest          a copy of the newest save (every save is written here)
//   day:2026-12-15  a backup: the first save of that day (the 3 newest days kept)
//   kept:<time>     a town that was replaced or set aside, by when that
//                   happened: by Start a new town, an import, a restored
//                   backup, or a copy the game found when it started but
//                   didn't load (the 3 most recent kept)
//
// When the game starts it loads the newer of localStorage's save and the
// latest copy here (readSave in save.ts). Settings lists the backups and can
// restore one (replaceTown in save.ts). One small note in localStorage covers
// the times IndexedDB was out of reach when it mattered (startedFromSave,
// markReplaced).
//
// Nothing here may stop the game. IndexedDB can be missing, refuse (private
// windows, a full device) or, on a few phones, never answer at all. So every
// answer comes within a time limit, and a failure just means "couldn't".

// One stored copy of a save: its text (the save file, exactly as localStorage
// holds it) and when it was saved. savedAt is kept beside the text, so it can
// be read even if the text is damaged.
export interface SaveCopy {
  savedAt: number
  text: string
  why?: KeptWhy // kept copies only: why it was kept
}

// Why a town was kept: what replaced it, or 'set-aside' for a copy the game
// found when it started but didn't load (damaged, from a newer version of
// the game, or newer than the save it loaded but out of reach just then).
export type KeptWhy = 'new-town' | 'import' | 'restore' | 'set-aside'

// A backup, as Settings lists it.
export interface Backup extends SaveCopy {
  key: string
  kind: 'day' | 'kept'
}

// Where the copies are kept: IndexedDB in the game (indexedDbStore below),
// a plain Map in the tests. Each method answers later (a Promise), because
// IndexedDB does its work in the background.
export interface CopyStore {
  get(key: string): Promise<SaveCopy | undefined>
  put(key: string, copy: SaveCopy): Promise<void>
  delete(key: string): Promise<void>
  keys(): Promise<string[]>
}

// A number kept in localStorage, for when IndexedDB was out of reach just
// when it mattered (startedFromSave, markReplaced). It says which copies in
// 'latest' aren't this town's own: those saved after it. A plain stand-in in
// the tests.
export interface VaultNote {
  get(): number | null
  set(value: number): void
  clear(): void
}

export const BACKUP_DAYS = 3 // daily backups kept
export const KEPT_TOWNS = 3 // replaced or set-aside towns kept
export const VAULT_WAIT_MS = 3000 // the longest the game waits for IndexedDB to answer

const LATEST = 'latest'
const DAY = 'day:'
const KEPT = 'kept:'
// The note after markReplaced: no copy in 'latest' is this town's own (every
// savedAt is after -1), and the copy there mustn't load.
const REPLACED = -1

export class SaveVault {
  private store: CopyStore | null
  private note: VaultNote
  // Copies in 'latest' saved up to this time are this town's own older
  // saves, fine to write over. null: none are (a new town).
  private baseline: number | null = null
  // What 'latest' held when the game started, until the first write has
  // looked after it. undefined: not looked at yet (IndexedDB didn't answer).
  private seen: SaveCopy | null | undefined = undefined
  // The day whose backup is known to be there, so it isn't looked for on
  // every save, only on the first save of each day.
  private backedUp: string | null = null
  // Changes happen one at a time, in the order asked, so an older save can
  // never land on top of a newer one.
  private queue: Promise<unknown> = Promise.resolve()
  // When a town was last kept, so two kept in the same millisecond still get
  // keys of their own.
  private lastKeptAt = 0

  // store: null when the browser has no IndexedDB; then every answer is "couldn't".
  constructor(store: CopyStore | null, note: VaultNote = localStorageNote()) {
    this.store = store
    this.note = note
  }

  // Whether this browser has IndexedDB at all (it may still refuse to use it).
  get available(): boolean {
    return this.store !== null
  }

  // The newest copy, for the game to start from (null: none, or IndexedDB
  // didn't answer in time). Asked once, before the game starts.
  async latest(): Promise<SaveCopy | null> {
    if (!this.store) return null
    try {
      const copy = (await withinTime(this.store.get(LATEST))) ?? null
      this.seen = copy
      // The town was replaced while IndexedDB was out of reach (markReplaced):
      // this copy is the old town, so it mustn't load. It's kept aside
      // before it's written over, like any copy that isn't this town's.
      return this.note.get() === REPLACED ? null : copy
    } catch (err) {
      console.warn("Couldn't read the save's copy in IndexedDB", err)
      return null
    }
  }

  // The game says which save it started from (its savedAt; null for a new
  // town). Copies in 'latest' saved up to then are its own older saves.
  //
  // A note in localStorage covers a rare case. If IndexedDB didn't answer
  // when the game started, the game loaded localStorage's save without
  // seeing IndexedDB's copy, which may be newer. If IndexedDB then stays out
  // of reach all session, localStorage's saves go on getting newer, and next
  // time they'd look newer than that copy and win, though the copy is
  // another line of play. The note remembers where this session started (the
  // earliest, if there's a note already), so whichever session first reaches
  // IndexedDB keeps that copy. The note doesn't count against the very copy
  // this session loaded: that one is this town's own. (After markReplaced
  // the note is -1, so no copy in 'latest' counts as this town's.)
  startedFromSave(savedAt: number | null) {
    const note = this.note.get()
    const own = note === null || this.seen?.savedAt === savedAt
    this.baseline = savedAt === null ? null : own ? savedAt : Math.min(savedAt, note)
    if (this.seen === undefined) this.note.set(Math.min(this.baseline ?? 0, note ?? Infinity))
  }

  // The town was replaced (Start a new town, an import, a restored backup)
  // in localStorage, but IndexedDB couldn't be changed, so its copy is still
  // the old town, which may look newer. The note tells the next visit not to
  // load it, and to keep it aside before writing over it.
  markReplaced() {
    if (this.store) this.note.set(REPLACED)
  }

  // Copy a save here (every save). It also becomes today's backup if it's the
  // day's first. Resolves true once it's stored, false if it couldn't be.
  write(copy: SaveCopy, now = Date.now()): Promise<boolean> {
    return this.inTurn(async (store) => {
      await this.lookAfterWhatWasThere(store)
      await withinTime(store.put(LATEST, copy))
      this.note.clear() // 'latest' is this town's own now: nothing left to look after
      // The day's backup is extra: if it can't be made, the save itself is
      // still in, and the next save tries the backup again.
      await this.backUpDay(store, copy, now).catch((err) => console.warn("Couldn't make today's backup in IndexedDB", err))
    })
  }

  // Make the day's backup, if this is the day's first save.
  private async backUpDay(store: CopyStore, copy: SaveCopy, now: number) {
    const day = dayKey(new Date(now))
    if (this.backedUp === day) return
    if (!(await withinTime(store.get(DAY + day)))) {
      await withinTime(store.put(DAY + day, copy))
      await this.prune(store)
    }
    this.backedUp = day
  }

  // Keep a town that's about to be replaced (Start a new town, an import, a
  // restored backup), so a change of mind can be undone from Settings.
  keep(copy: SaveCopy, why: KeptWhy): Promise<boolean> {
    return this.inTurn((store) => this.putKept(store, copy, why))
  }

  // Put another town in 'latest' (an import or a restored backup), or none
  // (copy null: a new town). Resolves true if 'latest' now holds the new
  // town (or nothing, for a new town). If not, the old copy is left where it
  // is: it may be the newest save there is (see replaceTown in save.ts).
  replaceLatest(copy: SaveCopy | null): Promise<boolean> {
    return this.inTurn(async (store) => {
      await this.lookAfterWhatWasThere(store)
      await withinTime(copy ? store.put(LATEST, copy) : store.delete(LATEST))
      this.note.clear()
    })
  }

  // Every backup (daily and kept), newest first, for Settings. null if
  // IndexedDB couldn't be read just now (or isn't there at all).
  async backups(): Promise<Backup[] | null> {
    if (!this.store) return null
    try {
      const list: Backup[] = []
      for (const key of await withinTime(this.store.keys())) {
        if (!key.startsWith(DAY) && !key.startsWith(KEPT)) continue
        const copy = await withinTime(this.store.get(key))
        if (copy) list.push({ ...copy, key, kind: key.startsWith(DAY) ? 'day' : 'kept' })
      }
      return list.sort((a, b) => b.savedAt - a.savedAt)
    } catch (err) {
      console.warn("Couldn't list the save's backups in IndexedDB", err)
      return null
    }
  }

  // Run one change on the store, after any that came before it. Resolves
  // true if it worked, false if it failed or IndexedDB isn't there.
  private inTurn(change: (store: CopyStore) => Promise<void>): Promise<boolean> {
    const store = this.store
    if (!store) return Promise.resolve(false)
    const run = this.queue.then(
      () => change(store).then(() => true),
    ).catch((err) => {
      console.warn("Couldn't update the save's copy in IndexedDB", err)
      return false
    })
    this.queue = run
    return run
  }

  // Before 'latest' is first written over, look at what it holds. If that's
  // the town the game started from, or older, it's fine to replace. Anything
  // else (a newer copy the game couldn't reach when it started, a damaged
  // one, one from a newer version of the game, or any copy at all when the
  // game started a new town) is kept first, so no save is ever lost.
  // (The note, if any, is cleared once 'latest' has been written over.)
  private async lookAfterWhatWasThere(store: CopyStore) {
    if (this.seen === undefined) this.seen = (await withinTime(store.get(LATEST))) ?? null
    const old = this.seen
    if (old && !(this.baseline !== null && old.savedAt <= this.baseline)) await this.putKept(store, old, 'set-aside')
    this.seen = null // looked after: later writes needn't look again
  }

  // Store a kept town under the time it was kept, then drop the oldest. The
  // town must be stored (or this fails); dropping old ones can wait.
  private async putKept(store: CopyStore, copy: SaveCopy, why: KeptWhy) {
    const keptAt = Math.max(Date.now(), this.lastKeptAt + 1)
    this.lastKeptAt = keptAt
    await withinTime(store.put(KEPT + keptAt, { savedAt: copy.savedAt, text: copy.text, why }))
    await this.prune(store).catch((err) => console.warn("Couldn't tidy the save's backups in IndexedDB", err))
  }

  // Keep only the newest BACKUP_DAYS daily backups and KEPT_TOWNS kept towns.
  private async prune(store: CopyStore) {
    const keys = await withinTime(store.keys())
    // 'day:2026-12-15' keys sort by date as plain text, newest last.
    const days = keys.filter((k) => k.startsWith(DAY)).sort().reverse()
    const kept = keys.filter((k) => k.startsWith(KEPT)).sort((a, b) => keptTime(b) - keptTime(a))
    for (const key of [...days.slice(BACKUP_DAYS), ...kept.slice(KEPT_TOWNS)]) await withinTime(store.delete(key))
  }
}

// When a town was kept, from its 'kept:<time>' key, to sort the newest first.
function keptTime(key: string): number {
  return Number(key.slice(KEPT.length)) || 0
}

// The note (see startedFromSave), in localStorage. Like every localStorage
// call it can throw (blocked storage); then there's simply no note.
export function localStorageNote(key = 'hearthvale.save.unchecked'): VaultNote {
  return {
    get: () => {
      try {
        const value = localStorage.getItem(key)
        return value === null ? null : Number(value)
      } catch {
        return null
      }
    },
    set: (value) => {
      try {
        localStorage.setItem(key, String(value))
      } catch {
        // Nowhere to keep it.
      }
    },
    clear: () => {
      try {
        localStorage.removeItem(key)
      } catch {
        // Nothing to clear.
      }
    },
  }
}

// IndexedDB can fail to answer at all on a few phones: give up after
// VAULT_WAIT_MS rather than wait forever.
function withinTime<T>(work: Promise<T>, ms = VAULT_WAIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB took too long to answer')), ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

// The real store: one IndexedDB database, "hearthvale", with one table (IndexedDB
// calls it an "object store"), "saves", holding copies by key. Opened the
// first time it's needed. null if this browser has no IndexedDB.
export function indexedDbStore(name = 'hearthvale'): CopyStore | null {
  let factory: IDBFactory
  try {
    // Some browsers throw just for looking, when site data is blocked.
    if (typeof indexedDB === 'undefined' || !indexedDB) return null
    factory = indexedDB
  } catch {
    return null
  }
  const TABLE = 'saves'
  let opening: Promise<IDBDatabase> | null = null
  const open = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const failed = (err: unknown) => {
        opening = null // try again next time: it may work then
        reject(err)
      }
      try {
        const request = factory.open(name, 1)
        // The very first time: make the table.
        request.onupgradeneeded = () => request.result.createObjectStore(TABLE)
        request.onsuccess = () => {
          const db = request.result
          // Another tab, running a newer version of the game, wants to change
          // the database: close this connection so it isn't kept waiting.
          db.onversionchange = () => {
            db.close()
            opening = null
          }
          resolve(db)
        }
        request.onerror = () => failed(request.error)
      } catch (err) {
        failed(err)
      }
    }))
  // One request in a transaction of its own, answered once the transaction
  // is complete (so a put has really been stored when it says so).
  const run = <T>(mode: IDBTransactionMode, ask: (table: IDBObjectStore) => IDBRequest<T>) =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(TABLE, mode)
          const request = ask(tx.objectStore(TABLE))
          tx.oncomplete = () => resolve(request.result)
          tx.onerror = () => reject(tx.error ?? request.error)
          tx.onabort = () => reject(tx.error ?? new Error('IndexedDB stopped the change'))
        }),
    )
  return {
    get: (key) => run('readonly', (t) => t.get(key) as IDBRequest<SaveCopy | undefined>),
    put: (key, copy) => run('readwrite', (t) => t.put(copy, key)).then(() => undefined),
    delete: (key) => run('readwrite', (t) => t.delete(key)).then(() => undefined),
    keys: () => run('readonly', (t) => t.getAllKeys()).then((keys) => keys.map(String)),
  }
}

// Browsers may clear a site's storage when the device runs short of space,
// unless the site asked to keep it ("persistent storage") and the browser
// agreed. Chromium browsers (Chrome, Edge, Samsung Internet, …) and WebKit
// (Safari, and every browser on an iPhone or iPad) decide that by
// themselves, without asking the player. Firefox shows the player a
// permission prompt instead, so there the game only asks when the player
// presses the button in Settings. navigator.vendor tells them apart:
// Chromium says "Google Inc.", WebKit "Apple Computer, Inc.", Firefox nothing.
export function persistAsksNobody(vendor: string): boolean {
  return vendor === 'Google Inc.' || vendor === 'Apple Computer, Inc.'
}

// Ask the browser to keep this site's storage, but only where that can
// never show the player a prompt. Resolves true if the storage is kept,
// false if the browser said no, and null if it wasn't asked (no way to ask
// quietly) or can't say.
export async function keepStorageQuietly(nav: Pick<Navigator, 'storage' | 'vendor'> = navigator): Promise<boolean | null> {
  const storage = nav.storage
  if (!storage || typeof storage.persist !== 'function' || typeof storage.persisted !== 'function') return null
  try {
    if (await storage.persisted()) return true
    if (!persistAsksNobody(nav.vendor)) return null
    return await storage.persist()
  } catch {
    return null
  }
}
