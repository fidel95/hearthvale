import { STEAM_HOURS } from './chimneys'
import type * as THREE from 'three'
import type { Kit, Paint } from './kit'

// Shop fronts: what makes the ten shops look like shops, not ten look-alike
// blocks. Each gets striped awnings over its windows, and a sign on the
// front of its roof showing what it sells: a croissant for the Bakery, a
// coffee cup for the Café, a shopping cart for the Supermarket...
//
// The shops are Kenney's City Kit models, which have their doors and shop
// windows on their far side. models.ts turns them half round (fitToFootprint),
// so their fronts face +z like every other building in Hearthvale, toward
// the camera. These parts are then built in front of them.
//
// Everything is drawn with the modelling kit (kit.ts): boxes, balls and
// cylinders, all merged into one mesh per shop and colored per corner, so a
// shop front costs just one more thing to draw (two with its shadow, which
// the sun draws separately). It's built once per kind of shop, the first
// time one is wanted (loadShopFront), and every shop of that kind shares it.
//
// All the numbers are in the building's own coordinates, with its model
// already turned: x across (0 is the middle of the lot), y up from the
// ground, z toward the front. They were measured on each model (how deep its
// walls are, how high its floors, where its roof's edge is), and
// shopFronts.test.ts checks them against the model files: every awning must
// meet its wall, and every sign must stand on its roof.

// One awning, hanging from the wall at z = wall with its top edge at height
// y, w wide and centered on x, reaching `depth` out from the wall as it
// slopes down by `drop`.
export interface Awning {
  x: number
  w: number
  y: number
  wall: number
  depth: number
  drop: number
}

// The sign on the roof: standing on the roof's front edge (its parapet), the
// middle of its feet at (x, y, z), its board w wide.
export interface Sign {
  x: number
  y: number
  z: number
  w: number
}

// The things a sign can show (PRODUCTS, below, draws them).
export type Product = 'croissant' | 'coffee' | 'jar' | 'flower' | 'shirt' | 'crate' | 'plate' | 'armchair' | 'cart' | 'bags' | 'boxes' | 'recycle' | 'saw'

// A sign on a roof, and what it shows.
export interface RoofSign {
  sign: Sign
  frame: Paint // the sign's border (the board inside it is white)
  product: Product
}

// A shop's front: its sign, and awnings over its windows.
export interface ShopFront extends RoofSign {
  stripes: [Paint, Paint] // the awnings' two colors
  awnings: Awning[]
}

