import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, SETTING_LABELS } from '../game/settings'
import { ambienceMix, birdCall, chimeNotes, cricketTrill, hourStruck, SOUNDS, Sound, type Note } from './sound'

// The sounds are made by the browser's Web Audio API, which tests (in Node)
// don't have. Most of sound.ts is plain data and math, tested directly; for
// the Sound class itself, a pretend audio context below records what it's
// asked to play.

describe('the new sounds', () => {
  it('are all there, each a short list of real notes', () => {
    for (const name of ['poof', 'pat', 'fanfare', 'gift', 'civic', 'ufo'] as const) {
      const notes = SOUNDS[name]
      expect(notes.length, name).toBeGreaterThan(0)
      for (const [freq, start, length, , glide, loud] of notes) {
        expect(freq).toBeGreaterThan(20) // a note people can hear
        expect(start + length, name).toBeLessThan(1.6) // short: effects, not tunes
        if (glide !== undefined) expect(glide).toBeGreaterThan(20)
        if (loud !== undefined) expect(loud).toBeLessThanOrEqual(1)
      }
    }
  })

  it('sound different from each other and from the old ones', () => {
    const tunes = Object.values(SOUNDS).map((n) => JSON.stringify(n))
    expect(new Set(tunes).size).toBe(tunes.length)
    // Removing is a puff of noise, planting a pat of noise; the rest are notes.
    expect(SOUNDS.poof.some((n) => n[3] === 'noise')).toBe(true)
    expect(SOUNDS.pat.every((n) => n[3] === 'noise')).toBe(true)
    // The UFO whoops: its notes slide.
    expect(SOUNDS.ufo.every((n) => n[4] !== undefined)).toBe(true)
  })
})

describe('the Clock Tower chime', () => {
  it('rings the quarter chime, then strikes the hour', () => {
    // Each bell is two notes (its note and its ring), so: 4 bells of tune, then the strikes.
    const strikes = (hour: number) => chimeNotes(hour).length / 2 - 4
    expect(strikes(1)).toBe(1)
    expect(strikes(13)).toBe(1) // 1 pm
    expect(strikes(0)).toBe(12) // midnight
    expect(strikes(12)).toBe(12) // noon
    expect(strikes(18)).toBe(6)
    // The tune comes first, then the strikes, in order.
    const starts = chimeNotes(3).map((n) => n[1])
    expect([...starts].sort((a, b) => a - b)).toEqual(starts)
  })

  it('strikes once as the clock passes the hour, and never in a time-lapse', () => {
    expect(hourStruck(13.999, 14.0001)).toBe(14)
    expect(hourStruck(23.9999, 0.0001)).toBe(0) // midnight
    expect(hourStruck(14.2, 14.2001)).toBeNull() // no hour passed
    expect(hourStruck(Number.NaN, 14)).toBeNull() // the first frame
    // Settings → Time of day sweeps through the hours, a few each second.
    expect(hourStruck(13.9, 14.07)).toBeNull()
    expect(hourStruck(14.07, 13.9)).toBeNull() // or backward
  })
})

