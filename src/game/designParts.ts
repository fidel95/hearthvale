import { PALETTE, type Kit, type Paint, type PartOptions } from './kit'
import { KIT_MODELS } from './kitModels'
import { DESIGNS, type Design, type Part, type Repeat, type Values } from './designs'

// The parts the Design Studio builds with, and how each one is made with the
// modelling kit (kit.ts). Every part is built the same way:
//
// - at the origin, standing on the ground (y = 0), its front toward +z;
// - a part that goes on a wall (a window, a door, a sign) is built against a
//   wall at z = 0 that faces +z, sticking out toward +z;
// - sizes are in tiles (1 = one tile; a person is 0.24 tall).
//
// The Studio (and the game, when it draws a design) then moves and turns each
// part to where it was placed (Kit.within).
//
// To add a kind of part: add an entry to KINDS below with its settings
// (fields), their starting values (defaults) and a build function, then add it
// to the LIBRARY so it shows in the Studio. The tests build every one.

// ---- What a setting looks like in the Studio's panel

export type Field =
  // A length in tiles, shown as a slider.
  | { key: string; label: string; type: 'length'; min: number; max: number; step?: number }
  // A plain number (a count, an angle in degrees, a size factor).
  | { key: string; label: string; type: 'number'; min: number; max: number; step: number; unit?: string }
  // A color from the palette. With `none`, it can also be left empty (no shutters...).
  | { key: string; label: string; type: 'paint'; none?: string }
  | { key: string; label: string; type: 'toggle' }
  | { key: string; label: string; type: 'choice'; options: [value: string, label: string][] }

// Parts that stand on something (the ground, a roof) or hang on a wall.
export type Mount = 'ground' | 'wall'

export interface PartKind {
  kind: string
  name: string
  mount: Mount
  fields: Field[]
  defaults: Values
  build: (k: Kit, v: Values) => void
}

// Typed values inside each build function: `v.w` is a number when the
// default is one. (The `as` just tells TypeScript the shapes line up.)
function define<V extends Values>(def: { kind: string; name: string; mount: Mount; fields: Field[]; defaults: V; build: (k: Kit, v: V) => void }): PartKind {
  return def as unknown as PartKind
}

// A color setting's value is a palette name ('brick') or '#rrggbb'.
const P = (c: string) => c as Paint
// An optional color: '' means none.
const opt = (c: string) => (c ? (c as Paint) : undefined)
const rad = (degrees: number) => (degrees * Math.PI) / 180

// Settings many parts share.
const len = (key: string, label: string, min: number, max: number): Field => ({ key, label, type: 'length', min, max })
const paint = (key: string, label: string, none?: string): Field => ({ key, label, type: 'paint', none })
const toggle = (key: string, label: string): Field => ({ key, label, type: 'toggle' })
const count = (key: string, label: string, min: number, max: number): Field => ({ key, label, type: 'number', min, max, step: 1 })

// Pretend lettering on signs: blocks in "words", too small to read from up
// here, which is how a sign looks from a town builder's camera anyway.
const LETTERS = [1, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1]

// Flower colors for flower beds.
const MIXES: Record<string, Paint[]> = {
  mixed: ['rose', 'sunny', 'white', 'violet', 'coral'],
  warm: ['coral', 'sunny', 'rose', 'orange'],
  cool: ['violet', 'lilac', 'white', 'paleblue'],
  white: ['white', 'butter', 'white'],
}

// The game's own models that can go into a design, whole (kitModels.ts).
// Each one comes with the patch of ground it was made on.
export const READY_MADE: [id: string, label: string][] = [
  ['fountain', 'Fountain'],
  ['statue', 'Statue'],
  ['gazebo', 'Gazebo'],
  ['pond', 'Pond with ducks'],
  ['bus-stop', 'Bus stop'],
  ['blossom-arch', 'Blossom arch'],
  ['ice-cream-cart', 'Ice cream cart'],
  ['pumpkin-patch', 'Pumpkin patch'],
  ['festive-fir', 'Festive fir'],
  ['snowman', 'Snowman'],
  ['gift-pile', 'Pile of presents'],
  ['light-arch', 'Arch of lights'],
  ['skating-rink', 'Skating rink'],
]

// A sign board facing +z: a frame, a board, and pretend lettering.
function signBoard(k: Kit, w: number, h: number, board: string, frame: string, letters: string) {
  k.onFace('+z', 0, 0, 0, w, h, 0.03, P(frame))
  k.onFace('+z', 0.015, 0, 0.015, w - 0.03, h - 0.03, 0.03, P(board), { bevel: 0.004 })
  if (!letters) return
  const n = Math.max(3, Math.floor((w - 0.08) / 0.035))
  const lh = Math.min(0.07, (h - 0.05) * 0.8)
  for (let i = 0; i < n; i++) {
    if (!LETTERS[i % LETTERS.length]) continue
    k.onFace('+z', 0.03, -((n - 1) * 0.035) / 2 + i * 0.035, (h - lh) / 2, 0.022, lh, 0.02, P(letters), { bevel: 0 })
  }
}

// ---- The kinds of part

