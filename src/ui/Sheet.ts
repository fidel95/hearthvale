import { el } from './dom'

// The two kinds of window the game uses:
//
// - A Sheet slides up from the bottom (or in from the right on wide screens)
//   and leaves the city visible and moving above it. Menus and details use
//   it: the interface is built around the city, not on top of it. Only one is
//   open at a time; tapping the map closes it (Game wires that up).
// - A Modal is centered over a dimmed map, for moments that deserve full
//   attention: a level up, Tax Day, welcome back.
//
// Both have a title, a close button, a scrolling body and an optional footer
// for buttons, and both close with Escape.

// Window titles are big plain words (the design system puts no picture beside
// them), so a picture at the start of a title is left off: "🔨 Build" reads
// "Build". \p{Extended_Pictographic} matches emoji; the other two codes are the
// invisible parts some emoji are made of.
export function headline(title: string): string {
  return title.replace(/^(?:[\p{Extended_Pictographic}\u{FE0F}\u{200D}]+\s*)+/u, '') || title
}

export class Sheet {
  private static current: Sheet | null = null

  readonly body = el('div', 'sheet-body')
  readonly footer = el('div', 'sheet-footer')
  onClose?: () => void
  private root = el('section', 'sheet')
  private titleEl = el('h2', '')

  constructor(container: HTMLElement, title: string, className = '') {
    if (className) this.root.classList.add(className)
    this.titleEl.textContent = headline(title)
    const header = el('div', 'sheet-header')
    const close = el('button', 'sheet-close', '✕')
    close.setAttribute('aria-label', 'Close')
    close.addEventListener('click', () => this.close())
    header.append(this.titleEl, close)
    this.footer.hidden = true
    this.root.append(header, this.body, this.footer)
    this.root.hidden = true
    container.append(this.root)
  }

  get isOpen() {
    return !this.root.hidden
  }

  setTitle(title: string) {
    this.titleEl.textContent = headline(title)
  }

  // Footer buttons; pass none to hide the footer.
  setButtons(...buttons: HTMLElement[]) {
    this.footer.replaceChildren(...buttons)
    this.footer.hidden = buttons.length === 0
  }

  open() {
    if (Sheet.current && Sheet.current !== this) Sheet.current.close()
    Sheet.current = this
    this.root.hidden = false
    this.body.scrollTop = 0
  }

  close() {
    if (this.root.hidden) return
    this.root.hidden = true
    if (Sheet.current === this) Sheet.current = null
    this.onClose?.()
  }

  // Close whichever sheet is open. Returns true if one was.
  static closeCurrent(): boolean {
    if (!Sheet.current) return false
    Sheet.current.close()
    return true
  }
}

export class Modal {
  readonly body = el('div', 'panel-body')
  readonly footer = el('div', 'panel-buttons')
  private overlay = el('div', 'overlay')
  private titleEl = el('h2', '')

  constructor(container: HTMLElement, className = '') {
    const card = el('div', `panel ${className}`)
    const header = el('div', 'panel-header')
    header.append(this.titleEl)
    card.append(header, this.body, this.footer)
    this.overlay.append(card)
    this.overlay.hidden = true
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close()
    })
    container.append(this.overlay)
  }

  // Showing, or waiting its turn behind another modal.
  get isOpen() {
    return !this.overlay.hidden || Modal.waiting.includes(this)
  }

  // One modal at a time: if another is showing (say Welcome back and a new
  // river notice when the game opens), this one waits and shows when it closes.
  show(title: string, ...buttons: HTMLElement[]) {
    this.titleEl.textContent = headline(title)
    this.footer.replaceChildren(...buttons)
    this.footer.hidden = buttons.length === 0
    if (Modal.showing && Modal.showing !== this) {
      if (!Modal.waiting.includes(this)) Modal.waiting.push(this)
      return
    }
    Modal.showing = this
    this.overlay.hidden = false
  }

  close() {
    Modal.waiting = Modal.waiting.filter((m) => m !== this)
    if (this.overlay.hidden) return
    this.overlay.hidden = true
    if (Modal.showing !== this) return
    Modal.showing = null
    const next = Modal.waiting.shift()
    if (next) (Modal.showing = next), (next.overlay.hidden = false)
  }

  private static showing: Modal | null = null
  private static waiting: Modal[] = []
}

// A footer button, e.g. a modal's "Nice!".
export function button(label: string, onClick: () => void, className = 'panel-button'): HTMLButtonElement {
  const b = el('button', className, label)
  b.addEventListener('click', onClick)
  return b
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') Sheet.closeCurrent()
})
