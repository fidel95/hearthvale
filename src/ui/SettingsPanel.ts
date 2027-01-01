import {
  describeSave,
  describeWhen,
  downloadText,
  importProblem,
  importSave,
  keepTown,
  parseSave,
  restoreBackup,
  startNewTown,
  unreadableBackup,
  type AutoSaver,
} from '../game/save'
import type { Backup, KeptWhy, SaveVault } from '../game/saveVault'
import { SaveSystem } from '../game/SaveSystem'
import { GRAPHICS_LABELS, GRAPHICS_NOTES, HOLIDAY_LABELS, HOLIDAY_NOTES, SEASON_LABELS, SEASON_NOTES, SETTING_LABELS, TIME_LABELS, TIME_NOTES, type GraphicsChoice, type SettingsStore, type SwitchSetting, type TimeChoice } from '../game/settings'
import type { HolidayChoice } from '../game/holiday'
import type { SeasonChoice } from '../game/seasons'
import { CREDITS } from './credits'
import { el } from './dom'
import { setText } from './icons'
import { Sheet, button } from './Sheet'

// Why a backup was kept, as the backups list says it (saveVault.ts).
const KEPT_LABELS: Record<KeptWhy, string> = {
  'new-town': 'before you started a new town',
  import: 'before you imported a town',
  restore: 'before you restored a backup',
  'set-aside': 'set aside when the game opened',
}

// The Settings sheet: switches, sound volume, the save (save now, export,
// import, backups to restore, keeping the storage, the unreadable backup),
// credits and starting over. It only sends choices to the settings store and
// the saver; Game applies what they mean.
export class SettingsPanel {
  private container: HTMLElement
  private settings: SettingsStore
  private saver: AutoSaver
  // The save's copy and backups in IndexedDB (null: this browser has none).
  private vault: SaveVault | null
  private toast: (message: string, kind?: 'info' | 'warn') => void
  private sheet: Sheet | null = null
  // What the game is drawing at right now (e.g. 'high'), for the Graphics row.
  private graphicsNow: () => string
  private graphicsNote = el('p', 'muted setting-note', '')
  // Filled in each time the sheet opens, since they change as you play.
  private backupList = el('div', 'backup-list')
  private keepLine = el('div', 'keep-storage')

  constructor(
    container: HTMLElement,
    settings: SettingsStore,
    saver: AutoSaver,
    vault: SaveVault | null,
    toast: (message: string, kind?: 'info' | 'warn') => void,
    graphicsNow: () => string,
  ) {
    this.container = container
    this.settings = settings
    this.saver = saver
    this.vault = vault
    this.toast = toast
    this.graphicsNow = graphicsNow
  }

  // Built the first time it opens, so the unreadable-save button reflects the
  // current state. The backups and the storage line are looked up every time.
  open() {
    this.sheet ??= this.build()
    this.showGraphicsNow()
    void this.showBackups()
    void this.showKeeping()
    this.sheet.open()
  }

  private showGraphicsNow() {
    this.graphicsNote.textContent = `${GRAPHICS_NOTES[this.settings.values.graphics]} Drawing at ${this.graphicsNow()} quality right now.`
  }