const KIND_LIST: PartKind[] = [
  // ---- Walls & floors
  define({
    kind: 'block',
    name: 'Building block',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 6), len('h', 'Height', 0.05, 4), len('d', 'Depth', 0.1, 6), paint('wall', 'Walls'), paint('base', 'Plinth'), toggle('rimOn', 'Flat roof with a rim'), paint('rim', 'Rim'), paint('roof', 'Roof')],
    defaults: { w: 0.8, h: 0.5, d: 0.7, wall: 'cream', base: 'charcoal', rimOn: true, rim: 'charcoal', roof: 'slate2' },
    build: (k, v) => k.block(v.w, v.h, v.d, 0, 0, 0, { wall: P(v.wall), base: P(v.base), top: P(v.rim), roof: P(v.roof), parapet: v.rimOn }),
  }),
  define({
    kind: 'box',
    name: 'Box',
    mount: 'ground',
    fields: [len('w', 'Width', 0.01, 6), len('h', 'Height', 0.01, 4), len('d', 'Depth', 0.01, 6), paint('color', 'Color'), toggle('soft', 'Soft edges'), toggle('shade', 'Lighter at the top'), { key: 'finish', label: 'Finish', type: 'choice', options: [['matte', 'Matte'], ['shiny', 'Shiny'], ['glow', 'Glowing']] }],
    defaults: { w: 0.3, h: 0.3, d: 0.3, color: 'stone', soft: true, shade: false, finish: 'matte' },
    build: (k, v) => k.box(v.w, v.h, v.d, 0, 0, 0, P(v.color), { bevel: v.soft ? 0.015 : 0, gradient: v.shade, finish: v.finish as PartOptions['finish'] }),
  }),
  define({
    kind: 'trim',
    name: 'Trim band',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 6), len('d', 'Depth', 0.1, 6), len('h', 'Thickness', 0.01, 0.3), len('out', 'Sticks out', 0, 0.15), paint('color', 'Color')],
    defaults: { w: 0.8, d: 0.7, h: 0.05, out: 0.025, color: 'white' },
    build: (k, v) => k.trim(v.w, v.d, 0, P(v.color), { h: v.h, out: v.out }),
  }),
  define({
    kind: 'column',
    name: 'Column',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.01, 0.4), len('h', 'Height', 0.05, 3), paint('color', 'Color'), toggle('caps', 'Base and top')],
    defaults: { r: 0.035, h: 0.45, color: 'white', caps: true },
    build: (k, v) => {
      k.cyl(v.r, v.h, 0, 0, 0, P(v.color), { seg: 12 })
      if (!v.caps) return
      const c = v.r * 2.6
      k.box(c, 0.035, c, 0, 0, 0, P(v.color), { bevel: 0.006 })
      k.box(c, 0.035, c, 0, Math.max(0, v.h - 0.035), 0, P(v.color), { bevel: 0.006 })
    },
  }),
  define({
    kind: 'steps',
    name: 'Steps',
    mount: 'ground',
    fields: [len('w', 'Width', 0.05, 3), count('count', 'Steps', 1, 12), len('rise', 'Step height', 0.01, 0.2), len('run', 'Step depth', 0.02, 0.3), paint('color', 'Color')],
    defaults: { w: 0.3, count: 3, rise: 0.03, run: 0.06, color: 'stonedark' },
    build: (k, v) => {
      // The lowest step at the front, each one higher going back.
      const depth = v.count * v.run
      for (let i = 0; i < v.count; i++) k.box(v.w, v.rise * (i + 1), v.run, 0, 0, depth / 2 - v.run / 2 - i * v.run, P(v.color), { bevel: 0.006 })
    },
  }),
  define({
    kind: 'gardenWall',
    name: 'Garden wall',
    mount: 'ground',
    fields: [len('length', 'Length', 0.05, 6), len('h', 'Height', 0.03, 1), len('thick', 'Thickness', 0.02, 0.3), paint('color', 'Wall'), paint('cap', 'Top')],
    defaults: { length: 0.8, h: 0.14, thick: 0.06, color: 'brick', cap: 'stone' },
    build: (k, v) => {
      k.box(v.length, v.h, v.thick, 0, 0, 0, P(v.color), { bevel: 0.008, gradient: true })
      k.box(v.length + 0.02, 0.025, v.thick + 0.025, 0, v.h, 0, P(v.cap), { bevel: 0.006 })
    },
  }),
  define({
    kind: 'fence',
    name: 'Fence',
    mount: 'ground',
    fields: [len('length', 'Length', 0.1, 6), len('h', 'Height', 0.05, 0.5), paint('color', 'Color'), { key: 'style', label: 'Style', type: 'choice', options: [['picket', 'Picket'], ['rails', 'Post and rail']] }],
    defaults: { length: 0.8, h: 0.15, color: 'white', style: 'picket' },
    build: (k, v) => {
      if (v.style === 'rails') k.rails(-v.length / 2, 0, v.length / 2, 0, P(v.color), { h: v.h })
      else k.fence(-v.length / 2, 0, v.length / 2, 0, P(v.color), { h: v.h })
    },
  }),
  define({
    kind: 'chimney',
    name: 'Chimney',
    mount: 'ground',
    fields: [len('w', 'Width', 0.04, 0.6), len('h', 'Height', 0.05, 1.5), len('d', 'Depth', 0.04, 0.6), paint('color', 'Bricks'), paint('cap', 'Top')],
    defaults: { w: 0.12, h: 0.3, d: 0.12, color: 'brick', cap: 'charcoal' },
    build: (k, v) => {
      k.box(v.w, v.h, v.d, 0, 0, 0, P(v.color), { bevel: 0.01, gradient: true })
      k.box(v.w + 0.03, 0.035, v.d + 0.03, 0, v.h, 0, P(v.cap), { bevel: 0.008 })
    },
  }),
  define({
    kind: 'tower',
    name: 'Round tower',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.05, 1.5), len('h', 'Height', 0.1, 4), paint('color', 'Walls'), len('roofH', 'Roof height', 0, 2), paint('roof', 'Roof'), count('sides', 'Sides', 5, 32)],
    defaults: { r: 0.2, h: 0.7, color: 'stone', roofH: 0.35, roof: 'roofblue', sides: 16 },
    build: (k, v) => {
      k.cyl(v.r + 0.02, 0.06, 0, 0, 0, 'stonedark', { seg: v.sides })
      k.cyl(v.r, v.h, 0, 0, 0, P(v.color), { seg: v.sides, gradient: true })
      if (v.roofH > 0) k.cyl(v.r + 0.05, v.roofH, 0, v.h, 0, P(v.roof), { seg: v.sides, rTop: 0, gradient: true })
    },
  }),
  define({
    kind: 'dome',
    name: 'Dome',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.05, 2), { key: 'squash', label: 'Height', type: 'number', min: 0.3, max: 2, step: 0.05, unit: '×' }, paint('color', 'Color')],
    defaults: { r: 0.25, squash: 1, color: 'roofblue' },
    // A whole ball centered on its base: the lower half hides inside whatever it sits on.
    build: (k, v) => k.ball(v.r, 0, 0, 0, P(v.color), { sy: v.squash, seg: 24 }),
  }),

  // ---- Roofs
  define({
    kind: 'gable',
    name: 'Pitched roof',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 6), len('d', 'Depth', 0.1, 6), len('h', 'Height', 0.03, 3), paint('color', 'Roof'), paint('gable', 'Gable ends'), len('overhang', 'Overhang', 0, 0.3), { key: 'ridge', label: 'Ridge runs', type: 'choice', options: [['x', 'Side to side'], ['z', 'Front to back']] }],
    defaults: { w: 0.8, d: 0.7, h: 0.3, color: 'roofred', gable: 'cream', overhang: 0.08, ridge: 'x' },
    build: (k, v) => k.gableRoof(v.w, v.d, v.h, 0, 0, 0, P(v.color), P(v.gable), { overhang: v.overhang, ridge: v.ridge as 'x' | 'z' }),
  }),
  define({
    kind: 'hip',
    name: 'Hip roof',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 6), len('d', 'Depth', 0.1, 6), len('h', 'Height', 0.03, 3), paint('color', 'Roof'), len('overhang', 'Overhang', 0, 0.3)],
    defaults: { w: 0.8, d: 0.7, h: 0.28, color: 'roofblue', overhang: 0.08 },
    build: (k, v) => k.hipRoof(v.w, v.d, v.h, 0, 0, 0, P(v.color), v.overhang),
  }),
  define({
    kind: 'flatRoof',
    name: 'Flat roof',
    mount: 'ground',
    fields: [len('w', 'Width', 0.2, 6), len('d', 'Depth', 0.2, 6), len('rimH', 'Rim height', 0.02, 0.4), paint('rim', 'Rim'), paint('color', 'Roof')],
    defaults: { w: 0.86, d: 0.76, rimH: 0.08, rim: 'charcoal', color: 'slate2' },
    build: (k, v) => {
      const t = 0.07
      for (const side of [-1, 1]) {
        k.box(v.w, v.rimH, t, 0, 0, (side * (v.d - t)) / 2, P(v.rim), { bevel: 0.012 })
        k.box(t, v.rimH, v.d - 2 * t, (side * (v.w - t)) / 2, 0, 0, P(v.rim), { bevel: 0.012 })
      }
      k.box(v.w - 2 * t + 0.01, 0.04, v.d - 2 * t + 0.01, 0, 0, 0, P(v.color), { bevel: 0 })
    },
  }),
  define({
    kind: 'cone',
    name: 'Cone roof',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.05, 3), len('h', 'Height', 0.03, 3), paint('color', 'Roof'), count('sides', 'Sides', 3, 32)],
    defaults: { r: 0.25, h: 0.35, color: 'roofred', sides: 12 },
    // With 4 sides it's a pyramid, turned so its edges line up with the walls.
    build: (k, v) => k.cyl(v.r, v.h, 0, 0, 0, P(v.color), { rTop: 0, seg: v.sides, gradient: true, ry: v.sides === 4 ? Math.PI / 4 : 0 }),
  }),
  define({
    kind: 'shed',
    name: 'Lean-to roof',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 6), len('d', 'Depth', 0.1, 6), len('rise', 'Rise', 0.01, 2), len('overhang', 'Overhang', 0, 0.3), paint('color', 'Roof'), paint('wedge', 'Fill under it', 'Open')],
    defaults: { w: 0.8, d: 0.5, rise: 0.15, overhang: 0.06, color: 'roofgray', wedge: '' },
    build: (k, v) => {
      // High at the back, low at the front.
      if (v.wedge) k.prism([[-v.d / 2, 0], [v.d / 2, 0], [-v.d / 2, v.rise]], v.w, 0, 0, 0, P(v.wedge), 'x')
      k.slope([-v.d / 2, v.rise], [v.d / 2, 0], v.w + 2 * v.overhang, 0, 0, 0, P(v.color), 'x', { overhang: v.overhang })
    },
  }),
  define({
    kind: 'dormer',
    name: 'Dormer',
    mount: 'ground',
    fields: [len('w', 'Width', 0.08, 1), len('h', 'Height', 0.06, 1), len('d', 'Depth', 0.08, 1), paint('wall', 'Walls'), paint('roof', 'Roof'), paint('frame', 'Window frame')],
    defaults: { w: 0.22, h: 0.16, d: 0.26, wall: 'cream', roof: 'roofred', frame: 'white' },
    build: (k, v) => {
      k.box(v.w, v.h, v.d, 0, 0, 0, P(v.wall), { bevel: 0.008 })
      k.gableRoof(v.w, v.d, v.h * 0.55, 0, v.h, 0, P(v.roof), P(v.wall), { ridge: 'z', overhang: 0.03, thick: 0.03 })
      k.window('+z', v.d / 2, 0, v.h * 0.18, { w: v.w * 0.62, h: v.h * 0.62, frame: P(v.frame), sill: false })
    },
  }),

  // ---- Windows & doors (on walls)
  define({
    kind: 'window',
    name: 'Window',
    mount: 'wall',
    fields: [len('w', 'Width', 0.06, 1.5), len('h', 'Height', 0.06, 1.5), paint('frame', 'Frame'), { key: 'glass', label: 'Glass', type: 'choice', options: [['glass', 'Blue'], ['glassdark', 'Dark']] }, toggle('panes', 'Window bars'), toggle('sill', 'Sill'), paint('shutters', 'Shutters', 'None'), paint('box', 'Flower box', 'None')],
    defaults: { w: 0.2, h: 0.24, frame: 'white', glass: 'glass', panes: true, sill: true, shutters: '', box: '' },
    build: (k, v) => k.window('+z', 0, 0, 0, { w: v.w, h: v.h, frame: P(v.frame), glass: P(v.glass), panes: v.panes, sill: v.sill, shutters: opt(v.shutters), box: opt(v.box) }),
  }),
  define({
    kind: 'door',
    name: 'Door',
    mount: 'wall',
    fields: [len('w', 'Width', 0.08, 1), len('h', 'Height', 0.1, 1), paint('color', 'Door'), paint('frame', 'Frame'), toggle('glass', 'Glass panel'), toggle('step', 'Doorstep')],
    defaults: { w: 0.22, h: 0.34, color: 'wooddark', frame: 'white', glass: false, step: true },
    build: (k, v) => k.door('+z', 0, 0, { w: v.w, h: v.h, color: P(v.color), frame: P(v.frame), glass: v.glass, step: v.step }),
  }),
  define({
    kind: 'garage',
    name: 'Garage door',
    mount: 'wall',
    fields: [len('w', 'Width', 0.1, 1.5), len('h', 'Height', 0.1, 1), paint('color', 'Door'), paint('frame', 'Frame')],
    defaults: { w: 0.42, h: 0.3, color: 'white', frame: 'charcoal' },
    build: (k, v) => {
      k.onFace('+z', 0, 0, 0, v.w + 0.05, v.h + 0.03, 0.035, P(v.frame))
      k.onFace('+z', 0.02, 0, 0, v.w, v.h, 0.03, P(v.color), { bevel: 0.006 })
      for (let i = 1; i < 5; i++) k.onFace('+z', 0.035, 0, (v.h * i) / 5 - 0.006, v.w - 0.02, 0.012, 0.01, P(v.frame), { bevel: 0 })
    },
  }),
  define({
    kind: 'awning',
    name: 'Awning',
    mount: 'wall',
    fields: [len('w', 'Width', 0.1, 3), len('depth', 'Sticks out', 0.05, 0.6), len('drop', 'Slope', 0, 0.4), paint('a', 'Stripes'), paint('b', 'Other stripes'), count('stripes', 'Stripes (0 = auto)', 0, 40)],
    defaults: { w: 0.6, depth: 0.22, drop: 0.1, a: 'red', b: 'white', stripes: 0 },
    // Hung by its top edge: where you put it is where its top meets the wall.
    build: (k, v) => k.awning('+z', 0, 0, 0, v.w, [P(v.a), P(v.b)], { depth: v.depth, drop: v.drop, stripes: v.stripes || undefined }),
  }),
  define({
    kind: 'balcony',
    name: 'Balcony',
    mount: 'wall',
    fields: [len('w', 'Width', 0.1, 3), len('d', 'Sticks out', 0.05, 0.5), paint('floor', 'Floor'), paint('rail', 'Railing')],
    defaults: { w: 0.5, d: 0.16, floor: 'stone', rail: 'white' },
    build: (k, v) => {
      k.box(v.w, 0.035, v.d, 0, 0, v.d / 2, P(v.floor), { bevel: 0.006 })
      const top = 0.035 + 0.12
      k.box(v.w, 0.02, 0.02, 0, top, v.d - 0.01, P(v.rail), { bevel: 0 })
      for (const s of [-1, 1]) k.box(0.02, 0.02, v.d, s * (v.w / 2 - 0.01), top, v.d / 2, P(v.rail), { bevel: 0 })
      const n = Math.max(2, Math.round(v.w / 0.05))
      for (let i = 0; i <= n; i++) k.box(0.012, 0.12, 0.012, -v.w / 2 + 0.01 + (i * (v.w - 0.02)) / n, 0.035, v.d - 0.01, P(v.rail), { bevel: 0 })
      for (const s of [-1, 1]) for (let j = 1; j < 3; j++) k.box(0.012, 0.12, 0.012, s * (v.w / 2 - 0.01), 0.035, (j * v.d) / 3, P(v.rail), { bevel: 0 })
    },
  }),

  // ---- Signs & details
  define({
    kind: 'sign',
    name: 'Shop sign',
    mount: 'wall',
    fields: [len('w', 'Width', 0.1, 3), len('h', 'Height', 0.06, 0.8), paint('board', 'Board'), paint('frame', 'Frame'), paint('letters', 'Letters', 'None')],
    defaults: { w: 0.5, h: 0.14, board: 'navy', frame: 'gold', letters: 'white' },
    build: (k, v) => signBoard(k, v.w, v.h, v.board, v.frame, v.letters),
  }),
  define({
    kind: 'wallLamp',
    name: 'Wall lamp',
    mount: 'wall',
    fields: [paint('color', 'Metal'), paint('light', 'Light')],
    defaults: { color: 'charcoal', light: 'light' },
    build: (k, v) => {
      k.box(0.03, 0.05, 0.02, 0, 0, 0.01, P(v.color), { bevel: 0 })
      k.box(0.016, 0.016, 0.07, 0, 0.03, 0.045, P(v.color), { bevel: 0 })
      k.cyl(0.028, 0.05, 0, -0.01, 0.08, P(v.light), { seg: 6, rTop: 0.035, finish: 'glow' })
      k.cyl(0.04, 0.025, 0, 0.04, 0.08, P(v.color), { seg: 6, rTop: 0.01 })
    },
  }),
  define({
    kind: 'clock',
    name: 'Clock',
    mount: 'wall',
    fields: [len('r', 'Radius', 0.03, 0.5), paint('face', 'Face'), paint('rim', 'Rim'), paint('hands', 'Hands')],
    defaults: { r: 0.09, face: 'white', rim: 'gold', hands: 'ink' },
    build: (k, v) => {
      k.rod(v.r, 0.03, 0, v.r, 0.015, P(v.rim), 'z', { seg: 24 })
      k.rod(v.r * 0.84, 0.012, 0, v.r, 0.036, P(v.face), 'z', { seg: 24 })
      // Ten past two, more or less.
      k.box(0.012, v.r * 0.68, 0.006, 0, v.r, 0.045, P(v.hands), { bevel: 0 })
      k.box(v.r * 0.5, 0.012, 0.006, v.r * 0.25, v.r - 0.006, 0.045, P(v.hands), { bevel: 0 })
    },
  }),
  define({
    kind: 'yardSign',
    name: 'Sign on posts',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 2), len('h', 'Height', 0.05, 0.6), len('post', 'Posts', 0.02, 1), paint('board', 'Board'), paint('frame', 'Frame'), paint('letters', 'Letters', 'None')],
    defaults: { w: 0.32, h: 0.12, post: 0.12, board: 'white', frame: 'wood', letters: 'navy' },
    build: (k, v) => {
      for (const s of [-1, 1]) k.box(0.025, v.post + v.h, 0.025, s * v.w * 0.38, 0, -0.03, P(v.frame), { bevel: 0 })
      k.within(0, v.post, -0.02, 0, () => signBoard(k, v.w, v.h, v.board, v.frame, v.letters))
    },
  }),
  define({
    kind: 'vent',
    name: 'Rooftop unit',
    mount: 'ground',
    fields: [len('w', 'Width', 0.05, 1), len('h', 'Height', 0.03, 0.6), len('d', 'Depth', 0.05, 1), paint('color', 'Color')],
    defaults: { w: 0.18, h: 0.1, d: 0.14, color: 'pipe' },
    build: (k, v) => {
      k.box(v.w, v.h, v.d, 0, 0, 0, P(v.color), { bevel: 0.01 })
      k.disc(Math.min(v.w, v.d) * 0.32, 0.012, 0, v.h, 0, 'charcoal', { seg: 16 })
      for (let i = 1; i < 4; i++) k.box(v.w * 0.8, 0.008, 0.006, 0, (v.h * i) / 4, v.d / 2, 'slate', { bevel: 0 })
    },
  }),
  define({
    kind: 'solar',
    name: 'Solar panel',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 2), len('d', 'Depth', 0.1, 1), { key: 'tilt', label: 'Tilt', type: 'number', min: 0, max: 60, step: 5, unit: '°' }, paint('frame', 'Frame')],
    defaults: { w: 0.3, d: 0.2, tilt: 25, frame: 'pipe' },
    build: (k, v) => {
      const rise = v.d * Math.sin(rad(v.tilt))
      const run = v.d * Math.cos(rad(v.tilt))
      k.box(v.w * 0.9, 0.03, 0.02, 0, 0, run / 2 - 0.02, P(v.frame), { bevel: 0 })
      k.box(v.w * 0.9, rise + 0.03, 0.02, 0, 0, -run / 2 + 0.02, P(v.frame), { bevel: 0 })
      k.slope([-run / 2, 0.03 + rise], [run / 2, 0.03], v.w, 0, 0, 0, 'solar', 'x', { thick: 0.02 })
    },
  }),
  define({
    kind: 'flag',
    name: 'Flag',
    mount: 'ground',
    fields: [len('h', 'Pole height', 0.15, 3), paint('a', 'Flag'), paint('b', 'Stripes'), paint('pole', 'Pole')],
    defaults: { h: 0.6, a: 'red', b: 'white', pole: 'pipe' },
    build: (k, v) => {
      k.cyl(0.03, 0.03, 0, 0, 0, 'stonedark', { seg: 8 })
      k.cyl(0.012, v.h, 0, 0, 0, P(v.pole), { seg: 6 })
      k.ball(0.02, 0, v.h + 0.015, 0, 'gold')
      for (let i = 0; i < 4; i++) k.box(0.2, 0.03, 0.008, 0.112, v.h - 0.03 - i * 0.03, 0, P(i % 2 ? v.b : v.a), { bevel: 0 })
    },
  }),

  // ---- Garden
  define({
    kind: 'tree',
    name: 'Round tree',
    mount: 'ground',
    fields: [{ key: 'size', label: 'Size', type: 'number', min: 0.2, max: 4, step: 0.05, unit: '×' }, paint('leaf', 'Leaves'), paint('trunk', 'Trunk'), paint('fruit', 'Fruit', 'None')],
    defaults: { size: 1, leaf: 'foliage', trunk: 'wood', fruit: '' },
    build: (k, v) => k.tree(0, 0, v.size, P(v.leaf), { trunk: P(v.trunk), fruit: opt(v.fruit) }),
  }),
  define({
    kind: 'pine',
    name: 'Pine tree',
    mount: 'ground',
    fields: [{ key: 'size', label: 'Size', type: 'number', min: 0.2, max: 4, step: 0.05, unit: '×' }, toggle('snow', 'Snow on it')],
    defaults: { size: 1, snow: false },
    build: (k, v) => k.pine(0, 0, v.size, { snow: v.snow }),
  }),
  define({
    kind: 'bush',
    name: 'Bush',
    mount: 'ground',
    fields: [len('r', 'Size', 0.03, 0.6), paint('color', 'Leaves'), paint('flowers', 'Flowers', 'None')],
    defaults: { r: 0.12, color: 'hedge', flowers: '' },
    build: (k, v) => k.bush(0, 0, v.r, P(v.color), opt(v.flowers)),
  }),
  define({
    kind: 'hedge',
    name: 'Hedge',
    mount: 'ground',
    fields: [len('w', 'Length', 0.1, 6), len('h', 'Height', 0.05, 0.8), len('d', 'Thickness', 0.05, 0.5), paint('color', 'Leaves'), paint('flowers', 'Flowers', 'None')],
    defaults: { w: 0.6, h: 0.16, d: 0.14, color: 'hedge', flowers: '' },
    build: (k, v) => k.hedgeRow(v.w, 0, 0, { h: v.h, d: v.d, color: P(v.color), flowers: opt(v.flowers) }),
  }),
  define({
    kind: 'flowerBed',
    name: 'Flower bed',
    mount: 'ground',
    fields: [len('w', 'Width', 0.1, 4), len('d', 'Depth', 0.1, 4), { key: 'mix', label: 'Flowers', type: 'choice', options: [['mixed', 'All colors'], ['warm', 'Warm'], ['cool', 'Cool'], ['white', 'White']] }],
    defaults: { w: 0.5, d: 0.25, mix: 'mixed' },
    build: (k, v) => k.flowerBed(v.w, v.d, 0, 0, MIXES[v.mix] ?? MIXES.mixed),
  }),
  define({
    kind: 'lawn',
    name: 'Lawn or paving',
    mount: 'ground',
    fields: [len('w', 'Width', 0.05, 6), len('d', 'Depth', 0.05, 6), len('h', 'Thickness', 0.005, 0.3), paint('color', 'Color')],
    defaults: { w: 1, d: 1, h: 0.03, color: 'lawn' },
    build: (k, v) => k.ground(v.w, v.d, P(v.color), v.h),
  }),
  define({
    kind: 'rock',
    name: 'Rock',
    mount: 'ground',
    fields: [len('r', 'Size', 0.02, 1), paint('color', 'Color')],
    defaults: { r: 0.08, color: 'stonedark' },
    build: (k, v) => k.rock(0, 0, v.r, P(v.color)),
  }),
  define({
    kind: 'pond',
    name: 'Pond',
    mount: 'ground',
    fields: [len('w', 'Width', 0.15, 4), len('d', 'Depth', 0.15, 4), paint('rim', 'Stones'), toggle('lilies', 'Lily pads')],
    defaults: { w: 0.6, d: 0.4, rim: 'stone', lilies: true },
    build: (k, v) => {
      k.disc(0.5, 0.02, 0, 0, 0, 'soil', { sx: v.w + 0.04, sz: v.d + 0.04 })
      k.disc(0.5, 0.03, 0, 0, 0, 'water', { sx: v.w, sz: v.d, finish: 'shiny' })
      const n = Math.max(8, Math.round((v.w + v.d) * 14))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        k.rock(Math.cos(a) * (v.w / 2 + 0.01), Math.sin(a) * (v.d / 2 + 0.01), 0.035 + (i % 3) * 0.008, P(v.rim))
      }
      if (v.lilies) for (const [x, z] of [[-0.25, 0.1], [0.15, -0.2], [0.2, 0.15]]) k.disc(0.035, 0.008, x * v.w, 0.03, z * v.d, 'leaf', { seg: 10 })
    },
  }),
  define({
    kind: 'planter',
    name: 'Planter',
    mount: 'ground',
    fields: [len('w', 'Width', 0.06, 1), len('h', 'Height', 0.03, 0.5), paint('color', 'Pot'), paint('plant', 'Plant'), paint('flowers', 'Flowers', 'None')],
    defaults: { w: 0.18, h: 0.1, color: 'terracotta', plant: 'hedge', flowers: 'rose' },
    build: (k, v) => {
      k.box(v.w, v.h, v.w, 0, 0, 0, P(v.color), { bevel: 0.01, gradient: true })
      k.box(v.w - 0.03, 0.01, v.w - 0.03, 0, v.h, 0, 'soil', { bevel: 0 })
      k.bush(0, 0, v.w * 0.55, P(v.plant), opt(v.flowers), v.h)
    },
  }),

  // ---- Street & yard
  define({
    kind: 'lamp',
    name: 'Street lamp',
    mount: 'ground',
    fields: [len('h', 'Height', 0.15, 2), paint('color', 'Metal')],
    defaults: { h: 0.5, color: 'charcoal' },
    build: (k, v) => k.lamp(0, 0, v.h, P(v.color)),
  }),
  define({
    kind: 'bench',
    name: 'Bench',
    mount: 'ground',
    fields: [{ key: 'size', label: 'Size', type: 'number', min: 0.5, max: 3, step: 0.05, unit: '×' }, paint('color', 'Seat')],
    defaults: { size: 1, color: 'lightwood' },
    build: (k, v) => k.bench(0, 0, 0, P(v.color), v.size),
  }),
  define({
    kind: 'table',
    name: 'Café table',
    mount: 'ground',
    fields: [paint('top', 'Table'), toggle('chairs', 'Chairs'), toggle('umbrella', 'Umbrella'), paint('a', 'Umbrella'), paint('b', 'Other stripes')],
    defaults: { top: 'white', chairs: true, umbrella: true, a: 'red', b: 'white' },
    build: (k, v) => {
      k.cyl(0.012, 0.11, 0, 0, 0, 'charcoal', { seg: 6 })
      k.disc(0.07, 0.012, 0, 0.11, 0, P(v.top), { seg: 16 })
      if (v.chairs) {
        for (const s of [-1, 1]) {
          k.cyl(0.008, 0.065, s * 0.12, 0, 0, 'charcoal', { seg: 5 })
          k.box(0.06, 0.012, 0.06, s * 0.12, 0.065, 0, P(v.a), { bevel: 0 })
          k.box(0.012, 0.07, 0.06, s * 0.148, 0.077, 0, P(v.a), { bevel: 0 })
        }
      }
      if (v.umbrella) {
        k.cyl(0.007, 0.32, 0, 0.12, 0, 'white', { seg: 5 })
        // Eight slices of a cone, every other one in the other color.
        for (let i = 0; i < 8; i++) k.cyl(0.2, 0.07, 0, 0.38, 0, P(i % 2 ? v.b : v.a), { rTop: 0.008, seg: 2, start: (i * Math.PI) / 4, arc: Math.PI / 4 })
      }
    },
  }),
  define({
    kind: 'mailbox',
    name: 'Mailbox',
    mount: 'ground',
    fields: [paint('color', 'Box'), paint('post', 'Post')],
    defaults: { color: 'roofblue', post: 'wood' },
    build: (k, v) => {
      k.box(0.025, 0.14, 0.025, 0, 0, 0, P(v.post), { bevel: 0 })
      k.box(0.07, 0.05, 0.11, 0, 0.14, 0, P(v.color), { bevel: 0.006 })
      k.rod(0.035, 0.11, 0, 0.19, 0, P(v.color), 'z', { seg: 10 })
      k.box(0.008, 0.06, 0.02, 0.04, 0.16, 0.02, 'red', { bevel: 0 })
    },
  }),
  define({
    kind: 'barrel',
    name: 'Barrel',
    mount: 'ground',
    fields: [paint('color', 'Wood'), paint('hoops', 'Hoops')],
    defaults: { color: 'wood', hoops: 'charcoal' },
    build: (k, v) => {
      k.cyl(0.06, 0.15, 0, 0, 0, P(v.color), { seg: 12, gradient: true })
      for (const y of [0.03, 0.12]) k.ring(0.061, 0.006, 0, y, 0, P(v.hoops), 'y', { seg: 16 })
    },
  }),
  define({
    kind: 'crates',
    name: 'Crates',
    mount: 'ground',
    fields: [count('count', 'Crates', 1, 3), paint('color', 'Wood')],
    defaults: { count: 3, color: 'lightwood' },
    build: (k, v) => {
      const spots: [number, number, number, number][] = [[0, 0, 0, 0.1], [0.13, 0, 0.02, -0.15], [0.065, 0.11, 0.01, 0.3]]
      for (const [x, y, z, ry] of spots.slice(0, v.count)) {
        k.box(0.11, 0.11, 0.11, x, y, z, P(v.color), { bevel: 0.008, ry })
        k.box(0.115, 0.014, 0.115, x, y + 0.05, z, 'wooddark', { bevel: 0, ry })
      }
    },
  }),
  define({
    kind: 'hydrant',
    name: 'Fire hydrant',
    mount: 'ground',
    fields: [paint('color', 'Color')],
    defaults: { color: 'firered' },
    build: (k, v) => {
      k.cyl(0.045, 0.015, 0, 0, 0, P(v.color), { seg: 10 })
      k.cyl(0.032, 0.1, 0, 0, 0, P(v.color), { seg: 10, gradient: true })
      k.ball(0.034, 0, 0.1, 0, P(v.color), { seg: 10 })
      k.rod(0.014, 0.09, 0, 0.07, 0, P(v.color), 'x', { seg: 8 })
    },
  }),
  define({
    kind: 'bin',
    name: 'Trash can',
    mount: 'ground',
    fields: [paint('color', 'Color')],
    defaults: { color: 'roofgreen' },
    build: (k, v) => {
      k.cyl(0.045, 0.12, 0, 0, 0, P(v.color), { seg: 12, rTop: 0.05, gradient: true })
      k.disc(0.055, 0.015, 0, 0.12, 0, P(v.color), { seg: 12 })
    },
  }),

  // ---- Shapes
  define({
    kind: 'cylinder',
    name: 'Cylinder',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.01, 3), len('h', 'Height', 0.01, 4), { key: 'top', label: 'Top size', type: 'number', min: 0, max: 2, step: 0.05, unit: '×' }, paint('color', 'Color'), count('sides', 'Sides', 3, 48)],
    defaults: { r: 0.12, h: 0.3, top: 1, color: 'stone', sides: 16 },
    build: (k, v) => k.cyl(v.r, v.h, 0, 0, 0, P(v.color), { rTop: v.r * v.top, seg: v.sides }),
  }),
  define({
    kind: 'ball',
    name: 'Ball',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.01, 2), { key: 'squash', label: 'Height', type: 'number', min: 0.2, max: 3, step: 0.05, unit: '×' }, paint('color', 'Color'), toggle('faceted', 'Faceted')],
    defaults: { r: 0.12, squash: 1, color: 'stone', faceted: false },
    // Sitting on its base: its center is one (squashed) radius up.
    build: (k, v) => k.ball(v.r, 0, v.r * v.squash, 0, P(v.color), { sy: v.squash, lumpy: v.faceted }),
  }),
  define({
    kind: 'arch',
    name: 'Arch or ring',
    mount: 'ground',
    fields: [len('R', 'Size', 0.05, 3), len('r', 'Thickness', 0.01, 0.5), paint('color', 'Color'), toggle('half', 'Half (an arch)')],
    defaults: { R: 0.25, r: 0.035, color: 'stone', half: true },
    build: (k, v) => k.ring(v.R, v.r, 0, v.half ? 0 : v.R + v.r, 0, P(v.color), 'z', { arc: v.half ? Math.PI : Math.PI * 2, seg: 24 }),
  }),
  define({
    kind: 'wedge',
    name: 'Wedge',
    mount: 'ground',
    fields: [len('w', 'Width', 0.02, 6), len('h', 'Height', 0.02, 4), len('d', 'Depth', 0.02, 6), paint('color', 'Color')],
    defaults: { w: 0.3, h: 0.2, d: 0.3, color: 'stone' },
    // High at the back, sloping down to the front.
    build: (k, v) => k.prism([[-v.d / 2, 0], [v.d / 2, 0], [-v.d / 2, v.h]], v.w, 0, 0, 0, P(v.color), 'x'),
  }),
  define({
    kind: 'disc',
    name: 'Round slab',
    mount: 'ground',
    fields: [len('r', 'Radius', 0.02, 3), len('h', 'Thickness', 0.005, 1), paint('color', 'Color'), count('sides', 'Sides', 3, 48)],
    defaults: { r: 0.3, h: 0.04, color: 'stone', sides: 28 },
    build: (k, v) => k.disc(v.r, v.h, 0, 0, 0, P(v.color), { seg: v.sides }),
  }),

  // ---- Ready-made: the game's own models, whole
  define({
    kind: 'ready',
    name: 'Ready-made',
    mount: 'ground',
    fields: [{ key: 'piece', label: 'Which', type: 'choice', options: READY_MADE }, { key: 'size', label: 'Size', type: 'number', min: 0.2, max: 2, step: 0.05, unit: '×' }],
    defaults: { piece: 'statue', size: 1 },
    build: (k, v) => {
      const build = KIT_MODELS[v.piece]
      if (build) k.within(0, 0, 0, 0, () => build(k), v.size)
    },
  }),
]

