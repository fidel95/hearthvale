import type { Kit, Paint } from './kit'
import { DECK_Y, FERRY, MARINA, PIER, SLIPWAY } from './harbor'

// The harbor district's models, made with the code modelling kit (kit.ts),
// like kitModels.ts: each builder makes one model at its true size, its
// footprint's center at the origin and its front toward +z.
//
// The waterfront ones (the Fishing Pier, Boatyard, Ferry Terminal and
// Marina) face the sea: their front edge is the shoreline, and what stands
// out over the water (jetties, pontoons, the slipway) is drawn inside
// k.offshore(), which may reach past the footprint into the sea in front
// (the building's facesSea rows). Where their boats tie up is in harbor.ts,
// shared with HarborView, which sails them.

type Builder = (k: Kit) => void

// ---- Bits of the waterfront, used by several models

// A wooden pile, from below the waves up to `top`.
function pile(k: Kit, x: number, z: number, top = DECK_Y + 0.05, r = 0.028) {
  k.cyl(r, top + 0.22, x, -0.22, z, 'wooddark', { seg: 8 })
}

// A plank deck on piles, w wide (x) and from z0 out to z1, its top at DECK_Y.
function deck(k: Kit, x: number, w: number, z0: number, z1: number, o: { piles?: boolean; color?: Paint; y?: number } = {}) {
  const d = z1 - z0
  const top = o.y ?? DECK_Y
  k.box(w, 0.05, d, x, top - 0.05, (z0 + z1) / 2, o.color ?? 'lightwood', { bevel: 0.008 })
  // The seams between the planks, across the deck.
  const n = Math.max(2, Math.round(d / 0.14))
  for (let i = 1; i < n; i++) k.box(w - 0.02, 0.004, 0.008, x, top, z0 + (i * d) / n, 'wood', { bevel: 0 })
  if (o.piles === false) return
  // Piles down each side, their tops showing above the deck as posts.
  const rows = Math.max(2, Math.round(d / 0.45) + 1)
  for (let i = 0; i < rows; i++) {
    const z = z0 + 0.05 + (i * (d - 0.1)) / (rows - 1)
    for (const side of [-1, 1]) pile(k, x + side * (w / 2 - 0.015), z, top + 0.05)
  }
}

// A deck running across (along x) instead, from x0 to x1, d deep at z.
function deckAcross(k: Kit, x0: number, x1: number, z: number, d: number, o: { y?: number } = {}) {
  const w = x1 - x0
  const top = o.y ?? DECK_Y
  k.box(w, 0.05, d, (x0 + x1) / 2, top - 0.05, z, 'lightwood', { bevel: 0.008 })
  const n = Math.max(2, Math.round(w / 0.14))
  for (let i = 1; i < n; i++) k.box(0.008, 0.004, d - 0.02, x0 + (i * w) / n, top, z, 'wood', { bevel: 0 })
  const cols = Math.max(2, Math.round(w / 0.45) + 1)
  for (let i = 0; i < cols; i++) pile(k, x0 + 0.05 + (i * (w - 0.1)) / (cols - 1), z + d / 2 - 0.015, top + 0.05)
}

// A short iron post to tie a boat to.
function bollard(k: Kit, x: number, y: number, z: number) {
  k.cyl(0.026, 0.06, x, y, z, 'charcoal', { seg: 10 })
  k.cyl(0.036, 0.018, x, y + 0.06, z, 'charcoal', { seg: 10 })
}

// A fish lying on its side, nose toward +x: a body and a tail.
function fish(k: Kit, x: number, y: number, z: number, color: Paint = 'pipe') {
  k.ball(0.021, x, y, z, color, { sx: 2.3, sy: 0.6 })
  k.box(0.028, 0.008, 0.034, x - 0.055, y - 0.004, z, color, { bevel: 0, ry: Math.PI / 4 })
}

// A blue crate of fish on ice.
function fishCrate(k: Kit, x: number, y: number, z: number) {
  k.box(0.2, 0.08, 0.14, x, y, z, 'blue', { bevel: 0.01 })
  k.box(0.18, 0.01, 0.12, x, y + 0.072, z, 'snow', { bevel: 0 })
  fish(k, x - 0.02, y + 0.09, z - 0.035)
  fish(k, x + 0.02, y + 0.09, z + 0.005, 'salmon')
  fish(k, x - 0.01, y + 0.09, z + 0.04)
}

// A float or buoy, with a little flag stick on top.
function buoy(k: Kit, x: number, y: number, z: number, color: Paint, r = 0.04) {
  k.ball(r, x, y + r, z, color, { sy: 1.25 })
  k.cyl(0.006, r * 1.5, x, y + r * 2.1, z, 'charcoal', { seg: 4 })
}

// A coil of rope.
function ropeCoil(k: Kit, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) k.ring(0.05 - i * 0.008, 0.011, x, y + 0.011 + i * 0.017, z, 'khaki', 'y', { seg: 14 })
}

// A half-circle outline (across, up) of radius r, for arched shapes made with prism().
function arch(r: number, n = 8): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i): [number, number] => [-Math.cos((i / n) * Math.PI) * r, Math.sin((i / n) * Math.PI) * r])
}

// A lobster pot: a wooden base with a net over hoops, lying along x.
function lobsterPot(k: Kit, x: number, y: number, z: number, s = 1) {
  k.box(0.26 * s, 0.03 * s, 0.18 * s, x, y, z, 'wood', { bevel: 0.006 })
  k.prism(arch(0.085 * s), 0.24 * s, x, y + 0.03 * s, z, 'khaki', 'x')
  for (const dx of [-0.11, 0, 0.11]) k.ring(0.088 * s, 0.009 * s, x + dx * s, y + 0.03 * s, z, 'wooddark', 'x', { arc: Math.PI, seg: 10 })
}

// A ring-shaped lifebuoy facing the given way, red with white bands.
function lifebuoy(k: Kit, x: number, y: number, z: number, axis: 'x' | 'z' = 'z') {
  k.ring(0.055, 0.017, x, y, z, 'red', axis, { seg: 16 })
  for (const a of [0.8, 2.4, 3.9, 5.5]) {
    const u = Math.cos(a) * 0.055
    const v = Math.sin(a) * 0.055
    if (axis === 'z') k.box(0.02, 0.036, 0.04, x + u, y + v - 0.018, z, 'white', { bevel: 0 })
    else k.box(0.04, 0.036, 0.02, x, y + v - 0.018, z + u, 'white', { bevel: 0 })
  }
}

// A lantern on a post, standing on a deck at height y.
function postLamp(k: Kit, x: number, y: number, z: number, h = 0.42) {
  k.cyl(0.014, h, x, y, z, 'charcoal', { seg: 6 })
  k.cyl(0.03, 0.055, x, y + h, z, 'light', { seg: 6, rTop: 0.038, finish: 'glow' })
  k.cyl(0.045, 0.03, x, y + h + 0.055, z, 'charcoal', { seg: 6, rTop: 0.01 })
}

// A gull resting on a post or roof, facing +x.
function gull(k: Kit, x: number, y: number, z: number) {
  k.ball(0.03, x, y + 0.03, z, 'white', { sx: 1.5, sy: 0.9 })
  k.ball(0.018, x + 0.04, y + 0.055, z, 'white')
  k.box(0.02, 0.006, 0.008, x + 0.062, y + 0.052, z, 'sunny', { bevel: 0 })
  k.box(0.05, 0.012, 0.05, x - 0.01, y + 0.04, z, 'stonedark', { bevel: 0 })
}