  private build(): Sheet {
    const sheet = new Sheet(this.container, '⚙️ Settings')
    for (const key of Object.keys(SETTING_LABELS) as SwitchSetting[]) {
      const row = el('label', 'setting-row')
      const box = el('input', '')
      box.type = 'checkbox'
      box.addEventListener('change', () => this.settings.set(key, box.checked))
      this.settings.onChange((s) => (box.checked = s[key]))
      row.append(el('span', '', SETTING_LABELS[key]), box)
      sheet.body.append(row)
    }
    // Volume: 0 mutes; the game is fully playable without sound.
    const volumeRow = el('label', 'setting-row')
    const volume = el('input', '')
    volume.type = 'range'
    volume.min = '0'
    volume.max = '1'
    volume.step = '0.1'
    volume.setAttribute('aria-label', 'Sound volume')
    volume.addEventListener('input', () => this.settings.set('soundVolume', Number(volume.value)))
    this.settings.onChange((s) => (volume.value = String(s.soundVolume)))
    volumeRow.append(el('span', '', '🔊 Sound volume (left = mute)'), volume)
    sheet.body.append(volumeRow)

    // Interface size, for small or large screens and easier reading.
    const sizeRow = el('label', 'setting-row')
    const size = el('input', '')
    size.type = 'range'
    size.min = '0.8'
    size.max = '1.3'
    size.step = '0.05'
    size.setAttribute('aria-label', 'Interface size')
    const sizeLabel = el('span', '', '')
    size.addEventListener('input', () => this.settings.set('uiScale', Number(size.value)))
    this.settings.onChange((s) => {
      size.value = String(s.uiScale)
      setText(sizeLabel, `🔠 Interface size: ${Math.round(s.uiScale * 100)}%`)
    })
    sizeRow.append(sizeLabel, size)
    sheet.body.append(sizeRow)

    // Graphics: how much detail to draw. A drop-down, since there are three choices.
    const graphicsRow = el('label', 'setting-row')
    const graphics = el('select', '')
    for (const [value, label] of Object.entries(GRAPHICS_LABELS)) {
      const option = el('option', '', label)
      option.value = value
      graphics.append(option)
    }
    graphics.addEventListener('change', () => {
      this.settings.set('graphics', graphics.value as GraphicsChoice)
      this.showGraphicsNow()
    })
    this.settings.onChange((s) => (graphics.value = s.graphics))
    graphicsRow.append(el('span', '', '🖼️ Graphics'), graphics)
    sheet.body.append(graphicsRow, this.graphicsNote)

    // Time of day: follow the player's clock, or hold one look. A drop-down too.
    const timeRow = el('label', 'setting-row')
    const time = el('select', '')
    for (const [value, label] of Object.entries(TIME_LABELS)) {
      const option = el('option', '', label)
      option.value = value
      time.append(option)
    }
    const timeNote = el('p', 'muted setting-note', '')
    time.addEventListener('change', () => this.settings.set('timeOfDay', time.value as TimeChoice))
    this.settings.onChange((s) => {
      time.value = s.timeOfDay
      timeNote.textContent = TIME_NOTES[s.timeOfDay]
    })
    timeRow.append(el('span', '', '🌗 Time of day'), time)
    sheet.body.append(timeRow, timeNote)

    // The season: follow the player's calendar, or hold one (seasons.ts).
    // The same kind of drop-down, with a note under it.
    const seasonRow = el('label', 'setting-row')
    const season = el('select', '')
    for (const [value, label] of Object.entries(SEASON_LABELS)) {
      const option = el('option', '', label)
      option.value = value
      season.append(option)
    }
    const seasonNote = el('p', 'muted setting-note', '')
    season.addEventListener('change', () => this.settings.set('season', season.value as SeasonChoice))
    this.settings.onChange((s) => {
      season.value = s.season
      seasonNote.textContent = `${SEASON_NOTES[s.season]} Crops planted in their season grow faster and give more.`
    })
    seasonRow.append(el('span', '', '🍂 Season'), season)
    sheet.body.append(seasonRow, seasonNote)

    // Holiday lights (holiday.ts): with the calendar, all year, or off.
    // The same kind of drop-down again.
    const holidayRow = el('label', 'setting-row')
    const holiday = el('select', '')
    for (const [value, label] of Object.entries(HOLIDAY_LABELS)) {
      const option = el('option', '', label)
      option.value = value
      holiday.append(option)
    }
    const holidayNote = el('p', 'muted setting-note', '')
    holiday.addEventListener('change', () => this.settings.set('holidayLights', holiday.value as HolidayChoice))
    this.settings.onChange((s) => {
      holiday.value = s.holidayLights
      holidayNote.textContent = HOLIDAY_NOTES[s.holidayLights]
    })
    holidayRow.append(el('span', '', '🎄 Holiday lights'), holiday)
    sheet.body.append(holidayRow, holidayNote)

    // Admin tools: cheats, behind a switch so nobody turns them on by accident.
    const adminRow = el('label', 'setting-row')
    const adminBox = el('input', '')
    adminBox.type = 'checkbox'
    adminBox.addEventListener('change', () => this.settings.set('admin', { ...this.settings.values.admin, enabled: adminBox.checked }))
    this.settings.onChange((s) => (adminBox.checked = s.admin.enabled))
    adminRow.append(el('span', '', '🛠️ Admin tools (cheats): money, levels, speed, free building'), adminBox)
    sheet.body.append(adminRow)

    // Saving: manual save, export and import.
    const saveNow = button(
      '💾 Save now',
      async () => this.toast((await this.saver.saveNow()) ? 'Saved.' : "Couldn't save: the browser isn't allowing it.", 'info'),
      'panel-button secondary',
    )
    const exportSave = button('⬇️ Export', () => {
      const day = new Date().toISOString().slice(0, 10)
      downloadText(`hearthvale-${day}.json`, JSON.stringify(this.saver.snapshot(), null, 2))
    }, 'panel-button secondary')
    const file = el('input', '')
    file.type = 'file'
    file.accept = 'application/json,.json'
    file.hidden = true
    file.addEventListener('change', async () => {
      const chosen = file.files?.[0]
      file.value = '' // so choosing the same file again still counts as a change
      if (!chosen) return
      const text = await chosen.text()
      // A file the game can't open changes nothing, so it needn't ask first.
      const problem = importProblem(text, SaveSystem.canLoad)
      if (problem) return this.toast(problem, 'warn')
      if (!confirm(`Replace your current town with the imported one? ${this.whereTheTownGoes()}`)) return
      await this.replaceTown('import', () => importSave(text, SaveSystem.canLoad, this.vault))
    })
    const importButton = button('⬆️ Import', () => file.click(), 'panel-button secondary')
    const tools = el('div', 'panel-buttons')
    tools.append(saveNow, exportSave, importButton, file)
    const backup = unreadableBackup()
    sheet.body.append(
      el('h3', 'level-subtitle', 'Your save'),
      el(
        'p',
        'muted',
        'Your town saves itself in this browser, on this device; nothing is sent anywhere. It keeps a second copy too, and a backup from each of the last 3 days you played. Clearing site data or private browsing deletes them all, so export a copy to keep it safe.',
      ),
      tools,
      el('h3', 'level-subtitle', 'Backups'),
      this.backupList,
      this.keepLine,
      ...(backup ? [button('Download the unreadable save that was set aside', () => downloadText('hearthvale-unreadable.json', backup), 'panel-button secondary')] : []),
      el('p', 'muted', CREDITS),
    )
    sheet.setButtons(button('Start a new town', () => this.newTown(), 'panel-button danger'))
    return sheet
  }

