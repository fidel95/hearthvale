import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { foldFor, foldObject, foldY, foldedFloors, windowRows } from './floors'
import type { WindowRect } from './windowFinder'

const win = (y0: number, y1: number): WindowRect => ({ face: '+z', plane: 0.5, a0: 0, a1: 0.2, y0, y1 })
// The Bakery's windows: shop windows on the ground floor (two pieces), two floors above.
const bakery = [win(0.04, 0.46), win(0.11, 0.46), win(1.02, 1.21), win(1.02, 1.2), win(1.76, 1.95)]

describe('Shops that grow a floor at a time', () => {
  it('finds one row of windows per floor', () => {
    expect(windowRows(bakery)).toEqual([[0.04, 0.46], [1.02, 1.21], [1.76, 1.95]])
  })

  it('folds two floors away at level 1, one at level 2, none at the top level', () => {
    const rows = windowRows(bakery)
    expect([1, 2, 3].map((level) => foldedFloors(rows, level))).toEqual([2, 1, 0])
    // A shop with one floor above its shop windows keeps it.
    expect(foldedFloors(windowRows([win(0.05, 0.41), win(0.91, 1.07)]), 1)).toBe(0)
  })

  it('folds from halfway up the wall below the first floor folded, a whole floor at a time', () => {
    const rows = windowRows(bakery)
    const one = foldFor(rows, 1)!
    expect(one.from).toBeCloseTo((1.21 + 1.76) / 2)
    expect(one.height).toBeCloseTo(0.74)
    const two = foldFor(rows, 2)!
    expect(two.from).toBeCloseTo((0.46 + 1.02) / 2)
    expect(two.height).toBeCloseTo(1.48)
    // Floors that aren't evenly spaced aren't folded.
    expect(foldFor(windowRows([win(0, 0.4), win(1, 1.2), win(1.5, 1.7), win(2.4, 2.6)]), 1)).toBeNull()
  })

  it('squashes the band flat and lowers everything above it', () => {
    const fold = { from: 1, height: 0.5 }
    expect(foldY(0.5, fold)).toBe(0.5)
    expect(foldY(1.2, fold)).toBe(1)
    expect(foldY(2, fold)).toBe(1.5)
    // A box from 0 to 2 tall ends up 1.5 tall; its copy is shared, the original untouched.
    const original = new THREE.BoxGeometry(1, 2, 1).translate(0, 1, 0)
    const a = new THREE.Mesh(original)
    const b = new THREE.Mesh(original)
    foldObject(a, fold)
    foldObject(b, fold)
    a.geometry.computeBoundingBox()
    expect(a.geometry.boundingBox!.max.y).toBeCloseTo(1.5)
    expect(b.geometry).toBe(a.geometry)
    original.computeBoundingBox()
    expect(original.boundingBox!.max.y).toBeCloseTo(2)
  })
})