// A clapboard wall: thin darker lines across a wall, every `step` up.
function clapboard(k: Kit, face: '+z' | '+x' | '-x', at: number, u: number, width: number, y0: number, y1: number, color: Paint, step = 0.08) {
  for (let y = y0 + step; y < y1 - 0.02; y += step) k.onFace(face, at, u, y, width, 0.008, 0.012, color, { bevel: 0 })
}

// ---- The Fishing Pier (2×2): a red net shed on the shore and a jetty out to sea.

function fishingPier(k: Kit) {
  k.ground(1.96, 1.96, 'sand', 0.03)
  // A boardwalk along the water's edge, from the shed to the jetty.
  k.box(1.96, 0.04, 0.62, 0, 0.03, 0.67, 'lightwood', { bevel: 0.006 })
  for (let i = 1; i < 12; i++) k.box(0.007, 0.004, 0.6, -0.98 + i * 0.163, 0.07, 0.67, 'wood', { bevel: 0 })
  // The net shed: red clapboard, white corners, its gable to the sea.
  const x0 = -0.42
  const z0 = -0.4
  const W = 0.95
  const D = 0.9
  k.box(W + 0.05, 0.05, D + 0.05, x0, 0.03, z0, 'stonedark', { bevel: 0.01 })
  k.box(W, 0.5, D, x0, 0.08, z0, 'barnred', { bevel: 0.015, gradient: true })
  const front = z0 + D / 2
  clapboard(k, '+z', front, x0, W, 0.08, 0.58, 'brickdark')
  clapboard(k, '+x', x0 + W / 2, z0, D, 0.08, 0.58, 'brickdark')
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.045, 0.5, 0.045, x0 + sx * (W / 2), 0.08, z0 + sz * (D / 2), 'white', { bevel: 0.006 })
  k.gableRoof(W, D, 0.34, x0, 0.58, z0, 'roofgray', 'barnred', { overhang: 0.07, ridge: 'z' })
  // Big doors (one rolled half open), a window and a round window in the gable.
  k.onFace('+z', front, x0 - 0.14, 0.08, 0.44, 0.38, 0.03, 'white')
  k.onFace('+z', front + 0.012, x0 - 0.14, 0.1, 0.39, 0.34, 0.02, 'wooddark', { bevel: 0 })
  k.onFace('+z', front + 0.03, x0 - 0.24, 0.1, 0.19, 0.34, 0.02, 'brickdark', { bevel: 0 })
  k.window('+z', front, x0 + 0.28, 0.24, { w: 0.18, h: 0.2 })
  k.ring(0.06, 0.016, x0, 0.75, front + 0.015, 'white', 'z', { seg: 14 })
  k.rod(0.048, 0.02, x0, 0.75, front + 0.01, 'glass', 'z', { seg: 14, finish: 'shiny' })
  // A fish sign over the door.
  k.onFace('+z', front + 0.01, x0 - 0.14, 0.5, 0.3, 0.07, 0.02, 'white')
  fish(k, x0 - 0.14, 0.535, front + 0.04, 'blue')
  // Floats and a lifebuoy hung on the side wall, a lamp at the corner.
  for (const [dz, c] of [[-0.28, 'orange'], [-0.1, 'white'], [0.08, 'orange']] as [number, Paint][]) k.ball(0.045, x0 + W / 2 + 0.05, 0.36, z0 + dz, c, { sy: 1.3 })
  lifebuoy(k, x0 + W / 2 + 0.02, 0.28, z0 + 0.3, 'x')
  // The ice machine that keeps the catch fresh, with a pipe into the shed.
  k.box(0.26, 0.3, 0.22, 0.62, 0.03, -0.62, 'snow', { bevel: 0.02 })
  k.box(0.27, 0.04, 0.23, 0.62, 0.22, -0.62, 'blue', { bevel: 0.006 })
  k.onFace('+z', -0.51, 0.62, 0.08, 0.1, 0.1, 0.012, 'steel', { bevel: 0 })
  k.strut([0.49, 0.25, -0.62], [x0 + W / 2, 0.25, -0.62], 0.015, 'steel')
  // Crates of fish, lobster pots, rope and a net rack.
  fishCrate(k, 0.26, 0.07, 0.6)
  fishCrate(k, 0.5, 0.07, 0.6)
  fishCrate(k, 0.38, 0.15, 0.6)
  lobsterPot(k, 0.7, 0.03, -0.15, 0.9)
  lobsterPot(k, 0.7, 0.13, -0.15, 0.8)
  ropeCoil(k, -0.78, 0.07, 0.75)
  for (const z of [0.05, 0.42]) k.box(0.035, 0.42, 0.035, 0.85, 0.03, z, 'wood', { bevel: 0.004 })
  k.box(0.03, 0.03, 0.42, 0.85, 0.44, 0.235, 'wood', { bevel: 0 })
  k.box(0.012, 0.3, 0.36, 0.85, 0.14, 0.235, 'teal', { bevel: 0 })
  for (let i = 0; i < 4; i++) k.ball(0.018, 0.85, 0.43, 0.09 + i * 0.1, 'peach')
  k.lamp(-0.86, 0.36, 0.5)
  // Out over the water: the jetty, its T-head and the boat's berth on the right.
  k.offshore(() => {
    const { halfWidth, end } = PIER.jetty
    deck(k, 0, halfWidth * 2, 1.0, end)
    deckAcross(k, -0.55, 0.2, end - 0.16, 0.3)
    for (const z of [PIER.berth.z - 0.3, PIER.berth.z + 0.3]) bollard(k, halfWidth - 0.03, DECK_Y, z)
    // A ladder down to the water beside the berth, and fenders.
    for (const dz of [-0.05, 0.05]) k.box(0.012, 0.3, 0.012, halfWidth + 0.01, DECK_Y - 0.25, 1.35 + dz, 'charcoal', { bevel: 0 })
    for (let i = 0; i < 4; i++) k.box(0.012, 0.008, 0.1, halfWidth + 0.01, DECK_Y - 0.22 + i * 0.07, 1.35, 'charcoal', { bevel: 0 })
    for (const z of [1.7, 2.2]) k.rod(0.025, 0.12, halfWidth + 0.02, DECK_Y - 0.06, z, 'tyre', 'z', { seg: 10 })
    postLamp(k, -0.48, DECK_Y, end - 0.06)
    k.box(0.03, 0.32, 0.03, -0.26, DECK_Y, end - 0.06, 'white', { bevel: 0 })
    lifebuoy(k, -0.26, DECK_Y + 0.25, end - 0.03)
    fishCrate(k, -0.1, DECK_Y, end - 0.18)
    ropeCoil(k, 0.1, DECK_Y, end - 0.1)
    gull(k, -halfWidth + 0.015, DECK_Y + 0.05, 1.55)
  })
}

// ---- The Fish Market (3×2): an open market hall with counters of fish on ice.