export const KINDS: Record<string, PartKind> = Object.fromEntries(KIND_LIST.map((kind) => [kind.kind, kind]))

// ---- The Studio's parts library: each kind once, plus handy variations
// ("presets": the same kind with other starting values).

export interface Group {
  id: string
  name: string
  icon: string
}

export const GROUPS: Group[] = [
  { id: 'walls', name: 'Walls & floors', icon: '🧱' },
  { id: 'roofs', name: 'Roofs', icon: '🏠' },
  { id: 'facade', name: 'Windows & doors', icon: '🪟' },
  { id: 'details', name: 'Signs & details', icon: '🏷️' },
  { id: 'garden', name: 'Garden', icon: '🌳' },
  { id: 'street', name: 'Street & yard', icon: '🚏' },
  { id: 'shapes', name: 'Shapes', icon: '🔷' },
  { id: 'ready', name: 'Ready-made', icon: '⛲' },
]

export interface Preset {
  id: string
  kind: string
  name: string
  group: string
  values?: Values
}

const preset = (group: string, kind: string, name?: string, values?: Values, id?: string): Preset => ({ id: id ?? kind, kind, name: name ?? KINDS[kind].name, group, values })

export const LIBRARY: Preset[] = [
  preset('walls', 'block'),
  preset('walls', 'block', 'Walls only', { rimOn: false }, 'block-plain'),
  preset('walls', 'block', 'Brick block', { wall: 'brick', rim: 'stonedark', base: 'stonedark' }, 'block-brick'),
  preset('walls', 'trim'),
  preset('walls', 'column'),
  preset('walls', 'steps'),
  preset('walls', 'gardenWall'),
  preset('walls', 'fence'),
  preset('walls', 'fence', 'Farm fence', { style: 'rails', color: 'lightwood', h: 0.17 }, 'fence-rails'),
  preset('walls', 'tower'),
  preset('walls', 'dome'),
  preset('roofs', 'gable'),
  preset('roofs', 'gable', 'Pitched roof, front gable', { ridge: 'z' }, 'gable-front'),
  preset('roofs', 'hip'),
  preset('roofs', 'flatRoof'),
  preset('roofs', 'cone'),
  preset('roofs', 'cone', 'Pyramid roof', { sides: 4, r: 0.6, h: 0.3, color: 'roofgray' }, 'pyramid'),
  preset('roofs', 'shed'),
  preset('roofs', 'dormer'),
  preset('roofs', 'chimney'),
  preset('facade', 'window'),
  preset('facade', 'window', 'Window with shutters', { shutters: 'roofgreen' }, 'window-shutters'),
  preset('facade', 'window', 'Window with flowers', { box: 'wood' }, 'window-flowers'),
  preset('facade', 'window', 'Tall window', { w: 0.16, h: 0.36 }, 'window-tall'),
  preset('facade', 'window', 'Shop window', { w: 0.5, h: 0.3, panes: false, sill: false, frame: 'charcoal' }, 'window-shop'),
  preset('facade', 'door'),
  preset('facade', 'door', 'Glass door', { glass: true, color: 'charcoal' }, 'door-glass'),
  preset('facade', 'door', 'Double door', { w: 0.36, color: 'roofred' }, 'door-double'),
  preset('facade', 'garage'),
  preset('facade', 'awning'),
  preset('facade', 'awning', 'Green awning', { a: 'roofgreen', b: 'cream' }, 'awning-green'),
  preset('facade', 'balcony'),
  preset('details', 'sign'),
  preset('details', 'sign', 'Red sign', { board: 'firered', frame: 'white', letters: 'butter' }, 'sign-red'),
  preset('details', 'yardSign'),
  preset('details', 'wallLamp'),
  preset('details', 'clock'),
  preset('details', 'vent'),
  preset('details', 'solar'),
  preset('details', 'flag'),
  preset('garden', 'tree'),
  preset('garden', 'tree', 'Apple tree', { fruit: 'red' }, 'tree-apple'),
  preset('garden', 'tree', 'Blossom tree', { leaf: '#f4a6c8' }, 'tree-blossom'),
  preset('garden', 'tree', 'Autumn tree', { leaf: 'orange' }, 'tree-autumn'),
  preset('garden', 'pine'),
  preset('garden', 'bush'),
  preset('garden', 'bush', 'Flowering bush', { flowers: 'rose' }, 'bush-flowers'),
  preset('garden', 'hedge'),
  preset('garden', 'flowerBed'),
  preset('garden', 'lawn'),
  preset('garden', 'lawn', 'Paving', { color: 'stone' }, 'paving'),
  preset('garden', 'lawn', 'Path', { w: 0.25, d: 1, h: 0.02, color: 'path' }, 'path'),
  preset('garden', 'rock'),
  preset('garden', 'pond'),
  preset('garden', 'planter'),
  preset('street', 'lamp'),
  preset('street', 'bench'),
  preset('street', 'table'),
  preset('street', 'mailbox'),
  preset('street', 'barrel'),
  preset('street', 'crates'),
  preset('street', 'hydrant'),
  preset('street', 'bin'),
  preset('shapes', 'box'),
  preset('shapes', 'cylinder'),
  preset('shapes', 'cylinder', 'Cone', { top: 0 }, 'cone-shape'),
  preset('shapes', 'ball'),
  preset('shapes', 'arch'),
  preset('shapes', 'wedge'),
  preset('shapes', 'disc'),
  ...READY_MADE.map(([piece, name]) => preset('ready', 'ready', name, { piece, size: ['fountain', 'gazebo', 'pond'].includes(piece) ? 0.5 : 1 }, `ready-${piece}`)),
]