// The ten shops, by building id (buildings.ts). Each one's color is its
// placeholder's accent in buildings.ts (the stand-in shown while its model
// loads), so a shop keeps one color throughout.
export const SHOP_FRONTS: Record<string, ShopFront> = {
  // Two big openings (a double door and a window) in a ground floor set back
  // under the floors above.
  bakery: {
    stripes: ['#ff7a2f', 'white'],
    awnings: [{ x: -0.05, w: 1.36, y: 0.73, wall: 0.65, depth: 0.32, drop: 0.13 }],
    sign: { x: 0, y: 2.38, z: 0.8, w: 0.78 },
    frame: '#ff7a2f',
    product: 'croissant',
  },
  // Its front steps back at the door: one awning over the window, one over the door.
  cafe: {
    stripes: ['#b8432f', 'white'],
    awnings: [
      { x: -0.37, w: 0.42, y: 0.65, wall: 0.62, depth: 0.26, drop: 0.1 },
      { x: 0.25, w: 0.56, y: 0.65, wall: 0.45, depth: 0.32, drop: 0.12 },
    ],
    sign: { x: 0.32, y: 1.45, z: 0.42, w: 0.66 },
    frame: '#b8432f',
    product: 'coffee',
  },
  // The door is in a porch under the floor above: the awning hangs in front of it.
  deli: {
    stripes: ['#3f8f3a', 'white'],
    awnings: [{ x: 0.22, w: 0.66, y: 0.74, wall: 0.61, depth: 0.33, drop: 0.13 }],
    sign: { x: 0.22, y: 2.38, z: 0.62, w: 0.66 },
    frame: '#3f8f3a',
    product: 'jar',
  },
  // A flat front: a door and a window under one long awning.
  'flower-shop': {
    stripes: ['#e8408f', 'white'],
    awnings: [{ x: 0, w: 1.46, y: 0.73, wall: 0.76, depth: 0.22, drop: 0.1 }],
    sign: { x: 0, y: 1.63, z: 0.72, w: 0.78 },
    frame: '#e8408f',
    product: 'flower',
  },
  // The model has a green awning of its own; ours lies just over it.
  'clothing-store': {
    stripes: ['#8e44ad', 'white'],
    awnings: [{ x: -0.035, w: 1.45, y: 0.765, wall: 0.67, depth: 0.28, drop: 0.11 }],
    sign: { x: 0, y: 2.29, z: 0.6, w: 0.78 },
    frame: '#8e44ad',
    product: 'shirt',
  },
  // A two-floor end with the door, and a one-floor wing with two windows: the
  // awning over the windows, the sign on the wing's roof.
  'general-store': {
    stripes: ['#22a85a', 'white'],
    awnings: [{ x: 0.65, w: 1.2, y: 0.62, wall: 0.59, depth: 0.3, drop: 0.1 }],
    sign: { x: 0.65, y: 0.79, z: 0.57, w: 0.84 },
    frame: '#22a85a',
    product: 'crate',
  },
  // A yellow canopy runs along the front, with a lamp over the door in its
  // middle: an awning each side of the lamp, hung on the band above.
  restaurant: {
    stripes: ['#d62f2f', 'white'],
    awnings: [
      { x: -0.68, w: 1.0, y: 0.6, wall: 0.53, depth: 0.35, drop: 0.12 },
      { x: 0.68, w: 1.0, y: 0.6, wall: 0.53, depth: 0.35, drop: 0.12 },
    ],
    sign: { x: 0, y: 1.66, z: 0.47, w: 1.0 },
    frame: '#d62f2f',
    product: 'plate',
  },
  // Balconies on every floor above: a small awning over the door, under them.
  'furniture-store': {
    stripes: ['#8a5a36', 'white'],
    awnings: [{ x: -0.05, w: 0.5, y: 0.46, wall: 0.78, depth: 0.2, drop: 0.08 }],
    sign: { x: 0, y: 2.18, z: 0.77, w: 0.8 },
    frame: '#8a5a36',
    product: 'armchair',
  },
  // A yellow band runs over the doors and windows: the awning just above it.
  supermarket: {
    stripes: ['#1f7fe0', 'white'],
    awnings: [{ x: 0, w: 2.4, y: 1.0, wall: 1.22, depth: 0.26, drop: 0.2 }],
    sign: { x: 0, y: 3.48, z: 1.2, w: 1.3 },
    frame: '#1f7fe0',
    product: 'cart',
  },
  // The entrance has a canopy of its own: an awning over the windows either side.
  'shopping-center': {
    stripes: ['#e0663a', 'white'],
    awnings: [
      { x: -1.33, w: 0.66, y: 0.585, wall: 1.05, depth: 0.3, drop: 0.12 },
      { x: 0.33, w: 0.66, y: 0.585, wall: 1.05, depth: 0.3, drop: 0.12 },
    ],
    sign: { x: -0.5, y: 3.09, z: 1.02, w: 1.4 },
    frame: '#e0663a',
    product: 'bags',
  },
}

// ---- The sheds' signs
//
// The Warehouse, the Recycling Center and the Furniture Workshop are
// Kenney's industrial sheds. Each is painted in colors of its own
// (modelPaints.ts), and has a sign on the front edge of its flat roof saying
// what it does: boxes, the recycling arrows, a saw. Their models already
// face +z, so they aren't turned. The numbers were measured on the models as
// the game fits them to their lots (shopFronts.test.ts checks them).
export const SHED_SIGNS: Record<string, RoofSign> = {
  // On the taller block's front edge.
  warehouse: { sign: { x: -0.55, y: 0.895, z: 0.86, w: 0.7 }, frame: '#3a6ea8', product: 'boxes' },
  'recycling-center': { sign: { x: -0.2, y: 0.92, z: 0.69, w: 0.8 }, frame: '#3f8a55', product: 'recycle' },
  // On the flat-roofed front corner, beside the big gable roof.
  'furniture-workshop': { sign: { x: -0.62, y: 0.66, z: 0.795, w: 0.5 }, frame: '#6e4a2f', product: 'saw' },
}

