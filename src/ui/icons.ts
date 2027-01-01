// The game's own icons, drawn as SVG (pictures made of shapes, described in
// text) so they look the same on every phone and computer. Emoji are drawn by
// the device: the same 🪙 is a gold coin on one phone and a silver one on
// another, and each brand draws its emoji in a different style.
//
// Each icon is drawn on a 24 × 24 grid (the viewBox). Colored drawings have a
// darker outline of their own color; the small buttons' icons are one color (currentColor: the button's text color,
// set in style.css), so they sit quietly beside the colorful counters.
//
// The class .icon in style.css makes an icon as big as the text around it, so
// a font-size sizes it, just as it sized the emoji before.

// The main icons are little 3D pictures, like the Diorama design system's:
// rendered by assets-src/diorama/icons.py into src/art/. Vite turns each
// import into the picture's address (and gives it a new name when it changes,
// so phones never show an old one).
import coinUrl from '../art/coin.png'
import crateUrl from '../art/crate.png'
import peopleUrl from '../art/people.png'
import boltUrl from '../art/bolt.png'
import starUrl from '../art/star.png'
import calendarUrl from '../art/calendar.png'
import hammerUrl from '../art/hammer.png'
import scrollUrl from '../art/scroll.png'
import backpackUrl from '../art/backpack.png'
import trophyUrl from '../art/trophy.png'
import mapUrl from '../art/map.png'

// A picture filling the 24 × 24 grid the drawn icons use, so both kinds are
// sized by the same CSS.
const picture = (url: string) => `<image href="${url}" x="0" y="0" width="24" height="24"/>`

// The coral's branches (used twice, see coral below).
const CORAL = 'M12 20.4V14M12 14 8 9.6V5.6M8 9.6 5 7.6V4.6M12 14l4-4V5M16 10l3-2.4V4.6M12 17.4l-3.4-2.4M12 16.2l3.6-2'

const ICONS = {
  // ---- The counters in the top bar
  coin: picture(coinUrl),
  crate: picture(crateUrl),
  people: picture(peopleUrl),
  bolt: picture(boltUrl),
  star: picture(starUrl),
  calendar: picture(calendarUrl),

  // ---- The small buttons, top right (one color: the button's)
  home: `
    <path d="M3.2 11.6 12 3.8l8.8 7.8" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <path d="M5.8 10.4V19a1.6 1.6 0 0 0 1.6 1.6h3.1v-5.2h3v5.2h3.1a1.6 1.6 0 0 0 1.6-1.6v-8.6L12 5z" fill="currentColor"/>`,
  rotate: `
    <path d="M19.2 14.6a7.6 7.6 0 1 1-1.8-8l3.9 3.7" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <path d="M21.3 5.2v5.1h-5.1" fill="none" stroke="currentColor" stroke-width="2.4"/>`,
  help: `
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <path d="M9.2 9.2a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.4-2.8 4" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="12" cy="17.6" r="1.4" fill="currentColor"/>`,
  // A gear: a ring of teeth (a thick circle drawn as dashes: 8 on, 8 off)
  // around a thinner ring.
  gear: `
    <circle cx="12" cy="12" r="8.3" fill="none" stroke="currentColor" stroke-width="3.4" pathLength="16" stroke-dasharray="1 1" stroke-linecap="butt"/>
    <circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" stroke-width="3.4"/>`,
  wrench: `
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z" fill="none" stroke="currentColor" stroke-width="2"/>`,

  // ---- The toolbar at the bottom
  hammer: picture(hammerUrl),
  scroll: picture(scrollUrl),
  backpack: picture(backpackUrl),
  trophy: picture(trophyUrl),
  map: picture(mapUrl),

  // ---- On the map
  // A price tag, on land for sale.
  tag: `
    <path d="M3.5 12.2V5A1.5 1.5 0 0 1 5 3.5h7.2a1.5 1.5 0 0 1 1.06.44l7.3 7.3a1.5 1.5 0 0 1 0 2.12l-7.2 7.2a1.5 1.5 0 0 1-2.12 0l-7.3-7.3A1.5 1.5 0 0 1 3.5 12.2z" fill="#ff9d3b" stroke="#9a4d0b" stroke-width="1.5"/>
    <circle cx="8" cy="8" r="1.8" fill="#fff6e0" stroke="#9a4d0b" stroke-width="1.2"/>`,

  // ---- Things whose emoji are new (2019 to 2021): older phones and
  // computers show them as empty boxes, so the game draws its own.
  // A log (lumber, an old stump): bark along it, rings on its cut end.
  log: `
    <rect x="2.5" y="7.5" width="16" height="10" rx="2" fill="#b0743c" stroke="#5e3514" stroke-width="1.5"/>
    <path d="M5 10.6h7.6M6.4 14.4h6.4" stroke="#7e4a20" stroke-width="1.2"/>
    <ellipse cx="18.4" cy="12.5" rx="3.2" ry="5" fill="#ecc98a" stroke="#5e3514" stroke-width="1.5"/>
    <ellipse cx="18.4" cy="12.5" rx="1.3" ry="2.3" fill="none" stroke="#b0743c" stroke-width="1.1"/>`,
  // A boulder: the game's stone grey (modelPaints.ts), lit from the top left.
  rock: `
    <path d="M3 18.6 5.2 10.4 10 5.6l6.2 1.2 4.3 5.6.5 6.2a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 18.6z" fill="#a39d91" stroke="#55514a" stroke-width="1.5"/>
    <path d="M7 11.2 10.4 8l4.2.8" fill="none" stroke="#dcd7cd" stroke-width="1.4"/>
    <path d="M12.6 19.6l1.4-5.4 4.2-1.9" fill="none" stroke="#7c776d" stroke-width="1.2"/>`,
  // A jar of preserves: a red lid, orange jam and a paper label.
  jar: `
    <path d="M6 7.4h12v11.4a2.4 2.4 0 0 1-2.4 2.4H8.4A2.4 2.4 0 0 1 6 18.8z" fill="#f29a3a" stroke="#9a4d0b" stroke-width="1.5"/>
    <rect x="8.6" y="11.2" width="6.8" height="5.2" rx="1" fill="#fff6e0" stroke="#9a4d0b" stroke-width="1"/>
    <path d="M7.6 9.4v9" stroke="#ffc98a" stroke-width="1.2"/>
    <rect x="5.6" y="3" width="12.8" height="4" rx="1.2" fill="#e5533f" stroke="#8f2a1c" stroke-width="1.4"/>`,
  // A pail with a wire handle.
  bucket: `
    <path d="M5.6 9.6a6.4 7 0 0 1 12.8 0" fill="none" stroke="#3f4a57" stroke-width="1.6"/>
    <path d="M4 9.6h16l-2 10.1a1.6 1.6 0 0 1-1.6 1.3H7.6A1.6 1.6 0 0 1 6 19.7z" fill="#4f9be3" stroke="#21588f" stroke-width="1.5"/>
    <ellipse cx="12" cy="9.6" rx="8" ry="1.6" fill="#8cc6f5" stroke="#21588f" stroke-width="1.3"/>
    <path d="M6.9 13.6h10.2" stroke="#8cc6f5" stroke-width="1.2"/>`,
  // Branching pink coral on the sand: each branch drawn twice, a thick dark
  // line and a thinner light one on top, so it has an outline.
  coral: `
    <path d="${CORAL}" fill="none" stroke="#a83a52" stroke-width="4.4"/>
    <path d="${CORAL}" fill="none" stroke="#f47c96" stroke-width="2.4"/>
    <path d="M6.5 21.2h11" stroke="#c99a5c" stroke-width="2"/>`,
}