function fishMarket(k: Kit) {
  k.ground(2.95, 1.95, 'path', 0.03)
  for (let i = 0; i < 6; i++) k.box(0.47, 0.004, 1.9, -1.2 + i * 0.48, 0.032, 0, i % 2 ? 'stone' : 'path', { bevel: 0 })
  const z0 = -0.25
  const W = 2.5
  const D = 1.15
  const back = z0 - D / 2
  const front = z0 + D / 2
  // The hall: a white back wall and ends, blue posts along the open front.
  k.box(W, 0.05, D, 0, 0.03, z0, 'stonedark', { bevel: 0.01 })
  k.box(W, 0.62, 0.12, 0, 0.08, back + 0.06, 'snow', { bevel: 0.015 })
  for (const s of [-1, 1]) k.box(0.12, 0.62, D, s * (W / 2 - 0.06), 0.08, z0, 'snow', { bevel: 0.015 })
  for (const x of [-1.19, -0.4, 0.4, 1.19]) k.box(0.07, 0.62, 0.07, x, 0.08, front - 0.04, 'navy', { bevel: 0.01 })
  k.box(W + 0.04, 0.07, 0.09, 0, 0.66, front - 0.04, 'navy', { bevel: 0.01 })
  k.gableRoof(W, D, 0.36, 0, 0.73, z0, 'roofblue', 'snow', { overhang: 0.1 })
  // A lantern along the ridge (louvres to let the air through, a little roof
  // of its own), a gold fish weathervane on top, and a round window in each gable.
  k.box(1.1, 0.14, 0.24, 0, 1.06, z0, 'snow', { bevel: 0.01 })
  for (let i = 0; i < 9; i++) k.onFace('+z', z0 + 0.12, -0.48 + i * 0.12, 1.08, 0.07, 0.09, 0.012, 'navy', { bevel: 0 })
  k.gableRoof(1.1, 0.24, 0.08, 0, 1.2, z0, 'roofblue', 'snow', { overhang: 0.05 })
  k.cyl(0.008, 0.18, 0.3, 1.27, z0, 'charcoal', { seg: 5 })
  k.ball(0.06, 0.3, 1.47, z0, 'gold', { sx: 2.2, sy: 0.8, sz: 0.35 })
  k.prism([[-0.11, 0], [-0.2, 0.07], [-0.2, -0.07]], 0.02, 0.3, 1.47, z0, 'gold', 'z')
  for (const s of [-1, 1]) k.rod(0.07, 0.02, s * (W / 2 + 0.005), 0.84, z0, 'glass', 'x', { seg: 14, finish: 'shiny' })
  // A sign over the middle bay: a blue fish on a white board.
  k.onFace('+z', front + 0.02, 0, 0.75, 0.5, 0.16, 0.03, 'white')
  fish(k, 0.02, 0.83, front + 0.05, 'blue')
  fish(k, -0.14, 0.83, front + 0.05, 'salmon')
  fish(k, 0.18, 0.83, front + 0.05, 'salmon')
  // Striped awnings under the front beam.
  for (const x of [-0.8, 0, 0.8]) k.awning('+z', front - 0.02, x, 0.62, 0.74, ['blue', 'white'], { depth: 0.22, drop: 0.09 })
  // Three counters of fish on crushed ice, each with its fishmonger's scale.
  for (const [i, x] of [-0.8, 0, 0.8].entries()) {
    k.box(0.66, 0.24, 0.34, x, 0.08, z0 + 0.22, 'white', { bevel: 0.015 })
    k.onFace('+z', z0 + 0.39, x, 0.12, 0.6, 0.05, 0.012, 'blue', { bevel: 0 })
    k.box(0.6, 0.03, 0.28, x, 0.32, z0 + 0.22, 'snow', { bevel: 0.008 })
    const colors: Paint[] = i === 1 ? ['salmon', 'pipe', 'salmon'] : ['pipe', 'salmon', 'pipe']
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) fish(k, x - 0.18 + c * 0.17, 0.36, z0 + 0.13 + r * 0.08, colors[(r + c) % 3])
    k.cyl(0.02, 0.18, x + 0.26, 0.35, z0 + 0.06, 'steel', { seg: 6 })
    k.cyl(0.05, 0.012, x + 0.26, 0.53, z0 + 0.06, 'steel', { seg: 12 })
  }
  // Crates and a barrel of ice out front, a handcart, a gull on the roof.
  fishCrate(k, 1.15, 0.03, 0.72)
  fishCrate(k, 1.15, 0.11, 0.72)
  fishCrate(k, 0.92, 0.03, 0.75)
  k.cyl(0.09, 0.2, -1.15, 0.03, 0.7, 'wood', { seg: 12 })
  for (const y of [0.08, 0.18]) k.ring(0.092, 0.006, -1.15, y, 0.7, 'charcoal', 'y', { seg: 14 })
  k.ball(0.075, -1.15, 0.24, 0.7, 'snow', { sy: 0.5, lumpy: true })
  k.box(0.32, 0.05, 0.2, -0.7, 0.12, 0.76, 'wood', { bevel: 0.006 })
  for (const dz of [-0.12, 0.12]) k.rod(0.06, 0.03, -0.7, 0.09, 0.76 + dz, 'tyre', 'z', { seg: 12 })
  k.strut([-0.54, 0.16, 0.76], [-0.4, 0.3, 0.76], 0.012, 'wood')
  fishCrate(k, -0.72, 0.17, 0.76)
  gull(k, 0.9, 1.06, z0 + 0.05)
}

// ---- The Fisherman's Cottage (2×2): a little clapboard house with buoys on the wall.

function fishermansCottage(k: Kit) {
  k.ground(1.92, 1.92, 'lawn', 0.03)
  k.box(0.26, 0.012, 0.72, 0.18, 0.03, 0.6, 'path', { bevel: 0 })
  const x0 = -0.05
  const z0 = -0.2
  const W = 1.2
  const D = 0.95
  const wall: Paint = '#9fb7c9'
  k.box(W + 0.05, 0.06, D + 0.05, x0, 0.03, z0, 'stonedark', { bevel: 0.01 })
  k.box(W, 0.52, D, x0, 0.09, z0, wall, { bevel: 0.018, gradient: true })
  const front = z0 + D / 2
  clapboard(k, '+z', front, x0, W, 0.09, 0.61, 'slate2', 0.075)
  clapboard(k, '+x', x0 + W / 2, z0, D, 0.09, 0.61, 'slate2', 0.075)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.045, 0.52, 0.045, x0 + sx * (W / 2), 0.09, z0 + sz * (D / 2), 'white', { bevel: 0.006 })
  k.gableRoof(W, D, 0.42, x0, 0.61, z0, 'roofred', wall, { overhang: 0.08 })
  // A stone chimney, the red door, windows with navy shutters.
  k.box(0.16, 0.62, 0.16, x0 - 0.38, 0.6, z0 - 0.15, 'stone', { bevel: 0.012 })
  k.box(0.2, 0.04, 0.2, x0 - 0.38, 1.22, z0 - 0.15, 'stonedark', { bevel: 0.006 })
  k.chimney(x0 - 0.38, 1.26, z0 - 0.15, 0.16) // smoke from the stove (chimneys.ts)
  k.door('+z', front, x0 + 0.23, { w: 0.2, h: 0.32, color: 'red', y: 0.09, glass: true })
  k.window('+z', front, x0 - 0.25, 0.25, { w: 0.2, h: 0.2, shutters: 'navy', box: 'wooddark' })
  k.windows('+x', x0 + W / 2, z0 - 0.25, z0 + 0.25, 0.25, 2, { w: 0.16, h: 0.18, shutters: 'navy' })
  // Floats hung under the eaves on the side, an oar, a lifebuoy by the door.
  for (const [dz, c] of [[-0.3, 'orange'], [-0.12, 'white'], [0.06, 'red']] as [number, Paint][]) k.ball(0.04, x0 + W / 2 + 0.045, 0.5, z0 + dz, c, { sy: 1.3 })
  k.strut([x0 + W / 2 + 0.03, 0.1, z0 + 0.3], [x0 + W / 2 + 0.03, 0.6, z0 + 0.38], 0.012, 'lightwood')
  k.box(0.04, 0.12, 0.01, x0 + W / 2 + 0.03, 0.1, z0 + 0.3, 'lightwood', { bevel: 0, ry: Math.PI / 2 })
  lifebuoy(k, x0 + 0.48, 0.3, front + 0.02)
  // Lobster pots by the path, a picket fence with a gate gap, a bench and flowers.
  lobsterPot(k, -0.6, 0.03, 0.55, 0.85)
  lobsterPot(k, -0.6, 0.12, 0.55, 0.75)
  buoy(k, -0.35, 0.03, 0.7, 'orange', 0.035)
  k.fence(-0.93, 0.9, 0.06, 0.9, 'white')
  k.fence(0.3, 0.9, 0.93, 0.9, 'white')
  k.bench(0.62, 0.6, 0, 'lightwood', 0.9)
  k.flowerBed(0.5, 0.14, -0.6, 0.85 - 0.1, ['coral', 'white', 'sunny'])
  k.bush(0.82, -0.78, 0.1, 'hedge', 'white')
  k.bush(-0.85, -0.2, 0.09, 'hedge', 'violet')
}