// ---- Reading values safely

const HEX = /^#[0-9a-f]{6}$/i

// Is this a color a part may use: a palette name or '#rrggbb'?
export function isPaint(c: unknown): c is string {
  return typeof c === 'string' && (c in PALETTE || HEX.test(c))
}

// A part's values, complete and within limits: anything missing or wrong
// (a hand-edited file, an older design) gets the kind's default.
export function partValues(kind: PartKind, raw: Values = {}): Values {
  const out: Values = {}
  for (const f of kind.fields) {
    const value = raw[f.key]
    const fallback = kind.defaults[f.key]
    if (f.type === 'length' || f.type === 'number') {
      const n = typeof value === 'number' && Number.isFinite(value) ? value : (fallback as number)
      const clamped = Math.min(f.max, Math.max(f.min, n))
      out[f.key] = f.type === 'number' && f.step === 1 ? Math.round(clamped) : Math.round(clamped * 1000) / 1000
    } else if (f.type === 'paint') out[f.key] = (value === '' && f.none) || isPaint(value) ? value : fallback
    else if (f.type === 'toggle') out[f.key] = typeof value === 'boolean' ? value : fallback
    else out[f.key] = f.options.some(([o]) => o === value) ? (value as string) : fallback
  }
  return out
}

// Copies are kept to a sensible number (each one is drawn).
export const REPEAT_LIMITS = { count: 24, rows: 12, gap: 6 }

