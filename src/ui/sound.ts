// Sound effects and optional music, all made in the browser with the Web
// Audio API: short tones with an envelope, no sound files. That keeps them
// original (nothing to license), tiny, and working offline.
//
// Browsers only allow audio after the player has interacted with the page,
// so the audio context starts on the first tap or key press.
//
// Besides the effects, the town has quiet sounds of its own ("town sounds",
// with their own switch in Settings): the sea, birds by day, crickets at
// night, the wind in winter, and the Clock Tower's chime on the hour.

import type { Season } from '../game/seasons'

export type SoundName =
  | 'click'
  | 'place'
  | 'collect'
  | 'harvest'
  | 'levelup'
  | 'error'
  | 'ship'
  | 'poof' // a building removed or put away in storage
  | 'pat' // seeds patted into a field
  | 'fanfare' // a quest complete
  | 'gift' // the daily gift
  | 'civic' // a civic upgrade bought
  | 'ufo' // the UFO's visitors leave a gift

// A wave for an oscillator, or 'noise': a hiss (random samples), filtered
// round the note's frequency. Noise makes the sounds that aren't notes: a
// puff of dust, a pat of soil, the sea.
export type Wave = OscillatorType | 'noise'

// Each sound as a list of notes: [frequency in Hz, start in seconds, length,
// wave, glide, loudness]. glide: a frequency the note slides to by its end
// (a "whoop"); loudness: 0 to 1 (1 if left out).
export type Note = [number, number, number, Wave?, number?, number?]
export const SOUNDS: Record<SoundName, Note[]> = {
  click: [[880, 0, 0.04, 'triangle']],
  place: [
    [196, 0, 0.12, 'square'],
    [392, 0.06, 0.18, 'triangle'],
  ],
  collect: [
    [1318, 0, 0.08, 'triangle'],
    [1760, 0.07, 0.14, 'triangle'],
  ],
  harvest: [
    [523, 0, 0.1, 'triangle'],
    [659, 0.08, 0.1, 'triangle'],
    [784, 0.16, 0.16, 'triangle'],
  ],
  levelup: [
    [523, 0, 0.14, 'triangle'],
    [659, 0.12, 0.14, 'triangle'],
    [784, 0.24, 0.14, 'triangle'],
    [1046, 0.36, 0.4, 'triangle'],
  ],
  error: [
    [180, 0, 0.12, 'sawtooth'],
    [140, 0.1, 0.16, 'sawtooth'],
  ],
  ship: [
    [110, 0, 0.6, 'sawtooth'],
    [147, 0, 0.6, 'sine'],
  ],
  // A soft puff of dust: a hiss sliding down from high to low, and a low thud.
  poof: [
    [1800, 0, 0.35, 'noise', 300, 0.6],
    [120, 0, 0.12, 'sine', 70, 0.5],
  ],
  // Two soft pats of soil: short, low, muffled hisses.
  pat: [
    [500, 0, 0.07, 'noise', undefined, 0.8],
    [420, 0.11, 0.08, 'noise', undefined, 0.7],
  ],
  // Ta-ta-ta-taaa: three quick notes up, then a long chord.
  fanfare: [
    [392, 0, 0.12, 'square', undefined, 0.35],
    [392, 0.13, 0.12, 'square', undefined, 0.35],
    [392, 0.26, 0.12, 'square', undefined, 0.35],
    [523, 0.4, 0.7, 'triangle', undefined, 0.6],
    [659, 0.4, 0.7, 'triangle', undefined, 0.45],
    [784, 0.4, 0.7, 'triangle', undefined, 0.4],
  ],
  // A music box: a little tune up, sparkling at the end.
  gift: [
    [1047, 0, 0.3, 'sine'],
    [1319, 0.1, 0.3, 'sine'],
    [1568, 0.2, 0.3, 'sine'],
    [2093, 0.3, 0.5, 'sine', undefined, 0.8],
    [2637, 0.45, 0.4, 'sine', undefined, 0.4],
  ],
  // A proud, steady bell-like chord: the town hall's stamp of approval.
  civic: [
    [262, 0, 0.9, 'triangle'],
    [330, 0.08, 0.85, 'triangle', undefined, 0.8],
    [392, 0.16, 0.8, 'triangle', undefined, 0.8],
    [524, 0.16, 0.8, 'sine', undefined, 0.5],
  ],
  // Out of this world: wobbling sine whoops, up and down.
  ufo: [
    [500, 0, 0.35, 'sine', 1400],
    [1400, 0.3, 0.35, 'sine', 600],
    [600, 0.6, 0.35, 'sine', 1600],
    [1600, 0.9, 0.5, 'sine', 400, 0.8],
  ],
}

