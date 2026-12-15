import type { Tutorial } from '../game/tutorial'
import { el } from './dom'
import { withIcons } from './icons'

// The tutorial's card: one instruction at a time, just above the toolbar,
// with a way to skip the rest. The same card gives the second chapter's
// lessons (the harbor, factories, taxes), where skipping skips just that lesson.
export class Coach {
  private card = el('div', 'coach')
  private text = el('p', '')
  private next = el('button', 'panel-button', 'Got it')

  constructor(container: HTMLElement, tutorial: Tutorial) {
    const skip = el('button', 'coach-skip', 'Skip tutorial')
    skip.addEventListener('click', () => tutorial.skip())
    this.next.addEventListener('click', () => tutorial.current && tutorial.complete(tutorial.current.id))
    const buttons = el('div', 'coach-buttons')
    buttons.append(skip, this.next)
    this.card.append(this.text, buttons)
    container.append(this.card)
    const show = () => {
      const step = tutorial.current
      this.card.hidden = step === null
      if (!step) return
      // "Tap the 🪙 over your Cottage" shows the same coin as the bubble.
      this.text.replaceChildren(withIcons(step.text))
      this.next.hidden = !step.info // steps that only explain something need a "Got it"
      // A lesson is skipped on its own; the first chapter, all at once.
      skip.textContent = tutorial.currentLesson ? 'Skip' : 'Skip tutorial'
    }
    tutorial.onChange(show)
    show()
  }
}