  // The backups in IndexedDB, newest first, each with a way back to it.
  private async showBackups() {
    if (!this.vault?.available) {
      this.backupList.replaceChildren(el('p', 'muted setting-note', "This browser can't keep backups, so export a copy now and then."))
      return
    }
    const backups = await this.vault.backups()
    if (!backups) {
      this.backupList.replaceChildren(el('p', 'muted setting-note', "The backups couldn't be read just now. Reloading the page usually helps."))
      return
    }
    const rows = backups.map((b) => this.backupRow(b))
    if (rows.length === 0) rows.push(el('p', 'muted setting-note', 'No backups yet. Each day, the first time your town saves, a backup is kept too.'))
    this.backupList.replaceChildren(...rows)
  }

  // One backup: when it was saved, why it was kept (if it wasn't a daily
  // one), a few words about the town, and Restore. One this version of the
  // game can't open (from a newer version, or damaged) can be downloaded.
  private backupRow(backup: Backup): HTMLElement {
    const save = parseSave(backup.text) // just to describe it; Restore checks it fully
    const title = describeWhen(backup.savedAt) + (backup.why ? ` · ${KEPT_LABELS[backup.why]}` : '')
    const words = el('div', 'backup-words')
    words.append(el('strong', '', title), el('span', 'muted', save ? describeSave(save) : "This version of the game can't open it."))
    const action = save
      ? button('Restore', () => this.restore(backup), 'panel-button secondary')
      : button('⬇️ Download', () => downloadText(`hearthvale-backup-${backup.savedAt}.json`, backup.text), 'panel-button secondary')
    const row = el('div', 'backup-row')
    row.append(words, action)
    return row
  }

