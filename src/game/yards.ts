import * as THREE from 'three'
import type { BuildingType } from './buildings'
import { Kit, type Paint } from './kit'

// Yards and street props for the bought-in houses and shops.
//
// Our own models (the lodge, the bakehouse, the fisherman's cottage) come
// with a little world around them: a path, flowers, a fence, a barrel. The
// Kenney houses and shops were just boxes on the grass, which made them look
// unfinished beside the others. So each gets some surroundings, built with
// our modelling kit (kit.ts) in the free space of its lot:
//   - a house: a mailbox, bushes at its corners, a flower bed along its
//     front, a fence or hedge along the lot's front edge, and a small tree
//     out back (when there's room),
//   - a shop: planters at its corners, and out front the things that say
//     what it sells: café tables, flower buckets, a bakery's chalk board...
//
// Where the free space is comes from measuring the building's model (its box
// on the lot), so each yard fits its house, whatever its shape. The lot's
// middle is (0, 0); +z is the front, toward the camera and the street.
//
// A yard is built once per kind of building and look (variant), merged into
// one mesh by the kit, and shared by every building of that kind.

export type YardKind = 'home' | 'shop'

// Which kind of yard a building gets, if any.
export function yardKind(type: BuildingType): YardKind | null {
  const url = type.model ?? ''
  if (url.includes('/models/suburban/')) return 'home'
  if (url.includes('/models/commercial/')) return 'shop'
  return null
}

// Houses are drawn a little smaller on their lots than other buildings, to
// leave room for a yard (fitToFootprint): 80% of the lot, not 90%...
export const HOME_FILL = 0.8
// ...and set back a little, so the front yard is the bigger one.
export const HOME_SETBACK = 0.06

// The free space: the lot's half-sizes and the building's box on it.
interface Space {
  hx: number
  hz: number
  box: THREE.Box3
}

// How many looks each kind has (a building's look: its id, mod this).
const VARIANTS = 3

const cache = new Map<string, THREE.Group>()

// The yard for a building of this type, on its lot, measured from its model
// (already fitted: models.ts). variant: any whole number (the building's id).
export function buildYard(type: BuildingType, fitted: THREE.Object3D, variant: number): THREE.Group | null {
  const kind = yardKind(type)
  if (!kind) return null
  const look = Math.abs(variant) % VARIANTS
  const key = `${type.id}:${look}`
  let yard = cache.get(key)
  if (!yard) {
    fitted.updateMatrixWorld(true)
    const space: Space = { hx: type.size.x / 2, hz: type.size.z / 2, box: new THREE.Box3().setFromObject(fitted) }
    const kit = new Kit()
    if (kind === 'home') homeYard(kit, space, look)
    else shopFront(kit, space, type.id, look)
    yard = kit.build()
    yard.name = 'yard'
    cache.set(key, yard)
  }
  // A copy that shares the shapes and paint (cheap).
  return yard.clone()
}

// ---- Houses

const MAILBOXES: Paint[] = ['firered', 'navy', 'leaf']
const FLOWERS: Paint[][] = [
  ['rose', 'sunny', 'white'],
  ['violet', 'coral', 'sunny'],
  ['white', 'rose', 'violet'],
]

function homeYard(kit: Kit, { hx, hz, box }: Space, look: number) {
  const front = box.max.z // the house's front wall
  const frontRoom = hz - front // how deep the front yard is
  const sideRoom = hx - box.max.x // how wide the yard at its right side is

  // Along the lot's front edge: a white picket fence, a low hedge, or
  // nothing (an open lawn), each with a gap in the middle for the path.
  const edge = hz - 0.03
  if (look === 0) {
    kit.fence(-hx + 0.07, edge, -0.16, edge, 'white', { h: 0.1 })
    kit.fence(0.16, edge, hx - 0.07, edge, 'white', { h: 0.1 })
  } else if (look === 1) {
    kit.hedgeRow(hx - 0.22, (-hx - 0.16) / 2 + 0.02, edge - 0.02, { h: 0.08, d: 0.07 })
    kit.hedgeRow(hx - 0.22, (hx + 0.16) / 2 - 0.02, edge - 0.02, { h: 0.08, d: 0.07 })
  }
  // A path of stepping stones from the gate to the house.
  for (let z = edge - 0.07; z > front + 0.03; z -= 0.09) kit.disc(0.035, 0.012, 0, 0, z, 'path', { sx: 1.3, seg: 8 })

  // The mailbox, by the gate.
  kit.box(0.018, 0.1, 0.018, 0.24, 0, edge - 0.06, 'wooddark', { bevel: 0 })
  kit.box(0.06, 0.04, 0.035, 0.24, 0.1, edge - 0.06, MAILBOXES[look], { bevel: 0.006 })

  // A flower bed along the front wall, on one side of the path, and bushes
  // at the house's front corners.
  if (frontRoom > 0.12) {
    const side = look === 2 ? 1 : -1
    const w = Math.min(0.45, (box.max.x - box.min.x) / 2 - 0.12)
    if (w > 0.15) kit.flowerBed(w, 0.08, side * (0.08 + w / 2), front + 0.06, FLOWERS[look])
    // (The bushes and the tree sway in the breeze: wind.ts.)
    kit.swaying('sway', () => {
      kit.bush(box.min.x + 0.03, front + 0.04, 0.055, 'hedge')
      kit.bush(box.max.x - 0.03, front + 0.04, 0.055, 'hedge', look === 1 ? 'rose' : undefined)
    })
  }

  kit.swaying('sway', () => {
    // A small tree out back on the right, if there's room beside the house.
    if (sideRoom > 0.12) kit.tree(hx - 0.17, -hz + 0.17, 0.42, look === 2 ? 'leaf' : 'foliage')
    // And a shrub at the back left.
    kit.bush(-hx + 0.1, -hz + 0.1, 0.07, 'foliagedark')
  })
}

