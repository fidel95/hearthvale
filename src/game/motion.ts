// Easing: how a movement speeds up and slows down. Things moving about town
// round corners and turn smoothly instead of snapping from one heading (or
// lane) to the next, and things that appear or vanish grow and shrink
// instead of popping. Each curve takes t, how far through the movement we
// are (0 at the start, 1 at the end), and says how far the thing has got.

// How much of the gap to close this frame to close most of it in about
// 1/rate seconds, at any frame rate.
export function easeShare(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt)
}

// From one heading toward another (radians), the short way round.
export function turnToward(current: number, target: number, rate: number, dt: number): number {
  const gap = Math.atan2(Math.sin(target - current), Math.cos(target - current))
  return current + gap * easeShare(rate, dt)
}

// "Ease out back": quick at first, past the end by about 10%, then settling
// back, like a spring. Buildings popping into place and crops springing up.
export function easeOutBack(t: number): number {
  const u = Math.min(1, Math.max(0, t)) - 1
  return 2.70158 * u ** 3 + 1.70158 * u ** 2 + 1
}

// "Ease out": fast at first, then gliding gently to a stop, with no
// overshoot. Numbers rolling up, a clock hand ticking on a minute.
// (Close to the CSS curve cubic-bezier(0.23, 1, 0.32, 1).)
export function easeOut(t: number): number {
  return 1 - (1 - Math.min(1, Math.max(0, t))) ** 5
}

// "Ease in": slow at first, then faster and faster, for something
// shrinking away: it gathers speed as it goes, so it's gone in a blink.
export function easeIn(t: number): number {
  return Math.min(1, Math.max(0, t)) ** 2
}

// A crop springing up to its new look: its height, as a share of full
// height, `t` of the way through. It starts at `from` (smaller for a
// seedling just planted than for a crop moving to its next look), shoots
// a little past full height and settles.
export function sproutScale(t: number, from: number): number {
  return from + (1 - from) * easeOutBack(t)
}

// A removed building shrinking away: its size, as a share of what it was,
// `t` of the way through. It ends at `to` (it's taken away then, so it
// never needs to reach nothing).
export function leaveScale(t: number, to: number): number {
  return 1 - (1 - to) * easeIn(t)
}