// ---- The Boatyard (3×2): a boat shed, a hull on its cradle and the slipway into the sea.

function boatyard(k: Kit) {
  k.ground(2.95, 1.95, 'path', 0.03)
  const sx = SLIPWAY.x
  const hw = SLIPWAY.halfWidth
  // The slipway's rails, from the back of the shed down to the water.
  for (const s of [-1, 1]) k.box(0.04, 0.025, 1.78, sx + s * hw, 0.03, 0.08, 'steel', { bevel: 0 })
  for (let i = 0; i < 9; i++) k.box(hw * 2 + 0.12, 0.02, 0.05, sx, 0.03, -0.78 + i * 0.2, 'wooddark', { bevel: 0 })
  // The boat shed: weathered boards, open toward the sea, its gable to the front.
  const z0 = -0.38
  const W = 1.15
  const D = 1.05
  const wallH = 0.66
  for (const s of [-1, 1]) {
    k.box(0.08, wallH, D, sx + s * (W / 2 - 0.04), 0.03, z0, 'wood', { bevel: 0.012, gradient: true })
    clapboard(k, s > 0 ? '+x' : '-x', sx + s * (W / 2), z0, D, 0.03, wallH, 'wooddark', 0.09)
  }
  k.box(W, wallH, 0.08, sx, 0.03, z0 - D / 2 + 0.04, 'wood', { bevel: 0.012 })
  k.gableRoof(W, D, 0.36, sx, 0.03 + wallH, z0, 'roofgray', 'wood', { overhang: 0.08, ridge: 'z' })
  k.box(W + 0.02, 0.07, 0.06, sx, wallH - 0.04, z0 + D / 2 - 0.03, 'wooddark', { bevel: 0.008 })
  k.window('+z', z0 + D / 2, sx, wallH + 0.12, { w: 0.22, h: 0.14, panes: false })
  // The hull on its cradle, half out of the shed: red below, white above, a cabin and a bare mast.
  const hz = 0.32
  for (const dz of [-0.35, 0, 0.35]) {
    k.box(0.36, 0.12, 0.05, sx, 0.05, hz + dz, 'wooddark', { bevel: 0.006 })
    for (const s of [-1, 1]) k.strut([sx + s * 0.16, 0.16, hz + dz], [sx + s * 0.13, 0.27, hz + dz], 0.012, 'wooddark')
  }
  k.ball(0.32, sx, 0.33, hz, 'red', { sx: 0.62, sy: 0.42, sz: 1.55 })
  k.slab([[0, 0.5], [0.12, 0.38], [0.19, 0.05], [0.18, -0.36], [0.12, -0.47], [-0.12, -0.47], [-0.18, -0.36], [-0.19, 0.05], [-0.12, 0.38]].map(([x, z]): [number, number] => [sx + x, hz + z]), 0.33, 0.05, 'white')
  k.box(0.2, 0.14, 0.26, sx, 0.38, hz - 0.08, 'white', { bevel: 0.015 })
  k.box(0.18, 0.05, 0.1, sx, 0.42, hz + 0.06, 'glassdark', { bevel: 0, finish: 'shiny' })
  k.cyl(0.012, 0.62, sx, 0.38, hz + 0.18, 'lightwood', { seg: 6 })
  // Timber stacks, a sawhorse with a plank, paint pots and a hoist on the left.
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) k.rod(0.03, 0.9, -1.05 + c * 0.065 + r * 0.032, 0.06 + r * 0.055, -0.45, 'lightwood', 'z', { seg: 6 })
  for (const z of [-0.85, -0.05]) k.box(0.3, 0.03, 0.05, -0.95, 0.03, z, 'wooddark', { bevel: 0 })
  for (const s of [-1, 1]) {
    k.strut([-0.62 + s * 0.1, 0.03, 0.3], [-0.62, 0.24, 0.3], 0.012, 'wood')
    k.strut([-0.62 + s * 0.1, 0.03, 0.62], [-0.62, 0.24, 0.62], 0.012, 'wood')
  }
  k.box(0.06, 0.04, 0.5, -0.62, 0.24, 0.46, 'wood', { bevel: 0 })
  k.box(0.14, 0.02, 0.62, -0.62, 0.28, 0.46, 'lightwood', { bevel: 0.004 })
  for (const [x, c] of [[-1.15, 'red'], [-1.05, 'white'], [-1.1, 'navy']] as [number, Paint][]) k.cyl(0.035, 0.07, x, 0.03, 0.75 + (x === -1.1 ? 0.07 : 0), c, { seg: 10 })
  // An A-frame hoist with a hook.
  for (const s of [-1, 1]) k.strut([-1.25 + s * 0.12, 0.03, 0.25], [-1.25, 0.72, 0.25], 0.018, 'charcoal')
  k.strut([-1.25, 0.72, 0.25], [-0.98, 0.7, 0.25], 0.014, 'charcoal')
  k.strut([-0.98, 0.7, 0.25], [-0.98, 0.4, 0.25], 0.004, 'charcoal')
  k.ring(0.025, 0.006, -0.98, 0.38, 0.25, 'steel', 'z', { arc: Math.PI * 1.5, seg: 8 })
  k.lamp(1.3, 0.75, 0.48)
  buoy(k, 1.2, 0.03, -0.75, 'orange')
  lobsterPot(k, 1.2, 0.03, -0.3, 0.8)
  // The slipway runs on down into the water, with a catwalk on piles along
  // each side of it to walk a boat in on.
  k.offshore(() => {
    const end = SLIPWAY.end
    for (const s of [-1, 1]) k.strut([sx + s * hw, 0.045, 0.98], [sx + s * hw, -0.06, end], 0.018, 'steel')
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4
      k.box(hw * 2 + 0.12, 0.02, 0.05, sx, 0.025 - t * 0.1, 0.98 + t * (end - 0.98), 'wooddark', { bevel: 0 })
    }
    for (const s of [-1, 1]) {
      deck(k, sx + s * (hw + 0.17), 0.14, 0.98, end)
      bollard(k, sx + s * (hw + 0.17), DECK_Y, end - 0.08)
    }
    gull(k, sx + hw + 0.17, DECK_Y + 0.05, 1.35)
  })
}

// ---- The Ferry Terminal (3×2): a glass-fronted hall with a clock tower, and a covered gangway out to the landing stage.

