import { clearSave, downloadText, importSave, unreadableBackup, type AutoSaver } from '../game/save'
import { SaveSystem } from '../game/SaveSystem'
import { GRAPHICS_LABELS, GRAPHICS_NOTES, SETTING_LABELS, TIME_LABELS, TIME_NOTES, type GraphicsChoice, type SettingsStore, type SwitchSetting, type TimeChoice } from '../game/settings'
import { el } from './dom'
import { Sheet, button } from './Sheet'

// The Settings sheet: switches, sound volume, the save (save now, export,
// import, the unreadable backup), credits and starting over. It only sends
// choices to the settings store and the saver; Game applies what they mean.
export class SettingsPanel {
  private container: HTMLElement
  private settings: SettingsStore
  private saver: AutoSaver
  private toast: (message: string, kind?: 'info' | 'warn') => void
  private sheet: Sheet | null = null
  // What the game is drawing at right now (e.g. 'high'), for the Graphics row.
  private graphicsNow: () => string
  private graphicsNote = el('p', 'muted setting-note', '')

  constructor(container: HTMLElement, settings: SettingsStore, saver: AutoSaver, toast: (message: string, kind?: 'info' | 'warn') => void, graphicsNow: () => string) {
    this.container = container
    this.settings = settings
    this.saver = saver
    this.toast = toast
    this.graphicsNow = graphicsNow
  }

  // Built the first time it opens, so the backup button reflects the current state.
  open() {
    this.sheet ??= this.build()
    this.showGraphicsNow()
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
      sizeLabel.textContent = `🔠 Interface size: ${Math.round(s.uiScale * 100)}%`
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

    // Admin tools: cheats, behind a switch so nobody turns them on by accident.
    const adminRow = el('label', 'setting-row')
    const adminBox = el('input', '')
    adminBox.type = 'checkbox'
    adminBox.addEventListener('change', () => this.settings.set('admin', { ...this.settings.values.admin, enabled: adminBox.checked }))
    this.settings.onChange((s) => (adminBox.checked = s.admin.enabled))
    adminRow.append(el('span', '', '🛠️ Admin tools (cheats): money, levels, speed, free building'), adminBox)
    sheet.body.append(adminRow)

    // Saving: manual save, export and import.
    const saveNow = button('💾 Save now', () => this.toast(this.saver.saveNow() ? 'Saved.' : "Couldn't save: the browser isn't allowing it.", 'info'), 'panel-button secondary')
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
      if (!chosen) return
      if (!confirm('Replace your current town with the imported one?')) return
      const problem = importSave(await chosen.text(), SaveSystem.canLoad)
      if (problem) this.toast(problem, 'warn')
      else {
        this.saver.disable() // don't overwrite the import on the way out
        location.reload()
      }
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
        'Your town saves itself in this browser, on this device; nothing is sent anywhere. Clearing site data or private browsing deletes it, so export a copy to keep it safe.',
      ),
      tools,
      ...(backup ? [button('Download the unreadable save that was set aside', () => downloadText('hearthvale-unreadable.json', backup), 'panel-button secondary')] : []),
      el('p', 'muted', 'Models by Kenney (kenney.nl), CC0: the City Kits, Car Kit, Nature Kit, Mini Forest and Mini Characters, and the Polyfork construction kit (CC BY 4.0), among others. Sounds are made by the game. Built with three.js.'),
    )
    sheet.setButtons(button('Start a new town', () => this.newTown(), 'panel-button danger'))
    return sheet
  }

  private newTown() {
    if (!confirm('Start a new town? Your current town will be deleted.')) return
    this.saver.disable()
    clearSave()
    location.reload()
  }
}
