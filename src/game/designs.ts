import type { BuildingType } from './buildings'

// Designs made in the Design Studio (npm run studio, src/studio/).
//
// A design is a list of parts (a block of walls, a roof, windows, a tree...)
// with where each one stands, saved as a JSON file in src/data/designs/.
// This file reads those files and tells the game what to do with each one:
//
// - a new decoration: it joins the build menu's Decorations, with the cost,
//   level and happiness bonus chosen in the Studio;
// - a new look for a building that's already in the game: the building keeps
//   its price and what it does, and is drawn with the design instead.
//
// It's plain data, so the building catalog (buildings.ts) can read it without
// three.js. The parts are turned into a 3D model only when the game draws
// one (designParts.ts, through modelLoading.ts).

// Which way a part faces on the thing it's attached to: its top, or one of
// its four sides (+z is the front, +x the right side, as the camera sees it).
export type Face = 'top' | '+x' | '-x' | '+z' | '-z'

// A part's own settings: sizes, colors, switches (designParts.ts lists them).
export type Values = Record<string, number | string | boolean>

// Copies of a part in a grid, like Blender's Array modifier: `count` side by
// side (`gap` apart, centered on the part), in `rows` (`rowGap` apart).
// Rows go up a wall for windows and signs, and back for things on the ground.
export interface Repeat {
  count: number
  gap: number
  rows: number
  rowGap: number
}

export interface Part {
  id: number // unique within its design
  kind: string // which kind of part (designParts.ts KINDS), e.g. 'window'
  name?: string // a name of your own for it, shown in the Studio's list
  // Where it stands, in tiles from the middle of the lot (x right, z toward
  // the front, y up), and which way it's turned, in degrees.
  x: number
  y: number
  z: number
  turn: number
  // Attached to this other part, on this face of it: in the Studio it moves
  // with that part. (The game doesn't need it: x, y and z say where it is.)
  on?: number
  face?: Face
  repeat?: Repeat
  values: Values
}

// What the game does with a design.
export type DesignUse =
  | { as: 'decoration'; cost: number; unlockLevel: number; bonus: number; radius: number }
  | { as: 'look'; building: string }

export interface Design {
  format: 1 // which version of this file format (for changes later)
  id: string // the file name: lowercase letters, digits and dashes
  name: string
  size: { x: number; z: number } // its lot, in tiles
  use?: DesignUse // nothing: just a design, not in the game yet
  parts: Part[]
}

// Limits, so a design can't make the game slow or strange.
export const DESIGN_LIMITS = {
  size: 6, // tiles each way
  parts: 600,
  cost: 100000,
  level: 20,
  bonus: 0.15,
  radius: 8,
}

// A design's id: what its file is called. Letters, digits and dashes only, so
// it can't point anywhere outside the designs folder.
export const DESIGN_ID = /^[a-z0-9][a-z0-9-]{0,39}$/

// The id a name gives: "Corner Café!" → "corner-cafe".
export function designId(name: string): string {
  const id = name
    .normalize('NFD') // é → e + an accent mark...
    .replace(/[̀-ͯ]/g, '') // ...and the marks dropped
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return id || 'design'
}

// How the game refers to a design's model (modelLoading.ts builds it).
export const designModel = (id: string) => `design:${id}`

// Is this (read from a file) a design the game can use? Says what's wrong if not.
export function designProblem(data: unknown): string | null {
  const d = data as Partial<Design> | null
  if (!d || typeof d !== 'object') return 'not a design'
  if (d.format !== 1) return 'unknown format'
  if (typeof d.id !== 'string' || !DESIGN_ID.test(d.id)) return 'bad id'
  if (typeof d.name !== 'string' || !d.name.trim()) return 'no name'
  const tiles = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= DESIGN_LIMITS.size
  if (!d.size || !tiles(d.size.x) || !tiles(d.size.z)) return 'bad size'
  if (!Array.isArray(d.parts) || d.parts.length > DESIGN_LIMITS.parts) return 'bad parts'
  const use = d.use
  if (use && use.as === 'decoration') {
    const whole = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi
    if (!whole(use.cost, 0, DESIGN_LIMITS.cost) || !whole(use.unlockLevel, 1, DESIGN_LIMITS.level)) return 'bad price or level'
    if (!(use.bonus >= 0 && use.bonus <= DESIGN_LIMITS.bonus) || !whole(use.radius, 0, DESIGN_LIMITS.radius)) return 'bad bonus'
  } else if (use && (use.as !== 'look' || typeof use.building !== 'string')) return 'bad use'
  return null
}

// Every design saved in src/data/designs/. Vite finds the files when the game
// is built (import.meta.glob), so they're part of the game's own code.
const FILES = import.meta.glob<Design>('../data/designs/*.json', { eager: true, import: 'default' })

export const DESIGNS: Design[] = Object.entries(FILES)
  .filter(([file, design]) => {
    const problem = designProblem(design) ?? (file.endsWith(`/${design.id}.json`) ? null : 'id and file name differ')
    if (problem) console.warn(`Design ${file} skipped: ${problem}`)
    return !problem
  })
  .map(([, design]) => design)
  .sort((a, b) => a.id.localeCompare(b.id))

// The new decorations, as entries for the building catalog.
export function designBuildingTypes(designs: Design[] = DESIGNS): BuildingType[] {
  const types: BuildingType[] = []
  for (const d of designs) {
    if (d.use?.as !== 'decoration') continue
    types.push({
      id: d.id,
      name: d.name,
      category: 'decoration',
      size: { x: d.size.x, z: d.size.z },
      cost: d.use.cost,
      unlockLevel: d.use.unlockLevel,
      // How much happier it makes homes within `radius` tiles.
      amenity: { bonus: d.use.bonus, radius: d.use.radius },
      model: designModel(d.id),
      // Drawn if its model can't be built: a little garden.
      placeholder: { shape: 'garden', color: '#7cc85a', accent: '#e08a2c', height: 0.3 },
    })
  }
  return types
}

// The new looks: which building is drawn with which design.
export function designLooks(designs: Design[] = DESIGNS): Map<string, string> {
  const looks = new Map<string, string>()
  for (const d of designs) if (d.use?.as === 'look') looks.set(d.use.building, designModel(d.id))
  return looks
}
