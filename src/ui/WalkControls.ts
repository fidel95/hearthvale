import type { WalkInput } from '../game/WalkMode'
import { stickInput } from '../game/walkRules'
import { el } from './dom'

// The controls for walking about in first person (WalkMode.ts). They cover
// the whole screen while you walk, so a tap never reaches the town behind
// (no collecting or building by accident):
// - a stick in the bottom-left corner for your thumb: push it the way you
//   want to go (pushed all the way, you run);
// - dragging anywhere else looks around (two thumbs: one walks, one looks);
// - on a computer, WASD or the arrow keys walk, Shift runs, dragging with
//   the mouse looks, and Esc stops;
// - "Stop walking" puts the town view back.
//
// They write into WalkMode's `input`, which it reads every frame.

// The stick's size: how far the knob can go from the middle (pixels).
const STICK_REACH = 48
// Pushed this far (a share of the reach), the stick runs.
const RUN_FROM = 0.92

export class WalkControls {
  private layer = el('div', 'walk-layer')
  private stick = el('div', 'walk-stick')
  private knob = el('div', 'walk-knob')
  private hint = el('p', 'walk-hint', '')
  private input: WalkInput | null = null
  private onStop: () => void
  // Which finger (pointer) is doing what, and where it was.
  private stickFinger: { id: number; x: number; y: number } | null = null
  private lookFingers = new Map<number, { x: number; y: number }>()
  private keys = new Set<string>()
  private hintTimer = 0

  constructor(container: HTMLElement, onStop: () => void) {
    this.onStop = onStop
    const stop = el('button', 'panel-button walk-stop', '✕ Stop walking')
    stop.addEventListener('click', () => this.onStop())
    // Taps on the button mustn't start a look drag underneath.
    stop.addEventListener('pointerdown', (e) => e.stopPropagation())
    this.stick.append(this.knob)
    this.layer.append(this.stick, stop, this.hint)
    this.layer.hidden = true
    container.append(this.layer)

    this.layer.addEventListener('pointerdown', (e) => this.down(e))
    this.layer.addEventListener('pointermove', (e) => this.move(e))
    this.layer.addEventListener('pointerup', (e) => this.up(e))
    this.layer.addEventListener('pointercancel', (e) => this.up(e))
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault())
    // Keys: caught first (the capture phase) so the town view's keys (WASD
    // pans it, P takes a photo, Q and E turn it) don't act while walking.
    window.addEventListener('keydown', (e) => this.key(e, true), true)
    window.addEventListener('keyup', (e) => this.key(e, false), true)
    // Switching away from the window mid-step: let go of every key.
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.sync()
    })
  }

  get active(): boolean {
    return this.input !== null
  }

  // Start walking with this input to fill in.
  show(input: WalkInput) {
    this.input = input
    this.layer.hidden = false
    this.keys.clear()
    this.stickFinger = null
    this.lookFingers.clear()
    this.centerKnob()
    // A word on how it works, which fades after a few seconds.
    const touch = matchMedia('(pointer: coarse)').matches
    this.hint.textContent = touch ? 'Push the stick to walk (all the way to run) · drag to look around' : 'WASD or arrows to walk · Shift to run · drag to look around · Esc to stop'
    this.hint.classList.remove('faded')
    window.clearTimeout(this.hintTimer)
    this.hintTimer = window.setTimeout(() => this.hint.classList.add('faded'), 5000)
  }

  hide() {
    this.input = null
    this.layer.hidden = true
    this.keys.clear()
  }

  private down(e: PointerEvent) {
    if (!this.input) return
    e.preventDefault()
    this.layer.setPointerCapture(e.pointerId)
    // A finger on the stick (or close to it) walks; anywhere else looks.
    const box = this.stick.getBoundingClientRect()
    const cx = box.left + box.width / 2
    const cy = box.top + box.height / 2
    const onStick = Math.hypot(e.clientX - cx, e.clientY - cy) < box.width * 0.75
    if (onStick && !this.stickFinger) {
      this.stickFinger = { id: e.pointerId, x: cx, y: cy }
      this.steer(e.clientX - cx, e.clientY - cy)
    } else {
      this.lookFingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
  }

  private move(e: PointerEvent) {
    if (!this.input) return
    if (this.stickFinger?.id === e.pointerId) {
      this.steer(e.clientX - this.stickFinger.x, e.clientY - this.stickFinger.y)
      return
    }
    const last = this.lookFingers.get(e.pointerId)
    if (!last) return
    this.input.look.x += e.clientX - last.x
    this.input.look.y += e.clientY - last.y
    last.x = e.clientX
    last.y = e.clientY
  }

  private up(e: PointerEvent) {
    if (this.stickFinger?.id === e.pointerId) {
      this.stickFinger = null
      this.centerKnob()
      this.sync()
    }
    this.lookFingers.delete(e.pointerId)
  }

  // The stick pushed (dx, dy) pixels from its middle.
  private steer(dx: number, dy: number) {
    const distance = Math.hypot(dx, dy)
    const scale = distance > STICK_REACH ? STICK_REACH / distance : 1
    this.knob.style.translate = `${dx * scale}px ${dy * scale}px`
    this.sync(dx, dy)
  }

  private centerKnob() {
    this.knob.style.translate = '0 0'
  }

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.input) return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    if (down && e.key === 'Escape') {
      e.stopImmediatePropagation()
      this.onStop()
      return
    }
    // Every key stops here while walking: the town view's keys would move a
    // view you can't see.
    e.stopImmediatePropagation()
    if (e.ctrlKey || e.metaKey) return // (but the browser's own shortcuts still work)
    e.preventDefault()
    const name = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (down) this.keys.add(name)
    else this.keys.delete(name)
    this.sync()
  }

  // Work out the input from the keys and the stick together.
  private sync(stickX?: number, stickY?: number) {
    if (!this.input) return
    const k = this.keys
    let forward = (k.has('w') || k.has('ArrowUp') ? 1 : 0) - (k.has('s') || k.has('ArrowDown') ? 1 : 0)
    let right = (k.has('d') || k.has('ArrowRight') ? 1 : 0) - (k.has('a') || k.has('ArrowLeft') ? 1 : 0)
    let run = k.has('Shift')
    if (this.stickFinger && stickX !== undefined && stickY !== undefined) {
      const s = stickInput(stickX, stickY, STICK_REACH)
      forward = s.forward
      right = s.right
      run = Math.hypot(s.forward, s.right) >= RUN_FROM
    } else if (this.stickFinger) {
      return // the stick is held still: keep what it said
    }
    this.input.forward = forward
    this.input.right = right
    this.input.run = run
  }
}