// ---- The products on the signs
//
// Each is drawn the same size: about 1 wide (x from -0.5 to 0.5) and 1 tall
// (y from 0 to 1), standing on the sign's board (z = 0) and sticking out
// toward you (+z) by at most 0.4. drawSign shrinks it to fit its board
// (kit.within), so these numbers stay simple. Being small on the screen,
// their balls are a little less round than the kit's usual (ROUND: 10
// slices instead of 14), which roughly halves their triangles.

// A T-shirt's outline, drawn from the hem round to the collar: (across, up).
const SHIRT: [number, number][] = [
  [-0.22, 0], [0.22, 0], [0.22, 0.5], [0.34, 0.42], [0.46, 0.58], [0.26, 0.72], [0.1, 0.72],
  [0, 0.64], [-0.1, 0.72], [-0.26, 0.72], [-0.46, 0.58], [-0.34, 0.42], [-0.22, 0.5],
]

const ROUND = 10 // slices round each product's balls (see above)

export const PRODUCTS: Record<Product, (kit: Kit) => void> = {
  // Five puffy rolls along an arch, the middle one the biggest, golden with darker tips.
  croissant(kit) {
    const rolls: [number, number, number, Paint][] = [
      [-0.37, 0.3, 0.11, 'rust'],
      [-0.22, 0.47, 0.15, 'lightwood'],
      [0, 0.54, 0.19, 'hay'],
      [0.22, 0.47, 0.15, 'lightwood'],
      [0.37, 0.3, 0.11, 'rust'],
    ]
    for (const [x, y, r, color] of rolls) kit.ball(r, x, y, 0.15, color, { sx: 1.15, sz: 0.75, seg: ROUND })
  },

  // A red cup of coffee on a saucer, steaming.
  coffee(kit) {
    kit.cyl(0.34, 0.05, 0, 0.06, 0.18, 'white', { seg: 20, sz: 0.5 }) // the saucer
    kit.cyl(0.19, 0.4, 0, 0.1, 0.18, 'red', { seg: 16, rTop: 0.23, sz: 0.75 }) // the cup, wider at the top
    kit.cyl(0.2, 0.02, 0, 0.49, 0.18, 'darkwood', { seg: 16, sz: 0.75 }) // the coffee
    kit.ring(0.09, 0.028, 0.25, 0.32, 0.18, 'red', 'z') // the handle
    // Steam: three small puffs rising.
    kit.ball(0.06, -0.06, 0.64, 0.18, 'white', { seg: ROUND })
    kit.ball(0.07, 0.04, 0.76, 0.18, 'white', { seg: ROUND })
    kit.ball(0.055, -0.03, 0.89, 0.18, 'white', { seg: ROUND })
  },

  // A jar of jam with a cloth tied over its lid, and a label.
  jar(kit) {
    // (sz: 0.55 squashes them front to back, so they don't stick out too far.)
    kit.cyl(0.25, 0.55, 0, 0.04, 0.2, '#b02e4a', { seg: 16, sz: 0.55 }) // the jam, seen through the glass
    kit.cyl(0.27, 0.08, 0, 0.59, 0.2, 'red', { seg: 16, sz: 0.55 }) // the lid
    kit.cyl(0.31, 0.06, 0, 0.67, 0.2, 'white', { seg: 16, rTop: 0.2, sz: 0.55 }) // the cloth over it
    kit.box(0.32, 0.22, 0.02, 0, 0.18, 0.335, 'white', { bevel: 0 }) // the label on the front
    kit.ball(0.05, 0, 0.27, 0.345, 'red', { seg: ROUND }) // a strawberry on the label
    kit.ball(0.025, 0.02, 0.32, 0.345, 'leaf', { seg: ROUND })
  },

  // A pink flower in a clay pot.
  flower(kit) {
    kit.cyl(0.13, 0.22, 0, 0, 0.2, 'terracotta', { seg: 12, rTop: 0.17 }) // the pot
    kit.cyl(0.025, 0.42, 0, 0.22, 0.2, 'leaf', { seg: 6 }) // the stem
    kit.ball(0.08, -0.11, 0.38, 0.2, 'leaf', { sx: 1.7, sy: 0.6, sz: 0.5, seg: ROUND }) // two leaves
    kit.ball(0.08, 0.11, 0.46, 0.2, 'leaf', { sx: 1.7, sy: 0.6, sz: 0.5, seg: ROUND })
    // Six petals in a ring (cos and sin go round a circle), and the middle.
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      kit.ball(0.11, Math.cos(a) * 0.17, 0.74 + Math.sin(a) * 0.17, 0.21, 'rose', { sz: 0.6, seg: ROUND })
    }
    kit.ball(0.09, 0, 0.74, 0.26, 'sunny', { sz: 0.6, seg: ROUND })
  },

  // A purple T-shirt with a white collar.
  shirt(kit) {
    kit.prism(SHIRT, 0.1, 0, 0.08, 0.07, 'violet')
    kit.prism([[-0.1, 0.72], [0.1, 0.72], [0, 0.62]], 0.02, 0, 0.08, 0.125, 'white')
  },

  // A wooden crate heaped with apples.
  crate(kit) {
    kit.box(0.8, 0.36, 0.26, 0, 0.04, 0.14, 'lightwood', { bevel: 0.02 })
    for (const y of [0.12, 0.25]) kit.box(0.82, 0.04, 0.02, 0, y, 0.275, 'wood', { bevel: 0 }) // slats
    const apples: [number, number, Paint][] = [
      [-0.27, 0.44, 'red'], [-0.09, 0.46, 'lime'], [0.09, 0.46, 'red'], [0.27, 0.44, 'red'],
      [-0.18, 0.58, 'red'], [0, 0.6, 'red'], [0.18, 0.58, 'lime'],
    ]
    for (const [x, y, color] of apples) kit.ball(0.1, x, y, 0.15, color, { seg: ROUND })
  },

  // A plate between a fork and a knife.
  plate(kit) {
    kit.rod(0.32, 0.05, 0, 0.5, 0.05, 'white', 'z', { seg: 24 }) // the plate, facing you
    kit.ring(0.26, 0.018, 0, 0.5, 0.08, '#d62f2f', 'z', { seg: 32 }) // a red line round its rim
    // The fork: a handle, a bar, and three prongs.
    kit.box(0.05, 0.42, 0.03, -0.43, 0.1, 0.06, 'steel', { bevel: 0 })
    kit.box(0.13, 0.04, 0.03, -0.43, 0.5, 0.06, 'steel', { bevel: 0 })
    for (const dx of [-0.05, 0, 0.05]) kit.box(0.02, 0.2, 0.03, -0.43 + dx, 0.53, 0.06, 'steel', { bevel: 0 })
    // The knife: a dark handle and a long blade.
    kit.box(0.06, 0.32, 0.03, 0.43, 0.1, 0.06, 'charcoal', { bevel: 0 })
    kit.box(0.07, 0.4, 0.02, 0.43, 0.42, 0.06, 'pipe', { bevel: 0 })
  },

  // A comfy armchair.
  armchair(kit) {
    for (const x of [-0.3, 0.3]) kit.box(0.06, 0.1, 0.06, x, 0, 0.24, 'darkwood', { bevel: 0 }) // front legs
    kit.box(0.72, 0.2, 0.3, 0, 0.1, 0.16, 'teal', { bevel: 0.04 }) // the seat
    kit.box(0.5, 0.08, 0.26, 0, 0.3, 0.17, 'mint', { bevel: 0.03 }) // its cushion
    kit.box(0.72, 0.44, 0.1, 0, 0.3, 0.05, 'teal', { bevel: 0.04 }) // the back
    for (const x of [-0.31, 0.31]) kit.box(0.12, 0.3, 0.3, x, 0.1, 0.16, 'teal', { bevel: 0.04 }) // the arms
  },

  // A shopping cart, side on: a basket wider at the top, a handle, two wheels.
  cart(kit) {
    kit.prism([[-0.32, 0.3], [0.36, 0.3], [0.44, 0.78], [-0.4, 0.78]], 0.16, 0, 0, 0.12, '#1f7fe0')
    // A white grid on the basket's side.
    for (const x of [-0.16, 0.04, 0.24]) kit.box(0.02, 0.44, 0.02, x, 0.32, 0.21, 'white', { bevel: 0 })
    kit.box(0.78, 0.02, 0.02, 0.02, 0.54, 0.21, 'white', { bevel: 0 })
    kit.strut([-0.4, 0.76, 0.12], [-0.47, 0.94, 0.12], 0.025, 'charcoal') // the handle
    kit.box(0.72, 0.035, 0.04, 0.02, 0.2, 0.12, 'charcoal', { bevel: 0 }) // the frame under the basket
    for (const x of [-0.26, 0.3]) kit.ball(0.075, x, 0.1, 0.12, 'charcoal', { seg: ROUND }) // the wheels
  },

  // Cardboard boxes, two with one on top, each with tape down its front.
  boxes(kit) {
    const boxes: [number, number][] = [[-0.22, 0], [0.22, 0], [0, 0.38]] // (across, up)
    for (const [x, y] of boxes) {
      kit.box(0.42, 0.36, 0.24, x, y, 0.13, '#c9965b', { bevel: 0.015 })
      kit.box(0.07, 0.36, 0.012, x, y, 0.256, '#e8d3a5', { bevel: 0 }) // the tape
    }
  },

  // The recycling sign: three green arrows chasing each other round a triangle.
  recycle(kit) {
    // The triangle's corners, on a circle (cos and sin go round it): the
    // first at the top, then a third of the way round each time.
    const corner = (i: number): [number, number] => {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / 3
      return [Math.cos(a) * 0.48, 0.5 + Math.sin(a) * 0.48]
    }
    for (let i = 0; i < 3; i++) {
      const [ax, ay] = corner(i)
      const [bx, by] = corner(i + 1)
      // A point `along` the way from corner a to corner b (0 to 1), moved
      // `out` across the side (toward the outside of the triangle).
      const length = Math.hypot(bx - ax, by - ay)
      const at = (along: number, out: number): [number, number] => [ax + (bx - ax) * along + ((by - ay) / length) * out, ay + (by - ay) * along - ((bx - ax) / length) * out]
      // The arrow: a band from its tail to its head, then the head, pointing at the next corner.
      kit.prism([at(0.16, -0.05), at(0.62, -0.05), at(0.62, 0.05), at(0.16, 0.05)], 0.06, 0, 0, 0.12, '#2f9e5a')
      kit.prism([at(0.62, -0.13), at(0.86, 0), at(0.62, 0.13)], 0.06, 0, 0, 0.12, '#2f9e5a')
    }
  },

  // A carpenter's saw: a steel blade with teeth along its edge, and a wooden handle.
  saw(kit) {
    // The blade's outline: along its back from the tip to the handle, then
    // back along its edge, every other point dipping down to make a tooth.
    const blade: [number, number][] = [[-0.47, 0.5], [0.12, 0.66], [0.12, 0.3]]
    for (let i = 1; i <= 10; i++) {
      const t = i / 11 // from the handle (0) toward the tip (1)
      blade.push([0.12 - 0.59 * t, 0.3 + 0.2 * t - (i % 2 ? 0.06 : 0)])
    }
    kit.prism(blade, 0.03, 0, 0, 0.1, 'steel')
    // The handle: a wooden grip with a dark hole for the hand.
    kit.box(0.3, 0.42, 0.08, 0.25, 0.26, 0.1, 'rust', { bevel: 0.02 })
    kit.box(0.14, 0.2, 0.02, 0.27, 0.37, 0.145, 'darkwood', { bevel: 0 })
  },

  // Three shopping bags with handles, in three colors.
  bags(kit) {
    const bags: [number, number, number, Paint][] = [
      [-0.27, 0.3, 0.46, 'coral'],
      [0.25, 0.32, 0.52, 'aqua'],
      [0, 0.36, 0.62, 'violet'],
    ]
    for (const [x, w, h, color] of bags) {
      kit.box(w, h, 0.16, x, 0, 0.1 + (x === 0 ? 0.06 : 0), color, { bevel: 0.02 })
      // A handle: half a ring standing on top (arc: half a circle, starting at +x).
      kit.ring(w * 0.26, 0.022, x, h, 0.1 + (x === 0 ? 0.06 : 0), 'white', 'z', { arc: Math.PI, seg: 12 })
    }
  },
}

