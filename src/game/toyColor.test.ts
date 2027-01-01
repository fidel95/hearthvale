import { describe, expect, it } from 'vitest'
import { STONE_GREY } from './modelPaints'
import { toyColor } from './toyColor'

// Red, green and blue of '#rrggbb', each 0–255.
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
// How far from gray a color is: the gap between its strongest and weakest part.
const vividness = (hex: string) => Math.max(...rgb(hex)) - Math.min(...rgb(hex))
const brightness = (hex: string) => (Math.max(...rgb(hex)) + Math.min(...rgb(hex))) / 2

describe('the toy palette rule (toyColor)', () => {
  it('calms vivid colors', () => {
    for (const color of ['#e63946', '#2f7fe0', '#ff5c8a', '#b46cf0']) expect(vividness(toyColor(color)), color).toBeLessThan(vividness(color))
  })

  it('lifts near-black and warms cold grays', () => {
    expect(brightness(toyColor('#101216'))).toBeGreaterThan(brightness('#101216'))
    const [red, , blue] = rgb(toyColor('#5a5e66'))
    expect(red).toBeGreaterThan(blue)
  })

  it('brings lawns up light, and leaves the one stone gray alone', () => {
    expect(brightness(toyColor('#5eb84d'))).toBeGreaterThan(brightness('#5eb84d'))
    expect(toyColor(STONE_GREY)).toBe(STONE_GREY)
  })

  it('always gives a real color back, and leaves anything else as it was', () => {
    for (let r = 0; r < 256; r += 51)
      for (let g = 0; g < 256; g += 51)
        for (let b = 0; b < 256; b += 51) {
          const color = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
          expect(toyColor(color), color).toMatch(/^#[0-9a-f]{6}$/)
        }
    for (const other of ['rose', '#fff', '']) expect(toyColor(other)).toBe(other)
  })
})
