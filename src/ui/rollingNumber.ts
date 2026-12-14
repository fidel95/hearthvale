import { easeOut } from '../game/motion'

// A number in the top bar that rolls to its new value, like a car's
// odometer, instead of jumping, and that can wait for icons flying to it.
//
// When you collect rent, coins fly from the house up to the coin counter
// (flyToHud.ts). If the number changed the moment you tapped, it would be
// done before the coins got there: the effect would arrive after its cause.
// So while coins are on their way the counter is "held": it keeps showing
// the old number, and when they land it rolls up to the new total.
//
// This class only does the counting; it never touches the page itself.
// `write` puts a number on screen (the Hud gives it one that sets a chip's
// text), so the counting can be tested without a browser.

// How long a roll takes, in milliseconds: quick, so the number is never stale for long.
export const ROLL_MS = 300
// The longest a counter waits for flying icons. They land in about a second;
// this is a safety net, in case one never arrives (a hidden browser tab
// pauses animations), so a counter can never get stuck on an old number.
export const HOLD_MS = 2000

export class RollingNumber {
  // With Reduce motion: no rolling, every change shows at once.
  instant = false
  private write: (value: number) => void
  private shown: number // the number on screen
  private target: number // the true number, which the screen catches up with
  private from = 0 // where the current roll started...
  private to: number // ...and where it's heading
  private startedAt: number | null = null // when it started (null: not rolling)
  // When each flight still on its way stops being waited for (its deadline).
  private holds: number[] = []
  // Whether the change waiting to be shown came with flying icons, which
  // bump the counter themselves when they land (so it isn't bumped twice).
  private flown = false

  constructor(write: (value: number) => void, value: number) {
    this.write = write
    this.shown = this.target = this.to = value
    write(value)
  }

  // The true number changed. Nothing moves until the next update(), so that
  // icons setting off in the same moment can still hold it (Game sends them
  // in the same instant as the change, sometimes just after it).
  set(value: number) {
    this.target = value
  }

  // Icons are flying here: keep the number as it is until they land
  // (release), or HOLD_MS at the most.
  hold(now: number) {
    this.holds.push(now + HOLD_MS)
    this.flown = true
  }

  // A flight has landed.
  release() {
    this.holds.shift()
  }

  // Called every frame. Returns true when the counter should bump: its
  // number just started to change, and no flying icons bumped it already.
  update(now: number): boolean {
    // Forget flights we've waited too long for.
    this.holds = this.holds.filter((deadline) => deadline > now)
    if (this.instant) {
      // Reduce motion: straight to the true number.
      const changed = this.shown !== this.target
      this.show(this.target)
      this.to = this.target
      this.startedAt = null
      this.flown = false
      return changed
    }
    let bump = false
    if (this.holds.length === 0) {
      // Not waiting for anything, and the true number has moved on: roll to
      // it, from wherever the screen is now (even halfway through another roll).
      if (this.to !== this.target) {
        this.from = this.shown
        this.to = this.target
        this.startedAt = now
        bump = !this.flown
      }
      this.flown = false
    }
    if (this.startedAt !== null) {
      const t = (now - this.startedAt) / ROLL_MS
      if (t >= 1) {
        this.show(this.to)
        this.startedAt = null
      } else {
        this.show(Math.round(this.from + (this.to - this.from) * easeOut(t)))
      }
    }
    return bump
  }

  // The number on screen now.
  get value(): number {
    return this.shown
  }

  private show(value: number) {
    if (value === this.shown) return
    this.shown = value
    this.write(value)
  }
}