// ---- The Clock Tower's chime

// A bell: a deep note with a fainter, higher ring above it (real bells ring
// with several notes at once; 2.76 times the note is a bell's typical ring).
function bell(freq: number, at: number, loudness: number): Note[] {
  return [
    [freq, at, 2.4, 'sine', undefined, loudness],
    [freq * 2.76, at, 0.9, 'sine', undefined, loudness * 0.35],
  ]
}

// The chime on the hour: the four notes of a quarter chime (Westminster's,
// as on Big Ben), then the hour bell, once for each hour (1 to 12: 13:00
// is one strike, midnight twelve).
export function chimeNotes(hour: number): Note[] {
  const tune = [330, 415, 370, 247] // E, G sharp, F sharp, low B
  const notes = tune.flatMap((f, i) => bell(f, i * 0.55, 0.5))
  const strikes = hour % 12 || 12
  const start = tune.length * 0.55 + 0.9
  for (let i = 0; i < strikes; i++) notes.push(...bell(165, start + i * 1.2, 0.6))
  return notes
}

// Which hour the clock just struck, from the hour shown in the last frame and
// now (hours as 0 to 24 numbers, like 13.5 for half past one), or null. It
// strikes only when the time moves on a little at a time, as a clock does:
// not on the first frame, nor when the time-lapse sweeps through the hours
// after the time of day changes in Settings.
export function hourStruck(before: number, now: number): number | null {
  if (Number.isNaN(before) || Number.isNaN(now)) return null
  const step = (((now - before) % 24) + 24) % 24 // forward, round midnight
  if (step === 0 || step > 0.01) return null
  return Math.floor(before) === Math.floor(now) ? null : Math.floor(now) % 24
}

// ---- Town sounds

// How loud each of the town's sounds is (0 to 1).
export interface AmbienceMix {
  sea: number // waves on the shore, always
  wind: number // a soft wind, in winter
  birds: number // songbirds, by day (not in winter or rain)
  crickets: number // at night (not in winter or rain)
}

export const SILENT: AmbienceMix = { sea: 0, wind: 0, birds: 0, crickets: 0 }

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

// The mix for a moment. daylight: 1 at noon, 0 at night (Game: 1 minus the
// window glow); snowCover: how much snow lies on the ground (0 to 1).
// A snowy winter has no crickets or summer birds: just the sea and wind.
// Rain hushes the birds and crickets (the rain has its own sound).
export function ambienceMix(at: { daylight: number; season: Season; snowCover: number; raining: boolean }): AmbienceMix {
  const winter = at.season === 'winter' || at.snowCover > 0.3
  const hushed = winter || at.raining
  return {
    sea: 1,
    wind: winter ? 1 : 0,
    // Full from mid-morning; at dawn and golden hour, a few.
    birds: hushed ? 0 : clamp01((at.daylight - 0.5) / 0.4) * (at.season === 'fall' ? 0.5 : 1),
    // From dusk on; spring nights are quieter (crickets grow up over summer).
    crickets: hushed ? 0 : clamp01((0.5 - at.daylight) / 0.3) * (at.season === 'spring' ? 0.5 : 1),
  }
}

// A bird's call: two to four quick chirps, each a little whistle sliding up
// or down. random: Math.random, or a stand-in in tests.
export function birdCall(random: () => number): Note[] {
  const notes: Note[] = []
  const pitch = 2200 + random() * 1600
  const count = 2 + Math.floor(random() * 3)
  const up = random() < 0.5
  for (let i = 0; i < count; i++) {
    const f = pitch * (1 + (random() - 0.5) * 0.15)
    notes.push([f, i * 0.13, 0.08, 'sine', up ? f * 1.3 : f * 0.75, 0.5])
  }
  return notes
}

// A cricket's trill: a few very short, high pulses in a quick row.
export function cricketTrill(random: () => number): Note[] {
  const f = 4300 + random() * 500
  const pulses = 3 + Math.floor(random() * 3)
  return Array.from({ length: pulses }, (_, i): Note => [f, i * 0.045, 0.03, 'sine', undefined, 0.35])
}

// A calm pentatonic scale for the background music.
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659]

