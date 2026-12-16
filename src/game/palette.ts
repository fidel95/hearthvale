import * as THREE from 'three'

// ---- Palette pictures, and repainting them
//
// Most models are painted from a palette picture (colormap.png): a grid of
// color swatches, 16 across, and every surface of a model samples one swatch
// (its UVs point into it). Repaint a swatch in a copy of the picture, and
// every surface that samples it changes color, without touching the model's
// shape. That's how the homes and shops get their own colors (models.ts),
// the soldiers their olive (soldiers.ts), and the rocks their one stone grey
// (modelPaints.ts).

// The kinds of palette picture, all 16 swatches across: the Kenney kits' (and
// the townspeople's) is 4 swatches down, with its top row black; ours (made by
// assets-src/blender/hv.py) is 8 down, with its last row empty (black). `blank`
// is the row that's black. (The City Kit Industrial's top row has colors in
// its first ten swatches, but its last six are black, and that's where
// repaintPixels looks.)
export const PALETTE_GRIDS = {
  kenney: { rows: 4, blank: 0 },
  hearthvale: { rows: 8, blank: 7 },
}
export type PaletteGrid = (typeof PALETTE_GRIDS)['kenney']

// One swatch to repaint: which one (its column across, and its row down from
// the top of the picture, as the models' UVs count them), its new color, and
// whether it keeps its light-to-dark shading.
export interface SwatchPaint {
  swatch: { column: number; row: number }
  color: string
  shading: boolean
}

// A picture's pixels as a canvas hands them over (an ImageData): four numbers
// per pixel (red, green, blue, opacity, each 0 to 255), row by row from the
// top. The tests make their own, since they run without a canvas.
export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

// A copy of a palette texture with some swatches repainted.
export function repaintSwatches(base: THREE.Texture, paints: SwatchPaint[], grid: PaletteGrid = PALETTE_GRIDS.kenney): THREE.Texture {
  const image = base.image as CanvasImageSource & { width: number; height: number }
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  repaintPixels(pixels, paints, grid)
  ctx.putImageData(pixels, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = base.flipY
  texture.colorSpace = base.colorSpace
  texture.magFilter = base.magFilter
  texture.minFilter = base.minFilter
  texture.wrapS = base.wrapS
  texture.wrapT = base.wrapT
  return texture
}

// Repaint some swatches of a palette's pixels (changing them in place).
export function repaintPixels(pixels: Pixels, paints: SwatchPaint[], grid: PaletteGrid = PALETTE_GRIDS.kenney) {
  // One row of the palette is black (grid.blank). Some browsers hand the
  // loader the picture upside down; if that row isn't black where it should
  // be, rows count from the bottom. (Checked in the middle of the row's last
  // swatch, which is black in every palette we use; the industrial kit's
  // first one isn't.)
  const x = Math.floor(pixels.width - pixels.width / 16 / 2)
  const y = Math.floor((grid.blank + 0.5) * (pixels.height / grid.rows))
  const flipped = pixels.data[(y * pixels.width + x) * 4] > 16
  for (const p of paints) repaintSwatch(pixels, p.swatch, new THREE.Color(p.color), flipped, p.shading, grid.rows)
}

// Recolor one swatch. Keeping its shading, each pixel gets the new color
// scaled by how light that pixel was compared with the swatch's average.
function repaintSwatch(pixels: Pixels, swatch: { column: number; row: number }, color: THREE.Color, flipped: boolean, shading: boolean, rows: number) {
  const w = pixels.width / 16
  const h = pixels.height / rows
  const x0 = swatch.column * w
  const y0 = flipped ? pixels.height - (swatch.row + 1) * h : swatch.row * h
  const target = color.clone().convertLinearToSRGB() // THREE.Color holds linear values; pixels are sRGB
  const lightness = (i: number) => (pixels.data[i] + pixels.data[i + 1] + pixels.data[i + 2]) / 3
  let total = 0
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) total += lightness((y * pixels.width + x) * 4)
  const average = total / (w * h) || 1
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = (y * pixels.width + x) * 4
      const shade = shading ? lightness(i) / average : 1
      pixels.data[i] = Math.min(255, target.r * 255 * shade)
      pixels.data[i + 1] = Math.min(255, target.g * 255 * shade)
      pixels.data[i + 2] = Math.min(255, target.b * 255 * shade)
    }
  }
}
