import * as THREE from 'three'

// Windows that light up in the evening (timeOfDay.ts says how much).
//
// A material can glow by itself, without any light falling on it: its
// "emissive" color is added to whatever color the lights give it. Black adds
// nothing (by day); warm yellow makes it shine like a lit window (at night).
//
// Most buildings are painted from a palette texture (models.ts): a grid of
// color swatches, and every surface samples one. Window glass is one swatch:
// the pale blue one in the Kenney kits' palette (16 swatches across, 4 down:
// column 11 in row 1; the City Kit Industrial has its swatches in another
// order, and its glass is column 9 in row 3), 'glass' and 'glassdark' in our
// Blender kit's (16 × 8: columns 8 and 9 in row 1). So a building's windows can glow on their own,
// and not its walls, with an "emissive map": a tiny picture with one pixel
// per swatch, black except the windows'. The glow shows only where it's white.
//
// Every window material shares ONE emissive color (WINDOW_EMISSIVE), so
// changing that color brightens every window in town at once, with no list
// of materials to keep (or forget to clean up when a building goes).

// Lamplight: a warm yellow, so lit windows look cozy against the blue night.
const WINDOW_LIGHT = new THREE.Color('#ffc46b')
// How strongly they glow when fully lit.
const BRIGHTNESS = 1.3

// The emissive color every window material uses (black by day).
const WINDOW_EMISSIVE = new THREE.Color(0, 0, 0)
let glow = 0

// Light the windows: 0 (off, by day) to 1 (fully lit, at night).
export function setWindowGlow(amount: number) {
  glow = amount
  WINDOW_EMISSIVE.copy(WINDOW_LIGHT).multiplyScalar(amount * BRIGHTNESS)
}

// How lit they are now.
export function windowGlow(): number {
  return glow
}

// Which palette a texture is: the Kenney kits', the industrial kit's, or our Blender kit's.
export type Palette = 'kenney' | 'industrial' | 'hearthvale'

// The palette's grid, and where the window glass is in it ([column, row],
// counting rows from the top of the picture, as the models' UVs do).
const WINDOWS: Record<Palette, { rows: number; swatches: [number, number][] }> = {
  kenney: { rows: 4, swatches: [[11, 1]] },
  industrial: { rows: 4, swatches: [[9, 3]] },
  hearthvale: { rows: 8, swatches: [[8, 1], [9, 1]] },
}

// The palette a model at this address is painted with, if it has windows to light.
export function paletteOf(url: string): Palette | null {
  if (/\/models\/(suburban|commercial)\//.test(url)) return 'kenney'
  if (url.includes('/models/industrial/')) return 'industrial'
  if (url.includes('/models/hearthvale/')) return 'hearthvale'
  return null
}

// The emissive map for a palette: made once, shared by every material using it.
const masks = new Map<Palette, THREE.DataTexture>()
function windowMask(palette: Palette): THREE.DataTexture {
  let mask = masks.get(palette)
  if (!mask) {
    const { rows, swatches } = WINDOWS[palette]
    // Four numbers (red, green, blue, opacity) per pixel, 16 pixels per row;
    // all 0 (black) to start with.
    const pixels = new Uint8Array(16 * rows * 4)
    for (const [column, row] of swatches) pixels.set([255, 255, 255, 255], (row * 16 + column) * 4)
    mask = new THREE.DataTexture(pixels, 16, rows)
    // Each pixel stands for a whole swatch: take the nearest one, never a
    // blend of two neighbors (which would leak a little glow onto walls).
    mask.magFilter = THREE.NearestFilter
    mask.minFilter = THREE.NearestFilter
    mask.userData.windowMask = true // so lightWindows knows it's one of ours
    mask.needsUpdate = true
    masks.set(palette, mask)
  }
  return mask
}

// Make a material's windows glow at night. palette: the palette its texture
// is, to light just the window swatch; null for a material that's all glass.
export function lightWindows(material: THREE.MeshStandardMaterial, palette: Palette | null) {
  // Already lit by us? (A copy of a lit material has our map, but its own
  // emissive color: copying a material copies its colors.)
  const ours = material.emissive === WINDOW_EMISSIVE || material.emissiveMap?.userData.windowMask === true
  // Something that already glows in its own way (a sign, a lamp) keeps it.
  if (!ours && (material.emissiveMap || material.emissive.getHex() !== 0)) return
  const mask = palette ? windowMask(palette) : null
  if (material.emissiveMap !== mask) {
    material.emissiveMap = mask
    material.needsUpdate = true // a map added or taken away needs a new shader
  }
  // Shared, not copied: this material now glows whenever the windows do.
  material.emissive = WINDOW_EMISSIVE
  material.emissiveIntensity = 1
}