describe('town sounds', () => {
  const at = (daylight: number, season: 'spring' | 'summer' | 'fall' | 'winter', snowCover = 0, raining = false) =>
    ambienceMix({ daylight, season, snowCover, raining })

  it('has birds by day and crickets at night, and the sea always', () => {
    expect(at(1, 'summer')).toEqual({ sea: 1, wind: 0, birds: 1, crickets: 0 })
    expect(at(0, 'summer')).toEqual({ sea: 1, wind: 0, birds: 0, crickets: 1 })
    // Golden hour: a few birds; dusk: crickets starting.
    expect(at(0.8, 'summer').birds).toBeGreaterThan(0)
    expect(at(0.8, 'summer').crickets).toBe(0)
    expect(at(0.2, 'summer').crickets).toBe(1)
    expect(at(0.4, 'summer').birds).toBe(0) // late dusk: the birds have gone quiet
  })

  it('suits winter: no crickets or summer birds in the snow, a soft wind instead', () => {
    for (const daylight of [0, 0.5, 1]) {
      const mix = at(daylight, 'winter', 1)
      expect(mix.birds).toBe(0)
      expect(mix.crickets).toBe(0)
      expect(mix.wind).toBe(1)
      expect(mix.sea).toBe(1)
    }
    // Snow lying on the ground (a late snowfall in spring) counts as winter.
    expect(at(1, 'spring', 0.8).birds).toBe(0)
    // Fall: fewer birds; spring nights: fewer crickets.
    expect(at(1, 'fall').birds).toBeLessThan(at(1, 'summer').birds)
    expect(at(0, 'spring').crickets).toBeLessThan(at(0, 'summer').crickets)
  })

  it('hushes the birds and crickets in the rain', () => {
    expect(at(1, 'summer', 0, true).birds).toBe(0)
    expect(at(0, 'summer', 0, true).crickets).toBe(0)
  })

  it('makes bird calls and cricket trills of high, short notes', () => {
    let seed = 1
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 20; i++) {
      const bird = birdCall(random)
      expect(bird.length).toBeGreaterThanOrEqual(2)
      expect(bird.length).toBeLessThanOrEqual(4)
      for (const [f, , length] of bird) {
        expect(f).toBeGreaterThan(1800)
        expect(length).toBeLessThan(0.2)
      }
      for (const [f, , length] of cricketTrill(random)) {
        expect(f).toBeGreaterThan(4000)
        expect(length).toBeLessThan(0.05)
      }
    }
  })

  it('has its own switch in Settings, on to start with', () => {
    expect(DEFAULT_SETTINGS.townSounds).toBe(true)
    expect(SETTING_LABELS.townSounds).toMatch(/Town sounds/)
  })
})

// ---- A pretend Web Audio API: enough of it for Sound, recording each
// sound source started (an oscillator's wave, or 'noise').

class FakeParam {
  value = 0
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setTargetAtTime(v: number) {
    this.value = v
  }
}
class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  Q = new FakeParam()
  type = ''
  buffer: unknown = null
  loop = false
  private started: string[]
  private kind: string
  constructor(started: string[], kind: string) {
    this.started = started
    this.kind = kind
  }
  connect(node: FakeNode) {
    return node
  }
  start() {
    this.started.push(this.kind === 'osc' ? `tone:${this.type}` : 'noise')
  }
  stop() {}
}
class FakeContext {
  static started: string[] = []
  currentTime = 0
  sampleRate = 100
  state = 'running'
  destination = new FakeNode([], 'out')
  createGain = () => new FakeNode([], 'gain')
  createBiquadFilter = () => new FakeNode([], 'filter')
  createOscillator = () => new FakeNode(FakeContext.started, 'osc')
  createBufferSource = () => new FakeNode(FakeContext.started, 'noise')
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  resume = async () => {}
  suspend = async () => {}
}

describe('Sound', () => {
  let tap: () => void
  beforeEach(() => {
    FakeContext.started = []
    vi.stubGlobal('AudioContext', FakeContext)
    vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' })
    vi.stubGlobal('window', {
      addEventListener: (type: string, listener: () => void) => type === 'pointerdown' && (tap = listener),
      setInterval: () => 0,
      clearInterval: () => {},
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  // A Sound after the player's first tap (which starts the audio).
  function started(): Sound {
    const sound = new Sound()
    tap()
    FakeContext.started = [] // (the town sounds' steady hiss starts on the tap)
    return sound
  }
  const waves = (notes: Note[]) => notes.map((n) => (n[3] === 'noise' ? 'noise' : `tone:${n[3] ?? 'sine'}`))

  it('plays each note of a sound, noise and all', () => {
    const sound = started()
    sound.play('poof')
    expect(FakeContext.started).toEqual(waves(SOUNDS.poof))
  })

  it('plays a burst of the same sound once', () => {
    const sound = started()
    sound.play('poof')
    sound.play('poof') // ten road tiles removed at once
    expect(FakeContext.started.length).toBe(SOUNDS.poof.length)
    sound.play('pat') // another sound still plays
    expect(FakeContext.started.length).toBe(SOUNDS.poof.length + SOUNDS.pat.length)
  })

  it('is silent when muted, and the chime when town sounds are off', () => {
    const sound = started()
    sound.setVolume(0)
    sound.play('fanfare')
    sound.chime(9)
    expect(FakeContext.started).toEqual([])
    sound.setVolume(0.6)
    sound.setAmbienceOn(false)
    sound.chime(9)
    expect(FakeContext.started).toEqual([])
    sound.setAmbienceOn(true)
    sound.chime(9)
    expect(FakeContext.started.length).toBe(chimeNotes(9).length)
  })
})
