import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import type { City } from './City'
import { createBeach, createFoam, createSea, type WaveClock } from './coast'
import {
  GRID_SIZE,
  LOTS_PER_SIDE,
  LOT_FOOTPRINT,
  LOT_SIZE,
  footprintCenter,
  inBounds,
  lotCorner,
  lotKey,
  tileToWorld,
  type Lot,
} from './grid'
import { Scenery, meadow, woodland } from './scenery'
import { grassTint, leafTurn } from './seasons'
import { RIVER, RIVER_HALF_WIDTH, coastZ, isRock, isWater, riverDistance, underEastRange } from './terrain'
import { icon, setText } from '../ui/icons'

// Draws the ground: the whole world as muted land, the lots the town owns as
// lush grass (a tile grid shows while building), the coast (the sea, the beach
// and the foam: coast.ts), the Highlands' river between sandy banks, and a
// "for sale" sign on every lot you could buy next. The land is rebuilt
// whenever it changes (rare), so it can be simple.

// Owned grass is a natural lawn: greens that drift softly across the land,
// with darker and sunnier patches. Land beyond the town is a paler green,
// still clearly not yours.
const GRID_FAINT = 0.28
const GRID_STRONG = 0.6 // while building, so every tile is easy to see

// Zoomed far out, the grid's thin lines crowd together closer than the
// screen's pixels, and the screen draws them as a pattern of stripes across
// the land (a "moiré"). So the lines fade out as the view zooms out: fully
// there from GRID_FULL_ZOOM in, gone at GRID_GONE_ZOOM. While building they
// never fade below half, so every tile can still be found.
export const GRID_FULL_ZOOM = 0.8
export const GRID_GONE_ZOOM = 0.35
export function gridOpacity(strong: boolean, zoom: number): number {
  const fade = THREE.MathUtils.smoothstep(zoom, GRID_GONE_ZOOM, GRID_FULL_ZOOM)
  return strong ? GRID_STRONG * Math.max(0.5, fade) : GRID_FAINT * fade
}
const COLORS = { owned: ['#69c055', '#93db6e', '#4ea544'], grid: '#ffffff', river: '#3cb0e6', bank: '#d8c68e' }
// The countryside: paler than the town's grass, a little darker and cooler
// under the woods and lighter and warmer in the meadows (scenery.ts puts its
// groves and flowers in the same places).
const FIELD = { grass: new THREE.Color('#a8dc8c'), woods: new THREE.Color('#8ecb79'), meadow: new THREE.Color('#bde394') }

// Smooth noise (0 to 1) over the ground, so the grass varies gently instead
// of tile by tile: a few overlapping waves at different angles.
function grassNoise(x: number, z: number): number {
  const n =
    Math.sin(x * 0.37 + z * 0.23) * 0.35 +
    Math.sin(x * -0.19 + z * 0.43 + 1.7) * 0.3 +
    Math.sin(x * 0.71 - z * 0.59 + 4.1) * 0.25 +
    Math.sin(x * 1.9 + z * 1.6) * 0.1
  return Math.min(1, Math.max(0, n * 0.75 + 0.5))
}

