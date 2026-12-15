import { icon } from './icons'
import { el } from './dom'

// Photo mode's only controls, along the bottom of the screen: turn the view,
// take the photo, and Done to put everything back. Everything else on screen
// is hidden (the .photo-mode rules in style.css), so the town fills the
// picture; dragging, pinching and twisting still move the view.
export class PhotoBar {
  private bar = el('div', 'photo-bar')
  private container: HTMLElement

  constructor(container: HTMLElement, actions: { onTurn: () => void; onShoot: () => void; onDone: () => void }) {
    this.container = container
    const turn = el('button', 'panel-button secondary photo-turn')
    turn.append(icon('rotate'))
    turn.setAttribute('aria-label', 'Turn the view')
    turn.title = 'Turn the view (Q and E keys, or twist two fingers)'
    turn.addEventListener('click', actions.onTurn)
    const shoot = el('button', 'panel-button', '📷 Take photo')
    shoot.addEventListener('click', actions.onShoot)
    const done = el('button', 'panel-button secondary', 'Done')
    done.addEventListener('click', actions.onDone)
    this.bar.append(turn, shoot, done)
    this.bar.hidden = true
    container.append(this.bar)
  }

  show() {
    this.bar.hidden = false
  }

  hide() {
    this.bar.hidden = true
  }

  // A camera's flash over the screen as the photo is taken (it isn't in the
  // photo: that was already read from the canvas). Reduce motion: no flash.
  flash(reduceMotion: boolean) {
    if (reduceMotion) return
    const flash = el('div', 'photo-flash')
    flash.addEventListener('animationend', () => flash.remove())
    this.container.append(flash)
  }
}