export function repeatOf(repeat: Repeat | undefined): Repeat {
  const whole = (n: unknown, hi: number) => (Number.isInteger(n) ? Math.min(hi, Math.max(1, n as number)) : 1)
  const gap = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(REPEAT_LIMITS.gap, Math.max(0.01, n)) : 0.3)
  return { count: whole(repeat?.count, REPEAT_LIMITS.count), gap: gap(repeat?.gap), rows: whole(repeat?.rows, REPEAT_LIMITS.rows), rowGap: gap(repeat?.rowGap) }
}

// ---- Building

// Build one part. at: put it where it stands in the design (the game), or
// leave it at the origin (the Studio moves its copy itself).
export function buildPart(k: Kit, part: Part, at = true) {
  const kind = KINDS[part.kind]
  if (!kind) return // a kind this version doesn't know: skipped
  const values = partValues(kind, part.values)
  const r = repeatOf(part.repeat)
  const draw = () => {
    for (let row = 0; row < r.rows; row++) {
      for (let i = 0; i < r.count; i++) {
        // Side by side, centered on the part; rows up a wall, or back along the ground.
        const across = (i - (r.count - 1) / 2) * r.gap
        const up = kind.mount === 'wall' ? row * r.rowGap : 0
        const back = kind.mount === 'wall' ? 0 : -row * r.rowGap
        if (across === 0 && up === 0 && back === 0) kind.build(k, values)
        else k.within(across, up, back, 0, () => kind.build(k, values))
      }
    }
  }
  if (at) k.within(part.x, part.y, part.z, rad(part.turn), draw)
  else draw()
}

// Build a whole design into one kit (the game draws it as one model).
export function buildDesign(k: Kit, design: Design) {
  for (const part of design.parts) buildPart(k, part)
}

// The builder for a saved design, for modelLoading (design:<id> models).
export function designBuilder(id: string): ((k: Kit) => void) | null {
  const design = DESIGNS.find((d) => d.id === id)
  return design ? (k) => buildDesign(k, design) : null
}