// The lawn's texture: thousands of short blades, a little lighter or darker
// than a light gray, which the grass colors tint green. One texture covers
// LAWN_REPEAT tiles each way and repeats, its blades wrapped at the edges so
// the seams don't show. Drawn once, on a canvas. contrast: 1 for the town's
// lawn, less for the countryside's quieter grass.
const LAWN_REPEAT = 4
const LAWN_GRAY = 225
// The grass a little calmer than it's painted: the color grade (colorGrade.ts)
// makes every color richer, and a lawn that bright turned neon and shouted
// over the buildings. Less green (and a touch less red), so it's a deeper,
// softer green that the brighter buildings stand out against.
const CALM_GRASS = new THREE.Color(0.86, 0.72, 0.8)
function lawnTexture(contrast = 1): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = `rgb(${LAWN_GRAY},${LAWN_GRAY},${LAWN_GRAY})`
  ctx.fillRect(0, 0, size, size)
  let seed = 12345
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  ctx.lineCap = 'round'
  for (let i = 0; i < 14000; i++) {
    const x = rand() * size
    const y = rand() * size
    const length = 4 + rand() * 7
    const lean = (rand() - 0.5) * 5
    const v = LAWN_GRAY + ((rand() < 0.6 ? 150 + rand() * 50 : 245 + rand() * 10) - LAWN_GRAY) * contrast
    ctx.strokeStyle = `rgb(${v},${v},${v})`
    ctx.lineWidth = 1 + rand() * 1.2
    // A blade near an edge is drawn again across it, so the texture repeats seamlessly.
    for (const dx of x < 12 ? [0, size] : x > size - 12 ? [0, -size] : [0]) {
      for (const dy of y < 12 ? [0, size] : [0]) {
        ctx.beginPath()
        ctx.moveTo(x + dx, y + dy)
        ctx.lineTo(x + dx + lean, y + dy - length)
        ctx.stroke()
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

// Mown stripes: every other row of tiles a shade lighter.
const STRIPE = 0.045

// Where the town's land meets land it doesn't own, its grass fades out over
// this much of a tile instead of stopping at a hard edge.
const EDGE_FADE = 0.45

// The snow's texture: soft drifts, a shade bluer in their hollows, and a
// scatter of tiny bright crystals, so a snowy field isn't one flat white.
// Drawn once on a canvas; each shape near an edge is drawn again across it,
// so the texture repeats without seams. One copy covers SNOW_REPEAT tiles.
const SNOW_REPEAT = 8
function snowTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  let seed = 777
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // Draw something at (x, y), and again wherever it crosses an edge.
  const wrapped = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (x + dx > -reach && x + dx < size + reach && y + dy > -reach && y + dy < size + reach) draw(x + dx, y + dy)
      }
    }
  }
  // Drifts: wide, faint blue-gray hollows, each with a lit rim on one side.
  for (let i = 0; i < 70; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 30 + rand() * 70
    wrapped(x, y, r, (cx, cy) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
      g.addColorStop(0, 'rgba(190,206,230,0.22)')
      g.addColorStop(1, 'rgba(190,206,230,0)')
      ctx.fillStyle = g
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
    })
  }
  // Crystals: single bright pixels and a few slightly blue ones.
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rand() * size)
    const y = Math.floor(rand() * size)
    ctx.fillStyle = rand() < 0.7 ? 'rgba(255,255,255,1)' : 'rgba(205,220,245,0.9)'
    ctx.fillRect(x, y, 1 + Math.floor(rand() * 2), 1)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(260 / SNOW_REPEAT, 260 / SNOW_REPEAT)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export class LandView {
  // Called when a "for sale" sign is clicked.
  onLotClick?: (lot: Lot) => void

  private scene: THREE.Scene
  private city: City
  private owned: THREE.Mesh | null = null
  private edge: THREE.Mesh | null = null
  private grid: THREE.LineSegments | null = null
  private signs = new Map<string, CSS2DObject>()
  // The time the sea's waves and the foam are drawn at (coast.ts).
  private waves: WaveClock = { value: 0 }
  // A tint for the foam, which isn't lit, and the sea: dimmer at night
  // (timeOfDay.ts's unlit), or they'd glow against the dark land.
  readonly unlitTint = new THREE.Color('#ffffff')
  private gridVisible = true
  private gridStrong = false
  private gridZoom = 1 // the camera's zoom, for fading the grid (gridOpacity)
  // With reduced motion the sea holds still.
  calmSea = false

  private showSigns: boolean
  private scenery: Scenery
  private snowSheet: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null
  // Tufts, flowers and mushrooms on the town's empty grass.
  private lawn: Scenery
  // The season's grass color, and how wet the grass is (setWet).
  private grassColor = new THREE.Color(255 / LAWN_GRAY, 255 / LAWN_GRAY, 255 / LAWN_GRAY)
  private wetGrass = new THREE.Color()
  private wet = 0
  private lawnTimer = 0
  private lawnMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: lawnTexture(),
    // Brighter than white, so the texture's gray comes out as the grass's own green.
    color: new THREE.Color(255 / LAWN_GRAY, 255 / LAWN_GRAY, 255 / LAWN_GRAY),
  })
  // The fade at the land's edge: the lawn, see-through by vertex.
  private edgeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.lawnMaterial.map, color: this.lawnMaterial.color.clone(), transparent: true, depthWrite: false })
  // The countryside: the same blades, fainter, colored by vertex (FIELD).
  private worldMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, map: lawnTexture(0.55), color: this.lawnMaterial.color.clone() })
  private season = -1

  // showSigns: false for a neighbor's town, where there's nothing for you to buy.
  constructor(scene: THREE.Scene, city: City, { showSigns = true } = {}) {
    this.scene = scene
    this.city = city
    this.showSigns = showSigns

    // The whole world, under everything.
    const world = new THREE.Mesh(this.createField(), this.worldMaterial)
    world.receiveShadow = true
    scene.add(world)
    // The land beyond the world's edge, under the mountains and out into the
    // haze: colored and textured the same way (its woods and meadows carry
    // on), so there's no seam where the world ends. A hair lower, so inside
    // the edge the world's own ground covers it. Two tiles per square: far
    // away, a coarser sheet looks the same.
    const beyond = new THREE.Mesh(this.createField(260, 130).translate(0, -0.02, 0), this.worldMaterial)
    beyond.receiveShadow = true
    scene.add(beyond)
    this.scenery = new Scenery(scene)
    this.lawn = new Scenery(scene, { lawn: true })
    scene.add(createSea(this.waves, this.unlitTint), createBeach(), createFoam(this.waves, this.unlitTint), this.createRiver(RIVER_HALF_WIDTH + 0.4, COLORS.bank, 0.009), this.createRiver(RIVER_HALF_WIDTH + 0.1, COLORS.river, 0.013))

    city.onChange((event) => {
      if (event.kind === 'land') this.rebuild()
      // The price shown on every sign goes up after each purchase, and
      // whether you can afford it changes with coins.
      if (event.kind === 'coins') this.refreshSigns()
      if (['added', 'removed', 'moved', 'stored', 'restored'].includes(event.kind)) this.rebuildLawn()
    })
    this.rebuild()
  }

  private rebuild() {
    for (const obj of [this.owned, this.grid, this.edge]) {
      if (!obj) continue
      obj.removeFromParent()
      obj.geometry.dispose()
    }

    // Owned land: one merged mesh of grass squares, just above the world
    // plane, each tile colored by vertex colors in one of two greens.
    const squares: THREE.BufferGeometry[] = []
    const lines: number[] = []
    const [base, sunny, shady] = COLORS.owned.map((c) => new THREE.Color(c))
    const shadeAt = (x: number, z: number) => {
      const n = grassNoise(x, z)
      return n > 0.5 ? base.clone().lerp(sunny, (n - 0.5) * 2) : base.clone().lerp(shady, (0.5 - n) * 2)
    }
    for (const { lot } of this.city.ownedLots()) {
      const center = footprintCenter(lotCorner(lot), LOT_FOOTPRINT)
      // Grass up to the shore (the sea covers the rest).
      for (let i = 0; i < LOT_SIZE; i++) {
        for (let j = 0; j < LOT_SIZE; j++) {
          const tile = { x: lotCorner(lot).x + i, z: lotCorner(lot).z + j }
          if (tile.z >= coastZ(tile.x)) continue
          const c = tileToWorld(tile)
          const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(c.x, 0.005, c.z)
          // Each corner takes the grass color at its spot, so colors blend smoothly across tiles.
          // And the lawn texture runs on across tiles, by where each corner is in the world.
          const pos = square.getAttribute('position')
          const colors: number[] = []
          const uvs: number[] = []
          const stripe = tile.x % 2 === 0 ? 1 + STRIPE : 1 - STRIPE
          for (let v = 0; v < pos.count; v++) {
            colors.push(...shadeAt(pos.getX(v), pos.getZ(v)).multiplyScalar(stripe).toArray())
            uvs.push(pos.getX(v) / LAWN_REPEAT, pos.getZ(v) / LAWN_REPEAT)
          }
          square.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
          square.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
          squares.push(square)
        }
      }
      // Tile grid lines for this lot, as pairs of points.
      const x0 = center.x - LOT_SIZE / 2
      const z0 = center.z - LOT_SIZE / 2
      for (let i = 0; i <= LOT_SIZE; i++) {
        lines.push(x0 + i, 0.01, z0, x0 + i, 0.01, z0 + LOT_SIZE)
        lines.push(x0, 0.01, z0 + i, x0 + LOT_SIZE, 0.01, z0 + i)
      }
    }
    this.owned = new THREE.Mesh(mergeGeometries(squares), this.lawnMaterial)
    this.owned.receiveShadow = true
    for (const g of squares) g.dispose()
    this.edge = this.createEdge(shadeAt)
    this.edge.receiveShadow = true
    this.scene.add(this.edge)
    const lineGeometry = new THREE.BufferGeometry()
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
    // Faint white lines: there to build by, not to look at.
    this.grid = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: COLORS.grid, transparent: true, opacity: gridOpacity(this.gridStrong, this.gridZoom) }))
    this.grid.visible = this.gridVisible
    this.scene.add(this.owned, this.grid)
    // Scenery everywhere that isn't the town's, the sea or the beach.
    // Past the east edge, the coast carries on as it was at the edge (as the
    // sea is drawn), and nothing grows on the peaks of the range there.
    this.scenery.rebuild((t) => {
      const coast = coastZ(Math.min(t.x, GRID_SIZE - 1))
      return !this.city.ownsTile(t) && t.z < coast - 2 && !isRock(t) && !underEastRange(t) && riverDistance(t.x + 0.5, t.z + 0.5) > RIVER_HALF_WIDTH + 0.6
    })
    this.rebuildLawn()

    // A sign on every lot that could be bought next.
    for (const sign of this.signs.values()) sign.removeFromParent()
    this.signs.clear()
    for (let x = 0; x < LOTS_PER_SIDE; x++) {
      for (let z = 0; z < LOTS_PER_SIDE; z++) {
        const lot = { x, z }
        if (this.showSigns && this.city.canBuyLot(lot)) this.addSign(lot)
      }
    }
    this.refreshSigns()
  }

  // The countryside under everything: a sheet with a point at every tile
  // corner, each colored by the woods and meadows there, with grass blades
  // running across it like the lawn's.
  // size: how wide it is (world units, centered on the world's middle);
  // cells: how many squares across.
  private createField(size = GRID_SIZE, cells = GRID_SIZE): THREE.BufferGeometry {
    const geometry = new THREE.PlaneGeometry(size, size, cells, cells).rotateX(-Math.PI / 2)
    const pos = geometry.getAttribute('position')
    const colors: number[] = []
    const uvs: number[] = []
    const ease = (from: number, to: number, v: number) => THREE.MathUtils.smoothstep(v, from, to)
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v)
      const z = pos.getZ(v)
      // In tiles, from the world's corner, as scenery.ts measures them.
      const tx = x + GRID_SIZE / 2
      const tz = z + GRID_SIZE / 2
      const color = FIELD.grass
        .clone()
        .lerp(FIELD.woods, ease(0.45, 0.8, woodland(tx, tz)) * 0.8)
        .lerp(FIELD.meadow, ease(0.55, 0.85, meadow(tx, tz)) * 0.7)
        .multiplyScalar(0.97 + 0.06 * grassNoise(x, z))
      colors.push(...color.toArray())
      uvs.push(x / LAWN_REPEAT, z / LAWN_REPEAT)
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    return geometry
  }

  // The soft edge of the town's land: a strip along every side that faces
  // land it doesn't own, from its grass to clear, and a quarter-square at each
  // outside corner so the strips meet.
  private createEdge(shadeAt: (x: number, z: number) => THREE.Color): THREE.Mesh {
    const positions: number[] = []
    const colors: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    const open = (t: { x: number; z: number }) => inBounds(t) && !this.city.ownsTile(t) && !isWater(t) && t.z < coastZ(t.x)
    // A four-cornered patch, each corner with its own opacity.
    const quad = (corners: [number, number, number][]) => {
      const first = positions.length / 3
      for (const [x, z, alpha] of corners) {
        positions.push(x, 0.004, z)
        colors.push(...shadeAt(x, z).toArray(), alpha)
        uvs.push(x / LAWN_REPEAT, z / LAWN_REPEAT)
      }
      // Wound to face up whichever way the corners go round.
      const [a, b, c] = corners
      const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0
      indices.push(...(up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => first + i))
    }
    const f = EDGE_FADE
    for (const { lot } of this.city.ownedLots()) {
      const corner = lotCorner(lot)
      for (let i = 0; i < LOT_SIZE; i++) {
        for (let j = 0; j < LOT_SIZE; j++) {
          const tile = { x: corner.x + i, z: corner.z + j }
          if (tile.z >= coastZ(tile.x)) continue
          const c = tileToWorld(tile)
          const [x0, x1, z0, z1] = [c.x - 0.5, c.x + 0.5, c.z - 0.5, c.z + 0.5]
          const w = open({ x: tile.x - 1, z: tile.z })
          const e = open({ x: tile.x + 1, z: tile.z })
          const nn = open({ x: tile.x, z: tile.z - 1 })
          const s = open({ x: tile.x, z: tile.z + 1 })
          if (w) quad([[x0, z0, 1], [x0, z1, 1], [x0 - f, z1, 0], [x0 - f, z0, 0]])
          if (e) quad([[x1, z0, 1], [x1, z1, 1], [x1 + f, z1, 0], [x1 + f, z0, 0]])
          if (nn) quad([[x0, z0, 1], [x1, z0, 1], [x1, z0 - f, 0], [x0, z0 - f, 0]])
          if (s) quad([[x0, z1, 1], [x1, z1, 1], [x1, z1 + f, 0], [x0, z1 + f, 0]])
          if (w && nn) quad([[x0, z0, 1], [x0, z0 - f, 0], [x0 - f, z0 - f, 0], [x0 - f, z0, 0]])
          if (e && nn) quad([[x1, z0, 1], [x1, z0 - f, 0], [x1 + f, z0 - f, 0], [x1 + f, z0, 0]])
          if (w && s) quad([[x0, z1, 1], [x0, z1 + f, 0], [x0 - f, z1 + f, 0], [x0 - f, z1, 0]])
          if (e && s) quad([[x1, z1, 1], [x1, z1 + f, 0], [x1 + f, z1 + f, 0], [x1 + f, z1, 0]])
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return new THREE.Mesh(geometry, this.edgeMaterial)
  }

  // The season's tint on the grass, owned and not, and the leaves in fall
  // (month: 0 to 12 through the year, with fractions; seasons.ts's
  // yearPosition). Cheap: just the materials' colors and one shader value.
  setSeason(month: number) {
    const key = Math.round(month * 20)
    if (key === this.season) return
    this.season = key
    const tint = new THREE.Color(...grassTint(month))
    this.grassColor.copy(tint).multiplyScalar(255 / LAWN_GRAY)
    this.paintGrass()
    this.scenery.setFall(leafTurn(month))
  }

  // Rain soaks the grass: wet grass is a deeper, darker green (0 = dry, 1 = soaked).
  setWet(amount: number) {
    if (amount === this.wet) return // (just a few color copies otherwise: cheap)
    this.wet = amount
    this.paintGrass()
  }

  // The grass color: the season's, darkened by the rain.
  private paintGrass() {
    const lawn = this.wetGrass.copy(this.grassColor).multiply(CALM_GRASS).multiplyScalar(1 - 0.18 * this.wet)
    this.lawnMaterial.color.copy(lawn)
    this.edgeMaterial.color.copy(lawn)
    this.worldMaterial.color.copy(lawn)
  }

  // The lawn's tufts and flowers, on owned tiles with nothing built. Building
  // (a road drawn tile by tile) can change many tiles quickly, so it waits a
  // moment and redoes them all once.
  private rebuildLawn() {
    window.clearTimeout(this.lawnTimer)
    this.lawnTimer = window.setTimeout(() => {
      this.lawn.rebuild(
        (t) =>
          this.city.ownsTile(t) &&
          !this.city.buildingAt(t) &&
          t.z < coastZ(t.x) - 2 &&
          !isRock(t) &&
          riverDistance(t.x + 0.5, t.z + 0.5) > RIVER_HALF_WIDTH + 0.6,
        // In town: a building or road within two tiles.
        (t) => {
          for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (this.city.buildingAt({ x: t.x + dx, z: t.z + dz })) return true
          return false
        },
      )
    }, 150)
  }

  // Snow mode: a blanket of snow over the land (roads, farm fields and the
  // sea stand above it, so they stay clear), and white trees.
  setSnow(amount: number) {
    if (!this.snowSheet) {
      this.snowSheet = new THREE.Mesh(
        new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#f4f8fb', map: snowTexture(), roughness: 0.9, transparent: true, opacity: 0, depthWrite: false }),
      )
      this.snowSheet.position.y = 0.008
      this.snowSheet.receiveShadow = true
      this.scene.add(this.snowSheet)
    }
    this.snowSheet.material.opacity = amount * 0.92
    this.snowSheet.visible = amount > 0.01
    this.scenery.setSnow(amount)
    this.lawn.setSnow(amount)
  }

  // Trees in the countryside sway in the breeze.
  sway(seconds: number) {
    this.scenery.sway(seconds)
  }

  // strong: clearer lines, while building.
  setGridVisible(visible: boolean, strong = false) {
    this.gridVisible = visible
    this.gridStrong = strong
    if (!this.grid) return
    this.grid.visible = visible
    ;(this.grid.material as THREE.LineBasicMaterial).opacity = gridOpacity(strong, this.gridZoom)
  }

  // Every frame: the camera's zoom, so the grid fades as the view zooms out.
  setGridZoom(zoom: number) {
    if (zoom === this.gridZoom) return
    this.gridZoom = zoom
    if (this.grid) (this.grid.material as THREE.LineBasicMaterial).opacity = gridOpacity(this.gridStrong, zoom)
  }

  // Called every frame: the sea's swell and the foam move on (the graphics
  // card does the moving, in coast.ts's shaders; this just tells them the time).
  update(seconds: number) {
    this.waves.value = this.calmSea ? 0 : seconds
  }

  // The river (or its banks, a little wider): a ribbon along its line, flat
  // on the ground at height y. It runs on under the sea at the coast.
  private createRiver(halfWidth: number, color: string, y: number) {
    const points: THREE.Vector2[] = []
    for (let i = 0; i + 1 < RIVER.length; i++) {
      const [ax, az] = RIVER[i]
      const [bx, bz] = RIVER[i + 1]
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25)
      for (let k = 0; k < steps; k++) points.push(new THREE.Vector2(ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps))
    }
    points.push(new THREE.Vector2(...RIVER[RIVER.length - 1]))
    const half = GRID_SIZE / 2
    const positions: number[] = []
    const indices: number[] = []
    points.forEach((p, i) => {
      // Square across the average direction here, so the bends stay smooth.
      const along = points[Math.min(points.length - 1, i + 2)].clone().sub(points[Math.max(0, i - 2)]).normalize()
      for (const side of [-1, 1]) positions.push(p.x - half - along.y * halfWidth * side, y, p.y - half + along.x * halfWidth * side)
      if (i > 0) {
        const a = (i - 1) * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.4, side: THREE.DoubleSide }))
    mesh.receiveShadow = true
    return mesh
  }

  // A sign: a tag, and the price beside it (hidden when zoomed out, by the
  // .labels.far style, so a zoomed-out view shows just the small tags).
  private addSign(lot: Lot) {
    const el = document.createElement('button')
    el.className = 'land-sign'
    el.title = 'Land for sale'
    const tag = icon('tag')
    const price = document.createElement('span')
    price.className = 'land-sign-price'
    el.append(tag, price)
    el.addEventListener('click', () => this.onLotClick?.(lot))
    const sign = new CSS2DObject(el)
    sign.center.set(0.5, 1)
    sign.position.copy(footprintCenter(lotCorner(lot), LOT_FOOTPRINT)).setY(0.3)
    this.signs.set(lotKey(lot), sign)
    this.scene.add(sign)
  }

  private refreshSigns() {
    const price = this.city.nextLotPrice
    for (const sign of this.signs.values()) {
      // Redrawn only when the price changes (this runs whenever coins change).
      setText(sign.element.querySelector('.land-sign-price')!, `🪙 ${price.toLocaleString()}`)
      // Read out in full by screen readers, which don't see the tag's picture.
      sign.element.setAttribute('aria-label', `Land for sale: ${price.toLocaleString()} coins`)
      sign.element.classList.toggle('unaffordable', this.city.coins < price)
    }
  }
}