// ---- Shops

// How much bigger than measured the shop props are drawn.
const PROP_SCALE = 1.7

// What each shop puts out front, drawn at (x, z) on the pavement in front.
const STREET_PROPS: Record<string, (kit: Kit, x: number, z: number) => void> = {
  cafe: (kit, x, z) => {
    cafeTable(kit, x - 0.18, z, 'coral')
    cafeTable(kit, x + 0.18, z, 'coral')
  },
  restaurant: (kit, x, z) => {
    cafeTable(kit, x - 0.3, z, 'navy')
    cafeTable(kit, x, z, 'white')
    cafeTable(kit, x + 0.3, z, 'navy')
  },
  bakery: (kit, x, z) => {
    chalkBoard(kit, x - 0.15, z)
    crate(kit, x + 0.12, z, 'lightwood', 'hay')
  },
  'flower-shop': (kit, x, z) => {
    for (const [dx, bloom] of [[-0.2, 'rose'], [-0.09, 'sunny'], [0.02, 'violet'], [0.13, 'white']] as const) bucket(kit, x + dx, z, bloom)
  },
  deli: (kit, x, z) => {
    chalkBoard(kit, x - 0.12, z)
    crate(kit, x + 0.1, z, 'lightwood', 'red')
  },
  'clothing-store': (kit, x, z) => clothesRack(kit, x, z),
  'furniture-store': (kit, x, z) => armchair(kit, x, z),
  'general-store': (kit, x, z) => {
    barrel(kit, x - 0.16, z)
    crate(kit, x, z, 'lightwood', 'orange')
    crate(kit, x + 0.12, z, 'wooddark', 'lime')
  },
  supermarket: (kit, x, z) => {
    for (const dx of [-0.08, 0, 0.08]) cart(kit, x - 0.2 + dx, z)
    kit.bench(x + 0.25, z, 0, 'lightwood', 0.55)
  },
  'shopping-center': (kit, x, z) => {
    for (const dx of [-0.08, 0, 0.08]) cart(kit, x - 0.35 + dx, z)
    kit.bench(x + 0.1, z, 0, 'lightwood', 0.55)
    kit.bench(x + 0.45, z, 0, 'lightwood', 0.55)
  },
}

function shopFront(kit: Kit, { hx, hz, box }: Space, id: string, look: number) {
  const front = box.max.z
  // The pavement out front, between the shop and the lot's edge. Shops
  // stand close to the street, so the bigger props (a café's parasols) may
  // lean a little out over the pavement beyond the lot.
  const z = Math.min(hz - 0.06, front + Math.max(0.06, (hz - front) / 2))
  // (Drawn at street-furniture size: the props below are measured small,
  // then everything out front is made PROP_SCALE times bigger.)
  const S = PROP_SCALE
  // Planters with shrubs at the shop's two front corners.
  for (const x of [Math.max(-hx + 0.08, box.min.x + 0.07), Math.min(hx - 0.08, box.max.x - 0.07)]) {
    kit.within(x, 0, z, 0, () => {
      kit.box(0.08, 0.06, 0.08, 0, 0, 0, 'stone', { bevel: 0.01 })
      kit.swaying('sway', () => kit.bush(0, 0, 0.045, 'hedge', look === 1 ? 'rose' : undefined, 0.06))
    }, S)
  }
  const middle = (box.min.x + box.max.x) / 2
  const props = STREET_PROPS[id]
  kit.within(middle, 0, z, 0, () => {
    if (props) props(kit, 0, 0)
    else {
      // Flats and others: a bench and a bike rack.
      kit.bench(-0.1, 0, 0, 'lightwood', 0.55)
      bikeRack(kit, 0.12, 0)
    }
  }, S)
}

