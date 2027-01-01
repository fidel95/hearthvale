// The game's own icons, so they look the same on every phone and computer.
// Emoji are drawn by the device: the same 🪙 is a gold coin on one phone and a
// silver one on another, and each brand draws its emoji in a different style.
//
// Each icon is an SVG element on a 24 × 24 grid (the viewBox). The class .icon
// in style.css makes it as big as the text around it, so a font-size sizes it,
// just as it sized the emoji before.

// Most icons are little 3D pictures, like the Diorama design system's:
// rendered by assets-src/diorama/icons.py. All of them sit side by side in one
// picture (src/art/icons.webp, the "atlas"), so the game downloads one file;
// src/art/atlas.ts, written by the same script, says where each one is.
import { ATLAS, ATLAS_CELLS } from '../art/atlas'

// One picture cut out of the atlas: a second <svg> inside the icon that looks
// at just that picture's square (its viewBox) and stretches it over the
// 24 × 24 grid the drawn icons use, so both kinds are sized by the same CSS.
const picture = ([column, row]: [number, number]) =>
  `<svg x="0" y="0" width="24" height="24" viewBox="${column * ATLAS.step} ${row * ATLAS.step} ${ATLAS.cell} ${ATLAS.cell}" overflow="hidden"><image href="${ATLAS.url}" width="${ATLAS.width}" height="${ATLAS.height}"/></svg>`

// Every picture in the atlas, by name: 'coin', 'house', 'strawberry'…
const PICTURES = Object.fromEntries(Object.entries(ATLAS_CELLS).map(([name, cell]) => [name, picture(cell)])) as Record<keyof typeof ATLAS_CELLS, string>

