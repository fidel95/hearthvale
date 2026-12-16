import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { lightWindows, paletteOf, setWindowGlow } from './windowGlow'

describe('Window glow', () => {
  afterEach(() => setWindowGlow(0))

  it("knows which models are painted from which palette", () => {
    expect(paletteOf('/hearthvale/models/suburban/building-type-a.glb')).toBe('kenney')
    expect(paletteOf('/hearthvale/models/commercial/building-a.glb')).toBe('kenney')
    // The City Kit Industrial's palette has its swatches in another order.
    expect(paletteOf('/hearthvale/models/industrial/building-q.glb')).toBe('industrial')
    expect(paletteOf('/hearthvale/models/hearthvale/school.glb')).toBe('hearthvale')
    // Trees have no windows to light.
    expect(paletteOf('/hearthvale/models/forest/tree.glb')).toBeNull()
  })

  it('lights only the window swatch of a painted model', () => {
    const material = new THREE.MeshStandardMaterial()
    lightWindows(material, 'kenney')
    const mask = material.emissiveMap as THREE.DataTexture
    const pixel = (column: number, row: number) => mask.image.data![(row * 16 + column) * 4]
    expect(pixel(11, 1)).toBe(255) // the windows' pale blue swatch
    expect(pixel(7, 2)).toBe(0) // the walls
    expect(pixel(1, 1)).toBe(0) // the roofs
  })

  it('turns every lit window up and down together', () => {
    const house = new THREE.MeshStandardMaterial()
    const kitGlass = new THREE.MeshStandardMaterial()
    lightWindows(house, 'kenney')
    lightWindows(kitGlass, null)
    expect(house.emissive.getHex()).toBe(0) // by day: no glow
    setWindowGlow(1)
    expect(house.emissive.getHex()).not.toBe(0)
    expect(kitGlass.emissive.getHex()).toBe(house.emissive.getHex())
    setWindowGlow(0)
    expect(kitGlass.emissive.getHex()).toBe(0)
  })

  it('also lights a copy of a lit material (a home repainted in its own colors)', () => {
    const original = new THREE.MeshStandardMaterial()
    lightWindows(original, 'kenney')
    const copy = original.clone()
    lightWindows(copy, 'kenney')
    setWindowGlow(1)
    expect(copy.emissive.getHex()).not.toBe(0)
  })

  it('leaves alone anything that already glows its own way, like a sign', () => {
    const sign = new THREE.MeshStandardMaterial({ emissive: '#ff0000' })
    lightWindows(sign, null)
    setWindowGlow(1)
    expect(sign.emissive.getHexString()).toBe('ff0000')
  })
})