function ferryTerminal(k: Kit) {
  k.ground(2.95, 1.95, 'concrete', 0.03)
  for (let i = 0; i < 8; i++) k.box(2.9, 0.004, 0.006, 0, 0.032, -0.9 + i * 0.25, 'stonedark', { bevel: 0 })
  // The hall: white, with a wall of glass to the sea and a blue band along the top.
  const x0 = -0.62
  const z0 = -0.42
  const W = 1.55
  const D = 0.85
  const top = k.block(W, 0.56, D, x0, 0.03, z0, { wall: 'snow', top: 'roofblue', roof: 'slate2' })
  const front = z0 + D / 2
  k.onFace('+z', front, x0, 0.1, W - 0.16, 0.38, 0.02, 'glass', { finish: 'shiny', bevel: 0 })
  for (let i = 0; i <= 6; i++) k.onFace('+z', front + 0.012, x0 - (W - 0.16) / 2 + (i * (W - 0.16)) / 6, 0.1, 0.025, 0.38, 0.014, 'snow', { bevel: 0 })
  k.onFace('+z', front + 0.012, x0, 0.3, W - 0.16, 0.02, 0.014, 'snow', { bevel: 0 })
  k.windows('+x', x0 + W / 2, z0 - 0.22, z0 + 0.22, 0.24, 2, { w: 0.16, h: 0.2, frame: 'snow' })
  // A sign: a blue board with a white ferry on it.
  k.onFace('+z', front, x0 + 0.2, top - 0.02, 0.62, 0.16, 0.03, 'roofblue')
  k.onFace('+z', front + 0.02, x0 + 0.2, top + 0.02, 0.32, 0.05, 0.01, 'white', { bevel: 0 })
  k.onFace('+z', front + 0.02, x0 + 0.16, top + 0.07, 0.14, 0.04, 0.01, 'white', { bevel: 0 })
  // A canopy over the doors, on two posts.
  k.box(0.62, 0.035, 0.36, x0 - 0.3, 0.46, front + 0.17, 'roofblue', { bevel: 0.008 })
  for (const dx of [-0.26, 0.26]) k.box(0.03, 0.43, 0.03, x0 - 0.3 + dx, 0.03, front + 0.32, 'snow', { bevel: 0 })
  // The clock tower on the right, with a flag on top.
  const tx = 0.55
  const tz = -0.62
  k.box(0.34, 1.05, 0.34, tx, 0.03, tz, 'snow', { bevel: 0.02, gradient: true })
  k.box(0.38, 0.05, 0.38, tx, 0.62, tz, 'roofblue', { bevel: 0.008 })
  k.box(0.38, 0.05, 0.38, tx, 1.08, tz, 'roofblue', { bevel: 0.008 })
  k.cyl(0.27, 0.14, tx, 1.13, tz, 'roofblue', { seg: 4, rTop: 0.02, ry: Math.PI / 4 })
  for (const [face, at, u] of [['+z', tz + 0.17, tx], ['+x', tx + 0.17, tz]] as ['+z' | '+x', number, number][]) {
    const [cx, cz] = face === '+z' ? [u, at + 0.012] : [at + 0.012, u]
    k.rod(0.1, 0.02, cx, 0.85, cz, 'white', face === '+z' ? 'z' : 'x', { seg: 18 })
    k.ring(0.1, 0.012, cx, 0.85, cz, 'navy', face === '+z' ? 'z' : 'x', { seg: 18 })
    k.box(face === '+z' ? 0.012 : 0.01, 0.07, face === '+z' ? 0.01 : 0.012, cx, 0.85, cz + (face === '+z' ? 0.008 : 0), 'ink', { bevel: 0 })
  }
  k.cyl(0.01, 0.35, tx, 1.27, tz, 'charcoal', { seg: 5 })
  k.box(0.004, 0.1, 0.16, tx, 1.5, tz + 0.08, 'roofblue', { bevel: 0, ry: 0 })
  // Benches, a ticket booth and planters on the plaza.
  k.box(0.26, 0.36, 0.22, 1.15, 0.03, 0.15, 'roofblue', { bevel: 0.02 })
  k.box(0.28, 0.04, 0.24, 1.15, 0.39, 0.15, 'snow', { bevel: 0.008 })
  k.onFace('+z', 0.26, 1.15, 0.18, 0.18, 0.12, 0.012, 'glass', { finish: 'shiny', bevel: 0 })
  k.bench(-0.95, 0.62, 0, 'lightwood', 0.9)
  k.bench(0.7, 0.62, 0, 'lightwood', 0.9)
  for (const x of [-1.3, 1.3]) {
    k.box(0.18, 0.14, 0.18, x, 0.03, 0.82, 'stone', { bevel: 0.01 })
    k.bush(x, 0.82, 0.085, 'hedge', 'coral', 0.16)
  }
  k.lamp(-0.4, 0.86, 0.52)
  k.lamp(0.4, 0.86, 0.52)
  // Out over the water: a covered gangway to the landing stage, where the ferry ties up bow first.
  k.offshore(() => {
    const land = FERRY.landing
    deck(k, 0, 0.3, 1.0, land - 0.32)
    for (const z of [1.08, 1.4, land - 0.4]) for (const s of [-1, 1]) k.box(0.025, 0.3, 0.025, s * 0.14, DECK_Y, z, 'snow', { bevel: 0 })
    k.box(0.36, 0.03, land - 1.25, 0, DECK_Y + 0.3, (1.0 + land - 0.32) / 2, 'roofblue', { bevel: 0.006 })
    for (const s of [-1, 1]) k.box(0.01, 0.015, land - 1.3, s * 0.15, DECK_Y + 0.14, (1.0 + land - 0.32) / 2, 'snow', { bevel: 0 })
    deckAcross(k, -0.48, 0.48, land - 0.16, 0.32)
    for (const x of [-0.4, 0.4]) bollard(k, x, DECK_Y, land - 0.06)
    postLamp(k, -0.44, DECK_Y, land - 0.26)
    postLamp(k, 0.44, DECK_Y, land - 0.26)
    k.box(0.5, 0.015, 0.3, 0, DECK_Y - 0.04, land + 0.13, 'steel', { bevel: 0 })
    gull(k, 0.36, DECK_Y + 0.08, land - 0.06)
  })
}

// ---- The Marina (3×2): a harbor master's office, a kiosk, and pontoons with four slips.