const ICONS = {
  ...PICTURES,

  // ---- The small buttons, top right. These are flat drawings in one color
  // (currentColor: the button's text color, set in style.css), so they sit
  // quietly beside the colorful counters.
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

// The emoji in the game's words that have a picture of their own, and what a
// screen reader says for each. The words keep their emoji (in quests, tips and
// messages); the game swaps in its own picture wherever they're shown, so they
// look the same on every device. Written here without the invisible "show as
// emoji" mark (U+FE0F) that often follows one.
export const EMOJI_ICONS: Record<string, [IconName, string]> = {
  // Money, the counters and rewards
  '🪙': ['coin', 'coins'],
  '📦': ['crate', 'goods'],
  '👥': ['people', 'people'],
  '⚡': ['bolt', 'energy'],
  '⭐': ['star', 'star'],
  '★': ['star', 'star'],
  '☆': ['star-empty', 'empty star'],
  '♥': ['heart', 'happiness'],
  '❤': ['heart', 'heart'],
  '📅': ['calendar', 'calendar'],
  '🏆': ['trophy', 'trophy'],
  '🏅': ['medal', 'medal'],
  '🎖': ['badge', 'medal'],
  '🎁': ['gift', 'gift'],
  '🎉': ['party', 'celebration'],
  '💰': ['money-bag', 'money'],
  '💸': ['money-wings', 'spending'],
  '🧾': ['receipt', 'receipt'],
  '📊': ['chart-bars', 'chart'],
  '📈': ['chart-up', 'rising chart'],
  // People
  '🧑': ['person', 'person'],
  '🧑‍💼': ['person-office', 'office worker'],
  '🧑‍🌾': ['person-farmer', 'farmer'],
  '👩‍🌾': ['woman-farmer', 'farmer'],
  '🧑‍🍳': ['person-cook', 'cook'],
  '👨‍🍳': ['man-cook', 'cook'],
  '👷': ['person-builder', 'builder'],
  '🧑‍🎨': ['person-artist', 'artist'],
  '👩‍🎨': ['woman-artist', 'artist'],
  '🙋': ['person-hand', 'person waving'],
  '🧑‍🔧': ['person-mechanic', 'mechanic'],
  '🧑‍🏫': ['person-teacher', 'teacher'],
  '👩‍🏫': ['woman-teacher', 'teacher'],
  '🕵': ['person-detective', 'detective'],
  '🧑‍✈': ['person-pilot', 'pilot'],
  '👮': ['person-police', 'police officer'],
  '🤵': ['person-tux', 'person in a tuxedo'],
  '🧑‍🏭': ['person-welder', 'factory worker'],
  '🧑‍⚕': ['person-doctor', 'doctor'],
  '🧑‍🚀': ['astronaut', 'astronaut'],
  '🏄': ['surfer', 'surfer'],
  '🎣': ['fishing', 'fishing'],
  '⛷': ['skier', 'skier'],
  '✋': ['hand', 'hand'],
  '👋': ['wave-hand', 'waving hand'],
  '👣': ['footprints', 'footprints'],
  '🐾': ['paw', 'paw print'],
  '😊': ['smile', 'smile'],
  '🤝': ['handshake', 'helping hand'],
  // Buildings and places
  '🏠': ['house', 'house'],
  '🏘': ['houses', 'houses'],
  '🏪': ['shop', 'shop'],
  '🏭': ['factory', 'factory'],
  '🏛': ['landmark', 'landmark'],
  '🏗': ['crane', 'construction'],
  '🏙': ['city', 'city'],
  '🏫': ['school', 'school'],
  '🏥': ['hospital', 'hospital'],
  '🏢': ['office', 'apartment building'],
  '🏰': ['castle', 'castle'],
  '🏞': ['park', 'river'],
  '🏝': ['island', 'island'],
  '🏔': ['mountain-snow', 'snowy mountain'],
  '⛰': ['mountain', 'mountain'],
  '🏖': ['beach', 'beach'],
  '🌉': ['bridge', 'bridge'],
  '⚓': ['anchor', 'anchor'],
  '⛳': ['golf', 'golf'],
  '🎡': ['ferris', 'Ferris wheel'],
  '🎢': ['coaster', 'roller coaster'],
  '🚡': ['cable-car', 'cable car'],
  '🏴‍☠': ['pirate-flag', 'pirate flag'],
  '⛏': ['pickaxe', 'pickaxe'],
  '🌏': ['globe', 'globe'],
  // Vehicles
  '🚗': ['car', 'car'],
  '🏎': ['racecar', 'racing car'],
  '🚌': ['bus', 'bus'],
  '🚒': ['firetruck', 'fire engine'],
  '🚛': ['truck', 'truck'],
  '🚜': ['tractor', 'tractor'],
  '🚆': ['train', 'train'],
  '🚉': ['station', 'station'],
  '🚢': ['ship', 'ship'],
  '⛴': ['ferry', 'ferry'],
  '⛵': ['sailboat', 'sailboat'],
  '🚤': ['speedboat', 'speedboat'],
  '✈': ['plane', 'plane'],
  '🚀': ['rocket', 'rocket'],
  '🛸': ['ufo', 'flying saucer'],
  // Weather and plants
  '☀': ['sun', 'sun'],
  '❄': ['snowflake', 'snow'],
  '🌧': ['rain', 'rain'],
  '🌪': ['tornado', 'tornado'],
  '🌊': ['wave', 'wave'],
  '🔥': ['fire', 'fire'],
  '💧': ['drop', 'water'],
  '🌗': ['half-moon', 'day and night'],
  '✨': ['sparkles', 'sparkles'],
  '🌸': ['blossom', 'blossom'],
  '🍂': ['fall-leaves', 'fall leaves'],
  '🌳': ['tree', 'tree'],
  '🌲': ['pine', 'pine tree'],
  '🌿': ['herb', 'leaves'],
  '🌱': ['seedling', 'seedling'],
  '🌾': ['wheat', 'wheat'],
  '🥀': ['wilted', 'wilted flower'],
  '🌻': ['sunflower', 'sunflower'],
  // Food and animals
  '🎃': ['pumpkin', 'pumpkin'],
  '🍄': ['mushroom', 'mushroom'],
  '🍓': ['strawberry', 'strawberry'],
  '🥕': ['carrot', 'carrot'],
  '🍅': ['tomato', 'tomato'],
  '🌽': ['corn', 'corn'],
  '🍇': ['grapes', 'grapes'],
  '🥔': ['potato', 'potato'],
  '🍎': ['apple', 'apple'],
  '🍒': ['cherries', 'cherries'],
  '🍊': ['orange', 'orange'],
  '🥚': ['egg', 'egg'],
  '🥛': ['milk', 'milk'],
  '🍞': ['bread', 'bread'],
  '🧀': ['cheese', 'cheese'],
  '🍷': ['wine', 'wine'],
  '🥐': ['croissant', 'croissant'],
  '🥖': ['baguette', 'baguette'],
  '🧁': ['cupcake', 'cupcake'],
  '🥧': ['pie', 'pie'],
  '🥨': ['pretzel', 'pretzel'],
  '🍯': ['honey', 'honey'],
  '🫙': ['jar', 'preserves'],
  '🦞': ['lobster', 'lobster'],
  '🐟': ['fish', 'fish'],
  '🐝': ['bee', 'bee'],
  '🐚': ['shell', 'seashell'],
  '🦀': ['crab', 'crab'],
  '🐔': ['chicken', 'chicken'],
  // Materials and things
  '🪵': ['log', 'log'],
  '🪨': ['rock', 'rock'],
  '🧱': ['bricks', 'bricks'],
  '🪟': ['window', 'window'],
  '🔩': ['screw', 'steel'],
  '🔨': ['hammer', 'hammer'],
  '🔧': ['spanner', 'wrench'],
  '🛠': ['tools', 'tools'],
  '📜': ['scroll', 'scroll'],
  '🎒': ['backpack', 'backpack'],
  '🗺': ['map', 'map'],
  '🧺': ['basket', 'basket'],
  '🧳': ['suitcase', 'suitcase'],
  '🛒': ['cart', 'shop'],
  '👕': ['shirt', 'clothes'],
  '🛋': ['sofa', 'furniture'],
  '🧶': ['yarn', 'wool'],
  '🪣': ['bucket', 'bucket'],
  '🪸': ['coral', 'coral'],
  '🧸': ['teddy', 'teddy bear'],
  '🕯': ['candle', 'candle'],
  '🖼': ['picture', 'picture'],
  '🔑': ['key', 'key'],
  '🗝': ['old-key', 'old key'],
  '👒': ['sunhat', 'straw hat'],
  '🧭': ['compass', 'compass'],
  '📰': ['newspaper', 'newspaper'],
  '🎟': ['ticket', 'ticket'],
  '🎺': ['trumpet', 'trumpet'],
  '📚': ['books', 'books'],
  // Signs, tools and buttons
  '🏷': ['tag', 'price tag'],
  '📍': ['pin', 'place'],
  '🔒': ['lock', 'locked'],
  '⚠': ['warning', 'warning'],
  '🚧': ['roadblock', 'roadblock'],
  '🛣': ['road', 'road'],
  '🛤': ['track', 'railway'],
  '💡': ['bulb', 'tip'],
  '🔌': ['plug', 'electricity'],
  '🧯': ['extinguisher', 'fire extinguisher'],
  '🛢': ['barrel', 'oil'],
  '🪖': ['helmet', 'army helmet'],
  '📷': ['camera', 'camera'],
  '💾': ['disk', 'save'],
  '🗑': ['trash', 'bin'],
  '📬': ['mailbox', 'mail'],
  '📋': ['clipboard', 'list'],
  '✅': ['check-box', 'done'],
  '◻': ['box-empty', 'not done'],
  '⏸': ['pause', 'paused'],
  '⏩': ['fast-forward', 'fast forward'],
  '⏱': ['stopwatch', 'timer'],
  '🕐': ['clock', 'clock'],
  '🕒': ['clock', 'clock'],
  '❓': ['question', 'question mark'],
  'ℹ': ['info', 'details'],
  '⬆': ['arrow-up', 'up'],
  '⬇': ['arrow-down', 'down'],
  '🔄': ['refresh', 'turn'],
  '⚙': ['cog', 'settings'],
  '🔊': ['speaker', 'sound'],
  '🔠': ['letters', 'letters'],
  '🖱': ['mouse', 'mouse'],
  '📲': ['phone', 'phone'],
  '🎄': ['xmas-tree', 'holiday tree'],
}

// One pattern that finds any of those emoji in a piece of text. Some emoji are
// several characters joined together (🧑‍🌾 is a person, an invisible "join"
// and wheat), and the "show as emoji" mark can sit after any of them. Longest
// first, so a joined emoji wins over the plain one it starts with; and an emoji
// followed by a join we don't know is left alone rather than cut in two.
const EMOJI_PATTERN = new RegExp(
  `((?:${Object.keys(EMOJI_ICONS)
    .sort((a, b) => b.length - a.length)
    .map((emoji) => `${[...emoji].join('\\uFE0F?')}\\uFE0F?`)
    .join('|')})(?!\\u200D))`,
  'u',
)

// Text with those emoji swapped for the icons, so "+50 🪙" floating up from a
// shop shows the same gold coin as the counter it flies to. el() (dom.ts)
// uses it for all the game's panels.
export function withIcons(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const piece of text.split(EMOJI_PATTERN)) {
    const match = EMOJI_ICONS[piece.replace(/\uFE0F/g, '')]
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
