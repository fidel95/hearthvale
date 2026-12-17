// Keeps the game smooth on slower phones by lowering the drawing quality when
// frames take too long, and raising it again when there's room to spare.
//
// It waits until the game has settled after it opens (the first seconds are
// always slow while models load), then measures the frame rate a few seconds
// at a time:
// - Too slow (below MIN_FPS): one step down. Each step costs less to draw:
//   first no soft shade where things meet (that goes below 50 frames a
//   second already), then fewer pixels on high-density screens, then softer
//   shadows, then none.
// - A step down that didn't make it faster: step back up and stop changing.
//   The slowness isn't the drawing then; for example, a phone in Low Power
//   Mode only shows 30 frames a second however little there is to draw, and
//   turning shadows off for nothing would just make the town look worse.
// - Comfortably fast (UP_FPS) for a while after stepping down: one step back
//   up. A level that has been too slow twice isn't tried again, so the picture
//   doesn't keep flipping back and forth.

export interface QualityLevel {
  name: string
  maxPixelRatio: number // drawing resolution, capped at the screen's own
  shadowMapSize: number // 0: no shadows
  ambientOcclusion: boolean // the soft shade where things meet (ambientOcclusion.ts)
  outline: boolean // ink outlines round things (outline.ts)
  minFps?: number // stay at this level only this fast or faster (MIN_FPS if not given)
}

export const QUALITY_LEVELS: QualityLevel[] = [
  // The soft shade where things meet is a treat for a fast device with time
  // to spare: it's the first thing to go, as soon as frames drop below 50 a
  // second (where the other levels hold on down to MIN_FPS).
  { name: 'best', maxPixelRatio: 2, shadowMapSize: 2048, ambientOcclusion: true, outline: true, minFps: 50 },
  { name: 'high', maxPixelRatio: 2, shadowMapSize: 2048, ambientOcclusion: false, outline: true },
  { name: 'medium', maxPixelRatio: 1.5, shadowMapSize: 2048, ambientOcclusion: false, outline: true },
  { name: 'low', maxPixelRatio: 1, shadowMapSize: 1024, ambientOcclusion: false, outline: true },
  { name: 'lowest', maxPixelRatio: 1, shadowMapSize: 0, ambientOcclusion: false, outline: true },
]

const WARM_UP_MS = 6000 // after the game opens, before judging anything
const WINDOW_MS = 4000 // how long each measurement lasts
const MIN_FPS = 40 // below this on average, step down
const UP_FPS = 55 // at or above this, the level above might fit
const UP_AFTER_MS = 12_000 // ...if it stays that fast this long
const HELPED = 1.15 // a step down must make frames at least 15% quicker to count
const MAX_TRIES = 2 // times a level may be too slow before it's given up on
const IGNORE_FRAME_MS = 250 // longer gaps are pauses (a hidden tab, a dialog), not slowness

export class QualityGovernor {
  level = 0
  private warmUp = WARM_UP_MS
  private elapsed = 0
  private frames = 0
  private fastFor = 0 // how long it has been comfortably fast, in ms
  private tooSlow = QUALITY_LEVELS.map(() => 0) // times each level was too slow
  // The step down being tried: the level before it and the frame rate there.
  private trying: { from: number; fps: number } | null = null
  private settled = false // stopped changing (a step down didn't help)

  // Call once per frame with how long it took. Returns the new level when it
  // should change, otherwise null.
  frame(dtMs: number): QualityLevel | null {
    if (this.settled || dtMs > IGNORE_FRAME_MS) return null
    if (this.warmUp > 0) {
      this.warmUp -= dtMs
      return null
    }
    this.elapsed += dtMs
    this.frames++
    if (this.elapsed < WINDOW_MS) return null
    const fps = (this.frames * 1000) / this.elapsed
    this.elapsed = 0
    this.frames = 0

    // The first measurement after a step down: did it help?
    if (this.trying) {
      const { from, fps: before } = this.trying
      this.trying = null
      if (fps < MIN_FPS && fps < before * HELPED) {
        this.settled = true
        return this.moveTo(from)
      }
    }
    if (fps < (QUALITY_LEVELS[this.level].minFps ?? MIN_FPS)) {
      this.fastFor = 0
      if (this.level === QUALITY_LEVELS.length - 1) return null
      this.tooSlow[this.level]++
      this.trying = { from: this.level, fps }
      return this.moveTo(this.level + 1)
    }
    const above = this.level - 1
    if (fps >= UP_FPS && above >= 0 && this.tooSlow[above] < MAX_TRIES) {
      this.fastFor += WINDOW_MS
      if (this.fastFor >= UP_AFTER_MS) {
        this.fastFor = 0
        return this.moveTo(above)
      }
    } else this.fastFor = 0
    return null
  }

  private moveTo(level: number): QualityLevel {
    this.level = level
    return QUALITY_LEVELS[level]
  }
}

// ---- Test links
//
// For tracking down a drawing problem on one particular phone: a link to the
// game with ?test=… changes one thing about how it draws, so the player can
// try each in turn and say which one makes the problem go away. A list,
// separated by commas:
//   noshadow  no sun shadows
//   noao      no soft shade where things meet
//   pr1, pr2, pr3  draw at 1, 2 or 3 real pixels per screen point
//                  (capped at the screen's own)
// Without ?test= nothing changes.
export function withTestOverrides(level: QualityLevel, search: string): QualityLevel {
  const tests = new URLSearchParams(search).get('test')?.split(',') ?? []
  if (tests.length === 0) return level
  const out = { ...level }
  if (tests.includes('noshadow')) out.shadowMapSize = 0
  if (tests.includes('noao')) out.ambientOcclusion = false
  for (const pr of [1, 2, 3]) if (tests.includes(`pr${pr}`)) out.maxPixelRatio = pr
  return out
}

// How many real pixels to draw per screen point, for a screen with `screen`
// of them (window.devicePixelRatio) at a level allowing up to `max`.
//
// The browser stretches the picture to fit the screen. Stretched by a whole
// number (each drawn pixel covering 2 × 2 or 3 × 3 of the screen's) it just
// looks a little softer; stretched by an uneven amount, like a picture drawn
// at 2 shown on an iPhone's 3, some rows of pixels get doubled and some
// don't, which draws faint stripes across the whole town. So the ratio is
// always the screen's own divided by a whole number: on a screen of 3, it's
// 3, 1.5 or 1, never 2. Where `max` falls between two of those, the sharper
// one is used (the governor steps down if that's too slow).
export function drawingPixelRatio(screen: number, max: number): number {
  if (screen <= max) return screen
  return screen / Math.max(1, Math.floor(screen / max))
}

// How many pixels per screen point to draw the town itself at: never more
// than the level allows. On a screen of 3 at a level allowing 2, the canvas
// is 3 (drawingPixelRatio, above: no stripes), but the town is drawn at 2 and
// smoothly stretched to fit by the last step of the post-processing
// (postEffects.ts), on the graphics card, where it can't make stripes. That's
// 2.25 times fewer pixels to light and shade than drawing at 3, and still
// sharper than dropping to 1.5: on a phone, the town is the costly part, not
// the size of the canvas.
export function scenePixelRatio(screen: number, max: number): number {
  return Math.min(drawingPixelRatio(screen, max), max)
}

// Above this many pixels per point, edges are too fine to look jagged, and
// the edge smoothing (SMAA: postEffects.ts) is skipped.
export const SHARP_ENOUGH = 2