function marina(k: Kit) {
  k.ground(2.95, 1.95, 'path', 0.03)
  k.box(2.92, 0.04, 0.55, 0, 0.03, 0.7, 'lightwood', { bevel: 0.006 })
  for (let i = 1; i < 18; i++) k.box(0.007, 0.004, 0.53, -1.46 + i * 0.162, 0.07, 0.7, 'wood', { bevel: 0 })
  // The harbor master's office: white, blue roof, a flagpole with a pennant.
  const ox = -0.88
  const oz = -0.42
  k.box(0.92, 0.05, 0.75, ox, 0.03, oz, 'stonedark', { bevel: 0.01 })
  k.box(0.86, 0.5, 0.7, ox, 0.08, oz, 'snow', { bevel: 0.018, gradient: true })
  k.hipRoof(0.86, 0.7, 0.26, ox, 0.58, oz, 'roofblue')
  k.door('+z', oz + 0.35, ox + 0.22, { w: 0.18, h: 0.3, color: 'navy', y: 0.08, glass: true })
  k.window('+z', oz + 0.35, ox - 0.18, 0.22, { w: 0.26, h: 0.2, frame: 'white' })
  k.windows('+x', ox + 0.43, oz - 0.15, oz + 0.15, 0.22, 1, { w: 0.2, h: 0.2 })
  lifebuoy(k, ox + 0.02, 0.4, oz + 0.37)
  k.cyl(0.012, 1.0, ox - 0.55, 0.03, 0.25, 'white', { seg: 6 })
  k.ball(0.02, ox - 0.55, 1.04, 0.25, 'gold')
  k.prism([[0, 0], [0.22, -0.04], [0, -0.1]], 0.008, ox - 0.55 + 0.004, 0.98, 0.25, 'red', 'z')
  // A kiosk under a striped awning: ice creams and coffee for the walk.
  const kx = 0.85
  const kz = -0.5
  k.box(0.62, 0.42, 0.5, kx, 0.03, kz, 'sunny', { bevel: 0.02 })
  k.box(0.68, 0.05, 0.56, kx, 0.45, kz, 'white', { bevel: 0.01 })
  k.awning('+z', kz + 0.25, kx, 0.42, 0.6, ['red', 'white'], { depth: 0.22, drop: 0.08 })
  k.onFace('+z', kz + 0.25, kx, 0.18, 0.44, 0.16, 0.02, 'glass', { finish: 'shiny', bevel: 0 })
  k.box(0.5, 0.04, 0.1, kx, 0.18, kz + 0.3, 'white', { bevel: 0.006 })
  for (const [dx, c] of [[-0.12, 'rose'], [0.0, 'butter'], [0.12, 'mint']] as [number, Paint][]) k.ball(0.03, kx + dx, 0.25, kz + 0.3, c)
  // Benches facing the water, lamps, planters.
  k.bench(-0.2, 0.15, 0, 'lightwood', 0.9)
  k.bench(0.35, 0.15, 0, 'lightwood', 0.9)
  k.lamp(-1.35, 0.4, 0.5)
  k.lamp(1.35, 0.4, 0.5)
  for (const x of [-0.45, 0.6]) {
    k.box(0.14, 0.12, 0.14, x, 0.03, -0.1, 'terracotta', { bevel: 0.01 })
    k.bush(x, -0.1, 0.075, 'hedge', 'sunny', 0.14)
  }
  // Out over the water: the pontoon, its finger piers and the slips between them.
  k.offshore(() => {
    const { halfWidth, end } = MARINA.pontoon
    deck(k, 0, halfWidth * 2, 1.0, end, { piles: false })
    for (const z of MARINA.fingers) {
      k.box(1.9, 0.045, 0.1, 0, DECK_Y - 0.045, z, 'lightwood', { bevel: 0.006 })
      // Floats under the deck, and a tall guide pile at each end.
      k.box(1.86, 0.05, 0.08, 0, DECK_Y - 0.1, z, 'stonedark', { bevel: 0 })
      for (const s of [-1, 1]) {
        pile(k, s * 0.96, z, DECK_Y + 0.2, 0.025)
        k.cyl(0.03, 0.02, s * 0.96, DECK_Y + 0.2, z, 'white', { seg: 8 })
      }
      for (const s of [-1, 1]) bollard(k, s * 0.5, DECK_Y, z)
    }
    for (const z of [1.2, 2.2]) for (const s of [-1, 1]) pile(k, s * (halfWidth + 0.02), z, DECK_Y + 0.08, 0.022)
    postLamp(k, 0.09, DECK_Y, end - 0.05, 0.38)
    k.box(0.08, 0.16, 0.06, -0.08, DECK_Y, end - 0.08, 'navy', { bevel: 0.006 })
    k.box(0.06, 0.03, 0.064, -0.08, DECK_Y + 0.12, end - 0.08, 'gold', { bevel: 0 })
    gull(k, 0.96, DECK_Y + 0.21, MARINA.fingers[2])
  })
}

// ---- The Beach House (2×2): up on stilts, its veranda facing the waves.

function beachHouse(k: Kit) {
  k.ground(1.95, 1.95, 'sand', 0.03)
  // Dunes and beach grass at the back.
  for (const [x, z, r] of [[-0.75, -0.8, 0.22], [0.55, -0.85, 0.2]]) {
    k.ball(r, x, 0.0, z, 'sand', { sy: 0.35, lumpy: true })
    for (let i = 0; i < 3; i++) k.cyl(0.006, 0.15, x + (i - 1) * 0.05, r * 0.25, z, 'olive', { seg: 3, rTop: 0 })
  }
  const floor = 0.3
  const z0 = -0.2
  const W = 1.3
  const D = 0.85
  const wall: Paint = '#8fd6d0'
  // Stilts under the house and the veranda.
  for (const x of [-0.6, 0, 0.6]) for (const z of [z0 - 0.38, z0 + 0.38, 0.78]) k.box(0.05, floor, 0.05, x, 0.0, z, 'white', { bevel: 0.006 })
  k.box(W + 0.1, 0.05, 1.5, 0, floor - 0.05, 0.08, 'white', { bevel: 0.01 })
  // The house: aqua walls, white corners, big windows to the sea.
  k.box(W, 0.48, D, 0, floor, z0, wall, { bevel: 0.018, gradient: true })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.045, 0.48, 0.045, sx * (W / 2), floor, z0 + sz * (D / 2), 'white', { bevel: 0.006 })
  const front = z0 + D / 2
  k.door('+z', front, 0.32, { w: 0.2, h: 0.34, color: 'white', y: floor, glass: true, step: false })
  k.onFace('+z', front, -0.2, floor + 0.08, 0.6, 0.32, 0.03, 'white')
  k.onFace('+z', front + 0.015, -0.2, floor + 0.1, 0.55, 0.28, 0.02, 'glass', { finish: 'shiny', bevel: 0 })
  k.onFace('+z', front + 0.03, -0.2, floor + 0.1, 0.015, 0.28, 0.012, 'white', { bevel: 0 })
  k.windows('+x', W / 2, z0 - 0.2, z0 + 0.2, floor + 0.15, 2, { w: 0.18, h: 0.22 })
  k.hipRoof(W, D, 0.3, 0, floor + 0.48, z0, 'coral', 0.12)
  // The veranda: deck boards, a white rail, steps down to the sand, two deckchairs.
  for (let i = 1; i < 9; i++) k.box(W + 0.08, 0.004, 0.008, 0, floor, front + i * 0.07, 'lightwood', { bevel: 0 })
  const rail = (x0: number, z0r: number, x1: number, z1r: number) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1r - z0r) / 0.16))
    for (let i = 0; i <= n; i++) k.box(0.02, 0.18, 0.02, x0 + ((x1 - x0) * i) / n, floor, z0r + ((z1r - z0r) * i) / n, 'white', { bevel: 0 })
    const len = Math.hypot(x1 - x0, z1r - z0r)
    k.box(len, 0.025, 0.03, (x0 + x1) / 2, floor + 0.18, (z0r + z1r) / 2, 'white', { bevel: 0, ry: Math.atan2(-(z1r - z0r), x1 - x0) })
  }
  rail(-0.68, front + 0.02, -0.68, 0.82)
  rail(-0.68, 0.82, 0.18, 0.82)
  rail(0.68, front + 0.02, 0.68, 0.82)
  for (let i = 0; i < 4; i++) k.box(0.36, 0.05, 0.075, 0.43, floor - 0.05 - i * 0.075, 0.86 + i * 0.07, 'white', { bevel: 0.004 })
  // Two deckchairs facing the sea: a back leaning up behind, a seat in front.
  for (const x of [-0.45, -0.15]) {
    k.slope([-0.1, 0.17], [0.0, 0.03], 0.14, x, floor, 0.5, 'sunny', 'x', { thick: 0.015 })
    k.slope([0.0, 0.03], [0.17, 0.06], 0.14, x, floor, 0.5, 'sunny', 'x', { thick: 0.015 })
  }
  // A surfboard against the stilts, a beach umbrella and towel on the sand.
  k.box(0.09, 0.44, 0.025, 0.8, 0.03, 0.3, 'coral', { bevel: 0.012, ry: 0.2 })
  k.box(0.02, 0.44, 0.03, 0.8, 0.03, 0.3, 'white', { bevel: 0, ry: 0.2 })
  k.cyl(0.01, 0.45, 0.82, 0.03, -0.5, 'white', { seg: 6 })
  for (let i = 0; i < 8; i++) k.cyl(0.26, 0.1, 0.82, 0.42, -0.5, i % 2 ? 'aqua' : 'white', { rTop: 0, seg: 2, start: (i / 8) * Math.PI * 2, arc: Math.PI / 4 })
  k.box(0.18, 0.008, 0.32, -0.75, 0.03, 0.55, 'sunny', { bevel: 0 })
}