// A round café table with two stools and a parasol.
function cafeTable(kit: Kit, x: number, z: number, parasol: Paint) {
  kit.cyl(0.008, 0.07, x, 0, z, 'charcoal', { seg: 6 })
  kit.cyl(0.04, 0.01, x, 0.07, z, 'white', { seg: 10 })
  for (const dx of [-0.055, 0.055]) kit.cyl(0.016, 0.045, x + dx, 0, z, 'charcoal', { seg: 6 })
  // The parasol sways a little in the breeze (wind.ts).
  kit.swaying('sway', () => {
    kit.cyl(0.005, 0.1, x, 0.08, z, 'white', { seg: 4 })
    kit.cyl(0.09, 0.035, x, 0.17, z, parasol, { seg: 8, rTop: 0.005 })
  })
}

// A chalk A-board sign: two dark boards leaning together.
function chalkBoard(kit: Kit, x: number, z: number) {
  kit.prism([[-0.035, 0], [0.035, 0], [0, 0.1]], 0.06, x, 0, z, 'ink', 'x')
  kit.box(0.045, 0.05, 0.002, x, 0.025, z + 0.03, 'white', { bevel: 0 })
}

// A wooden crate of goods.
function crate(kit: Kit, x: number, z: number, wood: Paint, goods: Paint) {
  kit.box(0.08, 0.05, 0.06, x, 0, z, wood, { bevel: 0.005 })
  for (const dx of [-0.02, 0.02]) kit.ball(0.018, x + dx, 0.055, z, goods)
}

// A bucket of flowers.
function bucket(kit: Kit, x: number, z: number, bloom: Paint) {
  kit.cyl(0.03, 0.05, x, 0, z, 'steel', { seg: 8, rTop: 0.035 })
  kit.swaying('sway', () => {
    kit.ball(0.03, x, 0.065, z, 'foliage', { lumpy: true })
    for (const [dx, dz] of [[-0.015, 0.01], [0.015, 0.005], [0, -0.012]]) kit.ball(0.014, x + dx, 0.088, z + dz, bloom)
  })
}

// A rail of clothes on hangers.
function clothesRack(kit: Kit, x: number, z: number) {
  for (const dx of [-0.13, 0.13]) kit.box(0.01, 0.14, 0.01, x + dx, 0, z, 'steel', { bevel: 0 })
  kit.box(0.27, 0.01, 0.01, x, 0.14, z, 'steel', { bevel: 0 })
  const shirts: Paint[] = ['coral', 'aqua', 'sunny', 'violet', 'white', 'rose']
  shirts.forEach((c, i) => kit.box(0.03, 0.07, 0.035, x - 0.1 + i * 0.04, 0.065, z, c, { bevel: 0.004 }))
}

// A comfy armchair on display.
function armchair(kit: Kit, x: number, z: number) {
  kit.box(0.12, 0.045, 0.1, x, 0, z, 'teal', { bevel: 0.01 })
  kit.box(0.12, 0.09, 0.025, x, 0.04, z - 0.04, 'teal', { bevel: 0.01 })
  for (const dx of [-0.055, 0.055]) kit.box(0.02, 0.07, 0.1, x + dx, 0.03, z, 'teal', { bevel: 0.008 })
}

// A wooden barrel.
function barrel(kit: Kit, x: number, z: number) {
  kit.cyl(0.035, 0.09, x, 0, z, 'wood', { seg: 10 })
  for (const y of [0.02, 0.065]) kit.cyl(0.037, 0.008, x, y, z, 'charcoal', { seg: 10 })
}

// A shopping cart.
function cart(kit: Kit, x: number, z: number) {
  kit.box(0.05, 0.035, 0.07, x, 0.025, z, 'steel', { bevel: 0.004 })
  for (const dz of [-0.025, 0.025]) kit.box(0.05, 0.01, 0.01, x, 0.005, z + dz, 'tyre', { bevel: 0 })
}

// A bike rack with one bike.
function bikeRack(kit: Kit, x: number, z: number) {
  for (const dx of [-0.05, 0, 0.05]) kit.ring(0.03, 0.005, x + dx, 0.03, z, 'steel', 'x', { arc: Math.PI, seg: 8 })
  kit.ring(0.025, 0.005, x - 0.03, 0.025, z + 0.025, 'tyre', 'z', { seg: 10 })
  kit.ring(0.025, 0.005, x + 0.03, 0.025, z + 0.025, 'tyre', 'z', { seg: 10 })
  kit.box(0.06, 0.008, 0.008, x, 0.045, z + 0.025, 'firered', { bevel: 0 })
}