export class Sound {
  volume = 0.6 // 0 to 1; 0 is muted
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private musicTimer: number | undefined
  // When each sound last started (audio clock seconds), so a burst of the
  // same event (ten road tiles removed at once) plays it once, not ten times.
  private lastPlayed = new Map<SoundName, number>()
  private noise: AudioBuffer | null = null // two seconds of hiss, shared

  constructor() {
    // Start (or resume) the audio context on the first interaction.
    const unlock = () => {
      if (!this.context) {
        this.context = new AudioContext()
        this.master = this.context.createGain()
        this.master.connect(this.context.destination)
        this.setVolume(this.volume)
        this.applyMix() // the town sounds, if the game set a mix before the first tap
      }
      void this.context.resume()
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    // Quiet while the tab is hidden.
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return
      if (document.visibilityState === 'hidden') void this.context.suspend()
      else void this.context.resume()
    })
  }

  setVolume(volume: number) {
    this.volume = volume
    if (this.master) this.master.gain.value = volume * 0.25 // keep effects gentle
  }

  play(name: SoundName) {
    const ctx = this.context
    if (!ctx || !this.master || this.volume === 0 || ctx.state !== 'running') return
    const now = ctx.currentTime
    const last = this.lastPlayed.get(name)
    if (last !== undefined && now - last < 0.08) return // it's already playing
    this.lastPlayed.set(name, now)
    this.notes(SOUNDS[name], 1)
  }

  // The Clock Tower strikes the hour (Game calls this when one is built).
  chime(hour: number) {
    const ctx = this.context
    if (!ctx || !this.master || this.volume === 0 || ctx.state !== 'running' || !this.ambienceOn) return
    this.notes(chimeNotes(hour), 0.6)
  }

  // Play a list of notes, starting now, at a loudness (0 to 1).
  private notes(list: Note[], loudness: number) {
    const now = this.context!.currentTime
    for (const [freq, start, length, wave = 'sine', glide, loud = 1] of list) this.tone(freq, now + start, length, wave, loudness * loud, glide)
  }

  // ---- Town sounds: the sea and wind are steady hisses whose loudness
  // follows the mix; birds and crickets call now and then, more often the
  // louder they are in the mix. All go through the master volume, so they
  // follow the volume slider and mute with it.
  private ambienceOn = true
  private mix: AmbienceMix = SILENT
  private sea: GainNode | null = null
  private wind: GainNode | null = null
  private ambienceTimer: number | undefined

  // On or off (the Settings switch). Off fades them out and stops the calls.
  setAmbienceOn(on: boolean) {
    this.ambienceOn = on
    this.applyMix()
    window.clearInterval(this.ambienceTimer)
    if (!on) return
    // Four times a second: maybe a bird or a cricket calls.
    this.ambienceTimer = window.setInterval(() => {
      const ctx = this.context
      if (!ctx || ctx.state !== 'running' || this.volume === 0) return
      if (Math.random() < this.mix.birds * 0.12) this.notes(birdCall(Math.random), 0.22)
      if (Math.random() < this.mix.crickets * 0.5) this.notes(cricketTrill(Math.random), 0.2)
    }, 250)
  }

  // The mix for now (Game sets it every frame; only a real change does anything).
  setAmbience(mix: AmbienceMix) {
    const m = this.mix
    if (Math.abs(m.sea - mix.sea) + Math.abs(m.wind - mix.wind) + Math.abs(m.birds - mix.birds) + Math.abs(m.crickets - mix.crickets) < 0.02) return
    this.mix = { ...mix }
    this.applyMix()
  }

  private applyMix() {
    const ctx = this.context
    if (!ctx || !this.master) return
    // Made the first time they're needed: each a looping hiss through a filter.
    // The sea: a low rumble that swells and fades, like waves coming in.
    this.sea ??= this.hiss('lowpass', 420, 0.06)
    // The wind: a breathier hiss, its pitch drifting slowly.
    this.wind ??= this.hiss('bandpass', 700, 0.11)
    const on = this.ambienceOn ? 1 : 0
    this.sea.gain.setTargetAtTime(this.mix.sea * on * 0.12, ctx.currentTime, 1.5)
    this.wind.gain.setTargetAtTime(this.mix.wind * on * 0.06, ctx.currentTime, 1.5)
  }

  // A looping hiss through a filter round `freq`, its loudness swelling
  // `swell` times a second (a slow oscillator nudging the gain). Starts silent.
  private hiss(type: BiquadFilterType, freq: number, swell: number): GainNode {
    const ctx = this.context!
    const source = ctx.createBufferSource()
    source.buffer = this.noiseBuffer()
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    const level = ctx.createGain()
    level.gain.value = 0
    const wave = ctx.createGain() // the swell: 0.4 to 1.6 times as loud
    wave.gain.value = 1
    const lfo = ctx.createOscillator()
    lfo.frequency.value = swell
    const depth = ctx.createGain()
    depth.gain.value = 0.6
    lfo.connect(depth).connect(wave.gain)
    source.connect(filter).connect(wave).connect(level).connect(this.master!)
    source.start()
    lfo.start()
    return level
  }

  private noiseBuffer(): AudioBuffer {
    const ctx = this.context!
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    return this.noise
  }

  // Music: a soft note from the scale every so often, never the same tune twice.
  setMusic(on: boolean) {
    window.clearInterval(this.musicTimer)
    if (!on) return
    this.musicTimer = window.setInterval(() => {
      const ctx = this.context
      if (!ctx || ctx.state !== 'running' || this.volume === 0) return
      const note = SCALE[Math.floor(Math.random() * SCALE.length)]
      this.tone(note / 2, ctx.currentTime, 1.6, 'sine', 0.35)
      if (Math.random() < 0.4) this.tone(note, ctx.currentTime + 0.4, 1.2, 'sine', 0.2)
    }, 900)
  }

  // Rain: soft noise, filtered so it hisses gently, at a level from 0 (none) to 1.
  private rain: GainNode | null = null
  setRain(level: number) {
    const ctx = this.context
    if (!ctx || !this.master) return
    if (!this.rain) {
      const noise = ctx.createBufferSource()
      noise.buffer = this.noiseBuffer()
      noise.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 1400
      filter.Q.value = 0.6
      this.rain = ctx.createGain()
      this.rain.gain.value = 0
      noise.connect(filter).connect(this.rain).connect(this.master)
      noise.start()
    }
    this.rain.gain.setTargetAtTime(level * 0.35, ctx.currentTime, 0.5)
  }

  // Thunder: a burst of low, rumbling noise that rolls away.
  thunder() {
    const ctx = this.context
    if (!ctx || !this.master || this.volume === 0 || ctx.state !== 'running') return
    const seconds = 2.5
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2)
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 180
    const gain = ctx.createGain()
    gain.gain.value = 1.6
    noise.connect(filter).connect(gain).connect(this.master)
    noise.start(ctx.currentTime + 0.25 + Math.random() * 0.5) // light travels faster than sound
  }

  // A warning siren: a tone sliding up and down a few times.
  siren() {
    const ctx = this.context
    if (!ctx || !this.master || this.volume === 0 || ctx.state !== 'running') return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    const now = ctx.currentTime
    for (let i = 0; i < 3; i++) {
      osc.frequency.setValueAtTime(420, now + i * 1.2)
      osc.frequency.linearRampToValueAtTime(820, now + i * 1.2 + 0.6)
      osc.frequency.linearRampToValueAtTime(420, now + i * 1.2 + 1.2)
    }
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.25, now + 0.1)
    gain.gain.setValueAtTime(0.25, now + 3.4)
    gain.gain.linearRampToValueAtTime(0, now + 3.6)
    osc.connect(gain).connect(this.master)
    osc.start(now)
    osc.stop(now + 3.7)
  }

  // One note: a quick rise, then a fade (an "envelope"), so it doesn't click.
  // glide: a frequency to slide to by the end. A 'noise' note is a hiss
  // through a filter tuned to the frequency (and sliding with it).
  private tone(freq: number, at: number, length: number, wave: Wave, loudness: number, glide?: number) {
    const ctx = this.context!
    const gain = ctx.createGain()
    // (A filter keeps only a slice of a hiss, so noise starts three times as loud.)
    const peak = 0.6 * loudness * (wave === 'noise' ? 3 : 1)
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(peak, at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, at + length)
    gain.connect(this.master!)
    let source: AudioScheduledSourceNode
    let pitch: AudioParam
    if (wave === 'noise') {
      const noise = ctx.createBufferSource()
      noise.buffer = this.noiseBuffer()
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 1.2
      noise.connect(filter).connect(gain)
      source = noise
      pitch = filter.frequency
    } else {
      const osc = ctx.createOscillator()
      osc.type = wave
      osc.connect(gain)
      source = osc
      pitch = osc.frequency
    }
    pitch.setValueAtTime(freq, at)
    if (glide) pitch.exponentialRampToValueAtTime(glide, at + length)
    source.start(at)
    source.stop(at + length + 0.05)
  }
}