// ---- The Seafood Restaurant (3×2): a clapboard dining room, a terrace and a lobster on the roof.

function seafoodRestaurant(k: Kit) {
  k.ground(2.95, 1.95, 'path', 0.03)
  const x0 = -0.3
  const z0 = -0.42
  const W = 2.0
  const D = 0.95
  const front = z0 + D / 2
  k.box(W + 0.05, 0.06, D + 0.05, x0, 0.03, z0, 'stonedark', { bevel: 0.01 })
  k.box(W, 0.6, D, x0, 0.09, z0, 'snow', { bevel: 0.02, gradient: true })
  clapboard(k, '+z', front, x0, W, 0.09, 0.69, 'pipe', 0.085)
  clapboard(k, '+x', x0 + W / 2, z0, D, 0.09, 0.69, 'pipe', 0.085)
  k.trim(W, D, 0.62, 'navy', { h: 0.06, x: x0, z: z0 })
  k.gableRoof(W, D, 0.42, x0, 0.69, z0, 'navy', 'snow', { overhang: 0.1 })
  // Dormers in the roof, big windows and the door.
  for (const dx of [-0.55, 0.15]) {
    k.box(0.26, 0.2, 0.2, x0 + dx, 0.82, z0 + 0.22, 'snow', { bevel: 0.01 })
    k.gableRoof(0.26, 0.2, 0.1, x0 + dx, 1.02, z0 + 0.22, 'navy', 'snow', { overhang: 0.04, ridge: 'z' })
    k.window('+z', z0 + 0.32, x0 + dx, 0.86, { w: 0.14, h: 0.12, sill: false })
  }
  k.windows('+z', front, x0 - 0.95, x0 + 0.35, 0.22, 3, { w: 0.3, h: 0.3, frame: 'navy' })
  k.door('+z', front, x0 + 0.68, { w: 0.24, h: 0.38, color: 'navy', y: 0.09, glass: true })
  k.windows('+x', x0 + W / 2, z0 - 0.25, z0 + 0.25, 0.25, 2, { w: 0.18, h: 0.26, frame: 'navy' })
  lifebuoy(k, x0 + 0.42, 0.42, front + 0.02)
  // The big red lobster on the ridge.
  const lx = x0 + 0.55
  const ly = 1.16
  k.ball(0.08, lx, ly, z0, 'red', { sx: 1.8, sy: 0.8, sz: 0.8 })
  k.ball(0.05, lx - 0.15, ly - 0.005, z0, 'red', { sx: 1.3, sy: 0.7 })
  for (const s of [-1, 1]) {
    k.strut([lx + 0.1, ly, z0 + s * 0.04], [lx + 0.2, ly + 0.04, z0 + s * 0.12], 0.014, 'red')
    k.ball(0.04, lx + 0.24, ly + 0.05, z0 + s * 0.14, 'red', { sx: 1.4, sy: 0.7 })
    k.strut([lx + 0.12, ly + 0.03, z0 + s * 0.02], [lx + 0.3, ly + 0.12, z0 + s * 0.05], 0.004, 'red')
    for (const dx of [-0.05, 0.0, 0.05]) k.strut([lx + dx, ly - 0.02, z0 + s * 0.04], [lx + dx - 0.02, ly - 0.08, z0 + s * 0.09], 0.007, 'red')
  }
  k.ball(0.012, lx + 0.12, ly + 0.05, z0 + 0.04, 'ink')
  k.ball(0.012, lx + 0.12, ly + 0.05, z0 - 0.04, 'ink')
  // The terrace: decking, tables under umbrellas, string lights on posts.
  k.box(2.9, 0.05, 0.82, 0, 0.03, 0.5, 'lightwood', { bevel: 0.008 })
  for (let i = 1; i < 18; i++) k.box(0.007, 0.004, 0.8, -1.45 + i * 0.161, 0.08, 0.5, 'wood', { bevel: 0 })
  for (const [i, x] of [-1.05, -0.3, 0.45, 1.15].entries()) {
    const z = 0.52
    k.cyl(0.13, 0.015, x, 0.25, z, 'white', { seg: 14 })
    k.cyl(0.015, 0.17, x, 0.08, z, 'charcoal', { seg: 6 })
    for (const s of [-1, 1]) k.box(0.08, 0.12, 0.08, x + s * 0.19, 0.08, z, 'navy', { bevel: 0.01 })
    k.cyl(0.008, 0.48, x, 0.26, z, 'white', { seg: 5 })
    const c: Paint = i % 2 ? 'navy' : 'red'
    for (let j = 0; j < 8; j++) k.cyl(0.25, 0.1, x, 0.64, z, j % 2 ? c : 'white', { rTop: 0, seg: 2, start: (j / 8) * Math.PI * 2, arc: Math.PI / 4 })
  }
  for (const x of [-1.42, 1.42]) k.box(0.035, 0.6, 0.035, x, 0.08, 0.88, 'wooddark', { bevel: 0 })
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    k.ball(0.016, -1.42 + t * 2.84, 0.66 - Math.sin(t * Math.PI) * 0.1, 0.88, i % 3 ? 'light' : 'sunny', { finish: 'glow' })
  }
  k.box(0.2, 0.24, 0.04, 1.3, 0.08, 0.15, 'charcoal', { bevel: 0.01, ry: -0.3 })
  k.box(0.16, 0.16, 0.01, 1.31, 0.12, 0.17, 'ink', { bevel: 0, ry: -0.3 })
  k.cyl(0.08, 0.18, 1.3, 0.03, -0.55, 'wood', { seg: 12 })
  fishCrate(k, 1.28, 0.21, -0.55)
}

// ---- Harbor decorations

function anchorDecor(k: Kit) {
  k.cyl(0.3, 0.07, 0, 0, 0, 'stone', { seg: 8 })
  k.cyl(0.25, 0.03, 0, 0.07, 0, 'stonedark', { seg: 8 })
  const y = 0.1
  // The shank, the ring at its head and a wooden stock across it.
  k.box(0.05, 0.6, 0.05, 0, y + 0.08, 0, 'charcoal', { bevel: 0.01 })
  k.ring(0.055, 0.014, 0, y + 0.74, 0, 'charcoal', 'z', { seg: 14 })
  k.rod(0.022, 0.42, 0, y + 0.6, 0, 'wood', 'x', { seg: 8 })
  for (const s of [-1, 1]) k.ball(0.026, s * 0.21, y + 0.6, 0, 'wood')
  // The arms: a curve along the bottom, a fluke at each tip.
  const R = 0.22
  const cy = y + 0.3
  let last: [number, number, number] = [R, cy, 0]
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI
    const p: [number, number, number] = [Math.cos(a) * R, cy - Math.sin(a) * R, 0]
    k.strut(last, p, 0.024, 'charcoal')
    last = p
  }
  for (const s of [-1, 1]) k.cyl(0.055, 0.12, s * R, cy - 0.03, 0, 'charcoal', { seg: 4, rTop: 0, ry: Math.PI / 4 })
  // Chain links draped over the plinth.
  for (let i = 0; i < 9; i++) {
    const a = 0.3 + i * 0.32
    k.ring(0.024, 0.007, Math.cos(a) * 0.2, y + 0.015, Math.sin(a) * 0.17 + 0.04, 'charcoal', i % 2 ? 'x' : 'z', { seg: 8 })
  }
}