  // Go back to a backup: the town now is kept as a backup itself, then the
  // page reloads into the restored town.
  private async restore(backup: Backup) {
    if (!parseSave(backup.text, SaveSystem.canLoad)) return this.toast("That backup can't be opened by this version of the game.", 'warn')
    if (!confirm(`Go back to your town as it was on ${describeWhen(backup.savedAt)}? ${this.whereTheTownGoes()}`)) return
    await this.replaceTown('restore', () => restoreBackup(backup, SaveSystem.canLoad, this.vault))
  }

  // What happens to the town you have now when it's replaced, for the
  // question asked first.
  private whereTheTownGoes(): string {
    return this.vault?.available
      ? 'Your town now will be kept in Backups, in case you change your mind.'
      : 'Your town now will be gone, so export it first if you want to keep it.'
  }

  // The steps every way of replacing the town takes (an import, a restored
  // backup, a new town), once the player has said yes:
  //   1. saving off, so the town now isn't saved again over the new one;
  //   2. the town now kept in Backups. If the browser won't keep it just
  //      then, the player is asked whether to go on without a backup;
  //   3. the change itself (change: an error message, or null if it worked),
  //      then a reload into the new town. If it didn't work, nothing changed:
  //      saving goes back on and the player is told why.
  private async replaceTown(why: KeptWhy, change: () => Promise<string | null>) {
    this.saver.disable()
    const kept = await keepTown(this.saver.snapshot(), this.vault, why)
    if (!kept && this.vault?.available && !confirm("The browser wouldn't keep a backup of your town just now. Go ahead anyway? (To keep a copy yourself, choose Cancel, then ⬇️ Export.)")) {
      this.saver.enable()
      return
    }
    const problem = await change()
    if (problem === null) return location.reload()
    this.saver.enable()
    this.toast(problem, 'warn')
  }

  // Whether the browser has agreed to keep the site's storage when the
  // device runs short of space. If it hasn't, a button asks it to. Pressing
  // it may show the browser's own question (Firefox does), which is fine
  // here: the player asked. The game only asks by itself where no question
  // can appear (keepStorageQuietly in saveVault.ts).
  private async showKeeping() {
    const storage = navigator.storage
    if (!storage || typeof storage.persisted !== 'function' || typeof storage.persist !== 'function') return this.keepLine.replaceChildren()
    const kept = await storage.persisted().catch(() => false)
    if (kept) return this.keepLine.replaceChildren(el('p', 'muted setting-note', '🔒 This browser has agreed to keep your town, even when the device is short of space.'))
    const ask = button('🔒 Ask the browser to keep my town', async () => {
      const ok = await storage.persist().catch(() => false)
      if (ok) this.toast('🔒 Your browser will keep your town, even when the device is short of space.')
      else this.toast('The browser said no for now (browsers decide this themselves). Installing the game usually helps; until then, export a copy now and then.', 'warn')
      void this.showKeeping()
    }, 'panel-button secondary')
    this.keepLine.replaceChildren(el('p', 'muted setting-note', "When a device is short of space, the browser may clear websites' storage, your town included, unless it has agreed to keep it."), ask)
  }

  // A new town: the town now is kept in Backups, then the page reloads and
  // starts afresh. It reloads even if the browser refused (storage blocked):
  // then nothing can be read back anyway, so a new town starts all the same.
  private async newTown() {
    const keeping = this.vault?.available ? ' A copy stays in Backups for a while, in case you change your mind.' : ' Export it first if you want to keep it.'
    if (!confirm(`Start a new town? Your current town will be deleted.${keeping}`)) return
    await this.replaceTown('new-town', async () => {
      await startNewTown(this.vault)
      return null
    })
  }
}
