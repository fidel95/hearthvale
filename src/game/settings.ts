import { Emitter } from './events'
import { isHolidayChoice, type HolidayChoice } from './holiday'
import { isSeasonChoice, type SeasonChoice } from './seasons'

// Player preferences, saved with the town. Each one is applied by whatever
// it affects (Game wires them up), so adding a setting means adding a field
// here, a row in the Settings sheet, and one line where it applies.

export interface Settings {
  alwaysGrid: boolean // tile grid lines on your land all the time (they always show while building)
  showPeople: boolean // residents walking around town
  showTraffic: boolean // cars, buses, trains and the army on the move
  confirmPurchases: boolean // the ✓ step before buying a building
  reduceMotion: boolean // no bobbing bubbles, floating pop-ups or waves
  music: boolean // gentle background music
  townSounds: boolean // the sea, birds, crickets, winter wind and the Clock Tower's chime (sound.ts)
  weather: boolean // rain (and in winter, snow) showers now and then
  disasters: boolean // tornados, lightning, floods, tsunamis and fires now and then
  roadOverlay: boolean // always show road networks (they show while building roads anyway)
  tips: boolean // one-time tips about newer features (tips.ts)
  uiScale: number // the size of the interface: 0.8 to 1.3
  graphics: GraphicsChoice // how much detail to draw (quality.ts)
  tiltShift: boolean // the "miniature" look: the top and bottom of the screen softly blurred (tiltShift.ts)
  timeOfDay: TimeChoice // the light and sky: following the player's clock, or held (timeOfDay.ts)
  season: SeasonChoice // the season: following the player's calendar, or held (seasons.ts)
  holidayLights: HolidayChoice // lights on the roofs and the sleigh: in the holidays, always or never (holiday.ts)
  soundVolume: number // 0 (muted) to 1
  admin: AdminSettings
}

// How much detail to draw: 'auto' lowers it on a slow phone to keep the game
// smooth (quality.ts), 'high' always draws everything, 'low' saves battery.
export type GraphicsChoice = 'auto' | 'high' | 'low'

export const GRAPHICS_LABELS: Record<GraphicsChoice, string> = {
  auto: 'Auto (recommended)',
  high: 'Best looks',
  low: 'Battery saver',
}

// What each choice does, shown under the drop-down.
export const GRAPHICS_NOTES: Record<GraphicsChoice, string> = {
  auto: 'Draws less detail on a slow phone, to keep things smooth.',
  high: 'Always sharp, with shadows and soft shade where things meet, even if a slow phone gets jumpy.',
  low: 'Fewer pixels and no shadows, to save battery.',
}

// The time of day: following the player's own clock, or held at one time.
export type TimeChoice = 'clock' | 'day' | 'evening' | 'night'

export const TIME_LABELS: Record<TimeChoice, string> = {
  clock: 'Follows your clock (recommended)',
  day: 'Always day',
  evening: 'Always golden hour',
  night: 'Always night',
}

// What each choice does, shown under the drop-down.
export const TIME_NOTES: Record<TimeChoice, string> = {
  clock: 'Sunrise, golden hour and night come with your own clock.',
  day: 'The sun stays high: bright daylight all the time.',
  evening: 'The warm, low light just before sunset, all the time.',
  night: 'A moonlit blue night with glowing windows and street lamps.',
}

// The season: following the player's own calendar, or held all year
// (seasons.ts). It replaced the old Snow mode switch: holding winter is snow
// mode.
export const SEASON_LABELS: Record<SeasonChoice, string> = {
  calendar: 'Follows your calendar (recommended)',
  spring: 'Always spring',
  summer: 'Always summer',
  fall: 'Always fall',
  winter: 'Always winter (snow)',
}

// What each choice does, shown under the drop-down.
export const SEASON_NOTES: Record<SeasonChoice, string> = {
  calendar: 'Northern seasons from your calendar: spring is March to May, summer June to August, fall September to November, winter December to February.',
  spring: 'Fresh green grass and the most showers, all year.',
  summer: 'Warm grass and long sunny spells, all year.',
  fall: 'Golden grass and long, steady showers, all year.',
  winter: 'Snow on the ground and trees, and snow showers, all year.',
}