// ---- Putting a shop front together

// Draw a shop's front into a kit: its awnings and its sign.
export function drawShopFront(kit: Kit, front: ShopFront, id = '') {
  for (const a of front.awnings) kit.awning('+z', a.wall, a.x, a.y, a.w, front.stripes, { depth: a.depth, drop: a.drop })
  drawSign(kit, front)
  // A kitchen's flue pipe on the roof, behind the sign, that puffs steam at
  // the shop's busy hours (STEAM_HOURS, chimneys.ts).
  if (id in STEAM_HOURS) {
    const { x, y, z, w } = front.sign
    const fx = x + w * 0.35
    const fz = z - 0.35
    kit.cyl(0.035, 0.22, fx, y, fz, 'steel', { seg: 8 })
    kit.cyl(0.05, 0.03, fx, y + 0.22, fz, 'charcoal', { seg: 8 })
    kit.chimney(fx, y + 0.25, fz, 0.07)
  }
}

// The board's shape: how tall for how wide, and how high its feet hold it.
export const SIGN_HEIGHT = 0.62 // times its width
const FEET = 0.05

// A sign standing on the roof's edge: two short feet, a colored frame, a
// white board on each side, and the product on both boards. (A shop can be
// built facing any way, and the camera turns, so the back of the sign is
// often the side you see. With the product on both, every shop still
// reads at a glance.)
export function drawSign(kit: Kit, front: RoofSign) {
  const { x, y, z, w } = front.sign
  const h = w * SIGN_HEIGHT
  for (const side of [-1, 1]) kit.box(0.04, FEET + 0.02, 0.04, x + side * w * 0.3, y, z, 'charcoal', { bevel: 0 })
  const bottom = y + FEET
  kit.box(w, h, 0.05, x, bottom, z, front.frame, { bevel: 0.015 })
  // The boards: a little smaller than the frame, so it shows round them.
  // (Lit from inside after dark: the 'sign' finish, kit.ts.)
  for (const side of [-1, 1]) kit.box(w - 0.06, h - 0.06, 0.02, x, bottom + 0.03, z + side * 0.03, 'white', { bevel: 0.006, finish: 'sign' })
  // The product, drawn at its usual size (about 1 across) and shrunk by
  // within() to 85% of the board's height. The second one is turned half
  // round (Math.PI) so it faces out of the back board.
  const size = h * 0.85
  kit.within(x, bottom + h * 0.1, z + 0.04, 0, () => PRODUCTS[front.product](kit), size)
  kit.within(x, bottom + h * 0.1, z - 0.04, Math.PI, () => PRODUCTS[front.product](kit), size)
}

// Draw a building's front into a kit: a shop's awnings and sign, or a shed's sign.
export function drawFront(kit: Kit, id: string) {
  if (SHOP_FRONTS[id]) drawShopFront(kit, SHOP_FRONTS[id], id)
  else drawSign(kit, SHED_SIGNS[id])
}

// Has this building (by id) a front to build: a shop, or one of the sheds?
export const hasFront = (id: string) => id in SHOP_FRONTS || id in SHED_SIGNS

// A copy of a building's front, ready to add to the building (models.ts). The
// modelling kit is downloaded the first time one is wanted (it's in a file
// of its own); each kind of building's front is built once and shared.
const built = new Map<string, Promise<THREE.Group>>()
export function loadShopFront(id: string): Promise<THREE.Group> {
  let model = built.get(id)
  if (!model) {
    model = import('./kit').then(({ Kit }) => {
      const kit = new Kit()
      drawFront(kit, id)
      return kit.build()
    })
    built.set(id, model)
  }
  // clone() makes a new object sharing the same shapes and materials.
  return model.then((front) => front.clone())
}
