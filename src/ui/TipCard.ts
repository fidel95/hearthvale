import type { SettingsStore } from '../game/settings'
import type { Tips } from '../game/tips'
import type { Tutorial } from '../game/tutorial'
import { el } from './dom'
import { setText } from './icons'

// A tip about a newer feature (tips.ts), in the tutorial card's spot and
// style: one at a time, with "Got it" and a way to turn tips off.
export class TipCard {
  private card = el('div', 'coach tip-card')
  private text = el('p', '')

  constructor(container: HTMLElement, tips: Tips, settings: SettingsStore, tutorial: Tutorial) {
    const off = el('button', 'coach-skip', 'Turn off tips')
    const ok = el('button', 'panel-button', 'Got it')
    const buttons = el('div', 'coach-buttons')
    buttons.append(off, ok)
    this.card.append(this.text, buttons)
    this.card.hidden = true
    container.append(this.card)
    let shown: string | null = null
    const show = () => {
      const tip = tips.current()
      shown = tip?.id ?? null
      this.card.hidden = !tip
      if (tip) setText(this.text, tip.text)
    }
    ok.addEventListener('click', () => shown && tips.dismiss(shown))
    off.addEventListener('click', () => settings.set('tips', false))
    tips.onChange(show)
    settings.onChange(show)
    // The coach's card uses the same spot: a tip steps aside the moment a
    // lesson starts, and comes back as soon as it's over.
    tutorial.onChange(show)
    // Tips become ready as the town changes; checking now and then is enough.
    window.setInterval(show, 2000)
  }
}