// Holiday lights (holiday.ts): with the calendar, all year, or never.
export const HOLIDAY_LABELS: Record<HolidayChoice, string> = {
  auto: 'In the holidays (recommended)',
  always: 'All year',
  off: 'Off',
}

// What each choice does, shown under the drop-down.
export const HOLIDAY_NOTES: Record<HolidayChoice, string> = {
  auto: 'From 1 December to 6 January, homes and shops wear colored lights that glow after dark, and a sleigh visits instead of the UFO.',
  always: 'Colored lights on the homes and shops, and the sleigh instead of the UFO, all year round.',
  off: 'No lights on the roofs, and the UFO keeps visiting in the holidays.',
}

// Admin tools (cheats), off unless turned on in Settings.
export interface AdminSettings {
  enabled: boolean // show the 🛠️ button
  freeBuild: boolean // build anything for free, instantly, at any level
  infiniteEnergy: boolean
  instantTimers: boolean // everything is ready the moment it starts
  infiniteCoins: boolean // coins topped up to 1,000,000
  calendarSpeed: number // 1, 10, 60 or 600 times as fast
}

// The settings that are on/off switches, for the checkbox rows.
export type SwitchSetting = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]

export const DEFAULT_SETTINGS: Settings = {
  alwaysGrid: false,
  showPeople: true,
  showTraffic: true,
  confirmPurchases: true,
  reduceMotion: false,
  music: false,
  townSounds: true,
  weather: true,
  disasters: true,
  roadOverlay: false,
  tips: true,
  uiScale: 1,
  graphics: 'auto',
  tiltShift: false,
  timeOfDay: 'clock',
  season: 'calendar',
  holidayLights: 'auto',
  soundVolume: 0.6,
  admin: { enabled: false, freeBuild: false, infiniteEnergy: false, instantTimers: false, infiniteCoins: false, calendarSpeed: 1 },
}

export const SETTING_LABELS: Record<SwitchSetting, string> = {
  alwaysGrid: 'Always show the tile grid (it shows while building anyway)',
  showPeople: 'Show residents walking around',
  showTraffic: 'Show cars, buses, trains, planes and soldiers',
  confirmPurchases: 'Confirm (✓) before buying a building',
  reduceMotion: 'Reduce motion',
  music: 'Background music',
  townSounds: '🌊 Town sounds (sea, birds, crickets, the Clock Tower chime)',
  weather: 'Rain and snow showers',
  disasters: 'Disasters and fires (they damage, never destroy)',
  roadOverlay: '🛣️ Always show road networks',
  tips: '💡 Tips about new features',
  tiltShift: '📷 Miniature look (soft blur at the top and bottom)',
}

export class SettingsStore {
  values: Settings = { ...DEFAULT_SETTINGS }
  private events = new Emitter<Settings>()

  onChange(listener: (settings: Settings) => void) {
    this.events.on(listener)
    listener(this.values)
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.values[key] = value
    this.events.emit(this.values)
  }

  load(saved: Partial<Settings>) {
    // Snow mode became Settings → Season: a town that had snow mode on keeps
    // its snow by holding winter. The old switch itself isn't kept.
    const { snowMode, ...rest } = saved as Partial<Settings> & { snowMode?: unknown }
    // A season that isn't one of the choices (a damaged save) follows the calendar.
    const season = isSeasonChoice(rest.season) ? rest.season : snowMode === true ? 'winter' : 'calendar'
    // So does a holiday choice that isn't one (a save from before them, or a damaged one).
    const holidayLights = isHolidayChoice(rest.holidayLights) ? rest.holidayLights : 'auto'
    // Unknown or missing keys fall back to the defaults, so old saves and new settings both work.
    this.values = { ...DEFAULT_SETTINGS, ...rest, season, holidayLights, admin: { ...DEFAULT_SETTINGS.admin, ...saved.admin } }
    this.events.emit(this.values)
  }
}