export type IconName = keyof typeof ICONS

// Each icon's markup, for tests (and nothing else: use icon() to show one).
export const ICON_MARKUP: Readonly<Record<IconName, string>> = ICONS

// Each icon is read from its text once, then copied: copying a finished
// element is quicker than reading the text again, and bubbles and coins
// flying to the counter make icons often.
const made = new Map<IconName, SVGSVGElement>()

// A new copy of an icon, ready to put on the page. Without a label it's
// hidden from screen readers, for icons on buttons that say what they do
// themselves. With one, a screen reader reads the label where the icon is.
export function icon(name: IconName, label?: string): SVGSVGElement {
  let original = made.get(name)
  if (!original) {
    // A <template> reads HTML (and the SVG inside it) without showing it.
    // The markup is our own, above, never text from a player, so it's safe.
    const template = document.createElement('template')
    template.innerHTML = `<svg class="icon icon-${name}" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`
    original = template.content.firstElementChild as SVGSVGElement
    made.set(name, original)
  }
  const copy = original.cloneNode(true) as SVGSVGElement
  if (label) {
    copy.setAttribute('role', 'img')
    copy.setAttribute('aria-label', label)
  } else copy.setAttribute('aria-hidden', 'true')
  return copy
}

// The emoji in the game's words that have an icon of their own, and what a
// screen reader says for each. The last five are new emoji (like 🪙, from
// 2020 or 2021) that older devices can't draw; the game keeps them in its
// words and swaps in its own picture wherever they're shown.
export const EMOJI_ICONS: Record<string, [IconName, string]> = {
  '🪙': ['coin', 'coins'],
  '📦': ['crate', 'goods'],
  '⚡': ['bolt', 'energy'],
  '⭐': ['star', 'star'],
  '🪵': ['log', 'log'],
  '🪨': ['rock', 'rock'],
  '🫙': ['jar', 'preserves'],
  '🪣': ['bucket', 'bucket'],
  '🪸': ['coral', 'coral'],
}
// Splits text around those emoji. The parentheses keep each emoji as a piece
// of its own; an invisible "show as emoji" mark after one (U+FE0F) is dropped.
const EMOJI_PATTERN = new RegExp(`(${Object.keys(EMOJI_ICONS).join('|')})\uFE0F?`, 'u')

// Text with those emoji swapped for the icons, so "+50 🪙" floating up from a
// shop shows the same gold coin as the counter it flies to. el() (dom.ts)
// uses it for all the game's panels.
export function withIcons(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const piece of text.split(EMOJI_PATTERN)) {
    const match = EMOJI_ICONS[piece]
    if (match) fragment.append(icon(...match))
    else if (piece) fragment.append(piece)
  }
  return fragment
}

// What each element was last given by setText (a WeakMap forgets an element
// once the page has dropped it).
const shown = new WeakMap<Element, string>()

// Puts text, with icons, in an element, touching the page only when the text
// has changed: labels that follow a building call this every frame.
export function setText(element: Element, text: string) {
  if (shown.get(element) === text) return
  shown.set(element, text)
  element.replaceChildren(withIcons(text))
}