function rowboat(k: Kit) {
  k.disc(0.45, 0.025, 0, 0, 0, 'sand', { sx: 1, sz: 2 })
  // The hull: a pointed oval of planks, blue outside, a white rim, a wooden floor.
  const half = 0.62
  const beam = 0.24
  const outline: [number, number][] = []
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    const z = half - t * 2 * half
    outline.push([beam * Math.pow(Math.max(0, 1 - (z / half) ** 2), 0.6), z])
  }
  const side = [...outline, ...outline.slice(1, -1).reverse().map(([x, z]): [number, number] => [-x, z])]
  k.slab(side.map(([x, z]): [number, number] => [x * 0.86, z * 0.94]), 0.025, 0.04, 'wood')
  for (let i = 0; i < side.length; i++) {
    const [ax, az] = side[i]
    const [bx, bz] = side[(i + 1) % side.length]
    const len = Math.hypot(bx - ax, bz - az)
    const ry = Math.atan2(-(bz - az), bx - ax)
    k.box(len + 0.012, 0.15, 0.025, (ax + bx) / 2, 0.025, (az + bz) / 2, 'blue', { bevel: 0, ry })
    k.box(len + 0.012, 0.022, 0.035, (ax + bx) / 2, 0.175, (az + bz) / 2, 'white', { bevel: 0, ry })
  }
  // Seats across it, and the oars laid inside.
  for (const z of [-0.25, 0.1, 0.38]) k.box(beam * 1.7, 0.025, 0.07, 0, 0.12, z, 'lightwood', { bevel: 0 })
  for (const s of [-1, 1]) {
    k.strut([s * 0.06, 0.15, -0.5], [s * 0.1, 0.16, 0.48], 0.012, 'lightwood')
    k.box(0.05, 0.012, 0.16, s * 0.1, 0.155, 0.45, 'lightwood', { bevel: 0 })
  }
  // A mooring post with its rope.
  k.cyl(0.03, 0.3, 0.33, 0, -0.78, 'wooddark', { seg: 8 })
  k.strut([0.33, 0.22, -0.78], [0, 0.17, -0.62], 0.007, 'khaki')
  ropeCoil(k, 0.3, 0.0, -0.55)
}

function lobsterPotsDecor(k: Kit) {
  k.box(0.78, 0.03, 0.7, 0, 0, 0, 'lightwood', { bevel: 0.006 })
  for (const x of [-0.25, 0, 0.25]) k.box(0.05, 0.035, 0.68, x, 0, 0, 'wood', { bevel: 0 })
  lobsterPot(k, -0.16, 0.035, -0.12)
  lobsterPot(k, 0.16, 0.035, -0.12)
  lobsterPot(k, 0, 0.15, -0.12, 0.95)
  buoy(k, -0.22, 0.035, 0.2, 'orange')
  buoy(k, -0.1, 0.035, 0.25, 'white', 0.035)
  buoy(k, 0.05, 0.035, 0.22, 'red', 0.037)
  ropeCoil(k, 0.22, 0.035, 0.2)
}

function netRack(k: Kit) {
  k.box(0.5, 0.02, 1.8, 0, 0, 0, 'sand', { bevel: 0.006 })
  // Three posts with a rail along the top, a net hung over it to dry.
  for (const z of [-0.75, 0, 0.75]) k.box(0.05, 0.62, 0.05, 0, 0.02, z, 'wood', { bevel: 0.006 })
  k.box(0.04, 0.04, 1.62, 0, 0.6, 0, 'wooddark', { bevel: 0.004 })
  k.box(0.018, 0.42, 1.5, 0.03, 0.18, 0, 'teal', { bevel: 0 })
  for (let i = 1; i < 6; i++) k.box(0.02, 0.006, 1.5, 0.032, 0.18 + i * 0.07, 0, 'leaf', { bevel: 0 })
  for (let i = 1; i < 12; i++) k.box(0.02, 0.42, 0.006, 0.032, 0.18, -0.75 + i * 0.125, 'leaf', { bevel: 0 })
  // Cork floats along the top, a basket and a crate of fish at the foot.
  for (let i = 0; i < 9; i++) k.ball(0.022, 0.035, 0.6, -0.7 + i * 0.175, 'peach')
  k.cyl(0.08, 0.12, -0.1, 0.02, 0.45, 'khaki', { seg: 10, rTop: 0.095 })
  fishCrate(k, 0.08, 0.02, -0.45)
}

// ---- The ferry: not a building, but HarborView's boat (modelCopy of kitModel('ferry')).
// Bow toward +z, its keel at y = 0, FERRY.length long.

function ferry(k: Kit) {
  const L = FERRY.length
  const hull: [number, number][] = [[-0.24, -L / 2], [0.24, -L / 2], [0.25, L * 0.22], [0.16, L * 0.4], [0, L / 2], [-0.16, L * 0.4], [-0.25, L * 0.22]]
  k.slab(hull, 0, 0.1, 'navy')
  k.slab(hull.map(([x, z]): [number, number] => [x * 1.02, z * 1.01]), 0.1, 0.12, 'white')
  k.slab(hull.map(([x, z]): [number, number] => [x * 1.03, z * 1.015]), 0.22, 0.025, 'red')
  // Two decks of cabins with rows of windows, the bridge in front.
  k.box(0.4, 0.16, 0.86, 0, 0.245, -0.1, 'white', { bevel: 0.02 })
  for (const s of [-1, 1]) k.box(0.01, 0.06, 0.78, s * 0.2, 0.3, -0.1, 'glassdark', { bevel: 0, finish: 'shiny' })
  k.box(0.32, 0.13, 0.52, 0, 0.405, -0.16, 'white', { bevel: 0.02 })
  for (const s of [-1, 1]) k.box(0.01, 0.05, 0.44, s * 0.16, 0.44, -0.16, 'glassdark', { bevel: 0, finish: 'shiny' })
  k.box(0.3, 0.06, 0.012, 0, 0.44, 0.1, 'glassdark', { bevel: 0, finish: 'shiny' })
  k.box(0.36, 0.02, 0.6, 0, 0.535, -0.16, 'roofblue', { bevel: 0.006 })
  // The funnel, red with a black top, and a mast with a flag.
  k.cyl(0.065, 0.16, 0, 0.55, -0.32, 'red', { seg: 12, sz: 1.3 })
  k.cyl(0.067, 0.035, 0, 0.71, -0.32, 'ink', { seg: 12, sz: 1.3 })
  k.cyl(0.008, 0.22, 0, 0.55, 0.0, 'white', { seg: 5 })
  k.box(0.004, 0.05, 0.08, 0, 0.72, -0.04, 'sunny', { bevel: 0 })
  // Orange lifeboats on each side, rails round the open deck at the stern.
  for (const s of [-1, 1]) k.ball(0.05, s * 0.21, 0.44, -0.42, 'orange', { sx: 0.8, sy: 0.6, sz: 2.2 })
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(0.01, 0.07, 0.01, s * 0.23, 0.245, -0.66 + i * 0.05, 'white', { bevel: 0 })
  k.box(0.46, 0.012, 0.012, 0, 0.31, -L / 2 + 0.02, 'white', { bevel: 0 })
  // The bow door, where cars and passengers come off.
  k.box(0.22, 0.12, 0.02, 0, 0.1, L / 2 - 0.08, 'roofblue', { bevel: 0.004 })
  lifebuoy(k, 0.0, 0.34, 0.33, 'z')
}

export const HARBOR_MODELS: Record<string, Builder> = {
  'fishing-pier': fishingPier,
  'fish-market': fishMarket,
  'fishermans-cottage': fishermansCottage,
  boatyard,
  'ferry-terminal': ferryTerminal,
  marina,
  'beach-house': beachHouse,
  'seafood-restaurant': seafoodRestaurant,
  anchor: anchorDecor,
  rowboat,
  'lobster-pots': lobsterPotsDecor,
  'net-rack': netRack,
  ferry,
}
