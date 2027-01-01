// The toy look for shapes the game draws itself: boxes get fat rounded edges,
// like the cartoon models.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// The base a big building site stands on: a slab w (x) × h (y) × d (z) with
// its corners rounded as you look down on it and its top and bottom edges
// shaved soft, like the painted wooden tray under a toy set. Centered on the
// middle, like THREE.BoxGeometry, so it goes wherever a box would.
export function plateGeometry(w: number, h: number, d: number, radius = 0.14): THREE.BufferGeometry {
  // How much of the top and bottom edges is shaved off.
  const soft = Math.min(0.012, h / 3)
  // The outline is drawn that much smaller, because shaving (three.js calls it
  // a bevel) pushes the sides back out by the same amount.
  const x = w / 2 - soft
  const y = d / 2 - soft
  const r = Math.max(0.005, Math.min(radius, w / 3, d / 3) - soft)
  const outline = new THREE.Shape()
  outline.moveTo(-x + r, -y)
  outline.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
  outline.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
  outline.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r)
  outline.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
  const slab = new THREE.ExtrudeGeometry(outline, { depth: h - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelSegments: 1, curveSegments: 5 })
  // Drawn facing the front, so tip it flat; then center it like a box.
  slab.rotateX(-Math.PI / 2)
  slab.translate(0, -h / 2 + soft, 0)
  return slab
}

// Returns a rounded copy of a plain box (freeing the old one), or the shape
// itself if it's something else, too thin to show an edge, or already turned
// or moved (rounding would lose that).
export function toyShape(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometry.type !== 'BoxGeometry') return geometry
  const { width, height, depth } = (geometry as THREE.BoxGeometry).parameters
  const thinnest = Math.min(width, height, depth)
  if (thinnest < 0.06) return geometry
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-4
  if (!same(max.x, width / 2) || !same(max.y, height / 2) || !same(max.z, depth / 2) || !same(min.x, -width / 2)) return geometry
  geometry.dispose()
  return new RoundedBoxGeometry(width, height, depth, 2, Math.min(thinnest * 0.25, 0.06))
}

// A site's base for the shapes drawn part by part: its surface color, h tall,
// inside a stone rim a step lower (the same look as Kit.plate in kit.ts).
// `add` is the drawing's own helper, which puts a part's bottom at y.
export function addPlate(add: (geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => unknown, w: number, d: number, color: string, h: number) {
  add(plateGeometry(w, h - 0.009, d), '#c9c2b2', 0, 0, 0)
  add(plateGeometry(w - 0.09, h, d - 0.09, 0.11), color, 0, 0, 0)
}

// A soft lumpy heap (coal, rubble, spoil): a dome r wide and about h tall,
// standing on its flat bottom.
export function heapGeometry(r: number, h: number): THREE.BufferGeometry {
  const heap = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  // The lumps: every point pushed out or in a little, by where it is.
  const points = heap.getAttribute('position')
  const at = new THREE.Vector3()
  for (let i = 0; i < points.count; i++) {
    at.fromBufferAttribute(points, i)
    const a = at.x / r
    const b = at.z / r
    at.multiplyScalar(1 + 0.07 * Math.sin(a * 4.5 + 1) * Math.sin(b * 4 + 2) + 0.035 * Math.sin((a - b) * 6))
    points.setXYZ(i, at.x, Math.max(0, at.y), at.z)
  }
  heap.scale(1, h / r, 1)
  heap.computeVertexNormals() // so the light follows the lumps
  return heap
}
