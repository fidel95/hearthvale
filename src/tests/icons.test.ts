import { describe, expect, it } from 'vitest'
import { ATLAS, ATLAS_CELLS } from '../art/atlas'
import { EMOJI_ICONS, ICON_MARKUP } from '../ui/icons'

// The game's pictures: every emoji in its words is shown as one of them, and
// every one of them is really in the big picture they're cut from.

// Every one of the game's own source files, with its text. The Design Studio is
// a developer's tool, not part of the game, and icons.ts is the list itself.
const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.json', '/index.html', '!/src/**/*.test.ts', '!/src/studio/**', '!/src/ui/icons.ts', '!/src/art/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

// Emoji that stay as the device draws them, and why.
const PLAIN: Record<string, string> = {
  '↙': 'an arrow in a sentence, not a picture',
  '🚏': 'a heading in the Design Studio (designParts.ts)',
  '🔷': 'a heading in the Design Studio',
  '⛲': 'a heading in the Design Studio',
  '😟': 'the "could not start" page, which must work when the game cannot',
}

// Emoji-like characters, each with the ones joined to it (🧑‍🌾 is three).
const EMOJI = /\p{Extended_Pictographic}(?:\u{FE0F}|\u{200D}\p{Extended_Pictographic})*/gu

describe('the pictures', () => {
  it('cover every emoji in the game', () => {
    const missing: string[] = []
    for (const [path, source] of Object.entries(sources)) {
      for (const [found] of source.matchAll(EMOJI)) {
        const emoji = found.replace(/\u{FE0F}/gu, '')
        if (!EMOJI_ICONS[emoji] && !PLAIN[emoji]) missing.push(`${emoji} in ${path}`)
      }
    }
    expect([...new Set(missing)]).toEqual([])
  })

  it('are all inside the atlas, each in a square of its own', () => {
    const cells = Object.entries(ATLAS_CELLS)
    for (const [name, [column, row]] of cells) {
      expect(column * ATLAS.step + ATLAS.cell, name).toBeLessThanOrEqual(ATLAS.width)
      expect(row * ATLAS.step + ATLAS.cell, name).toBeLessThanOrEqual(ATLAS.height)
    }
    expect(new Set(cells.map(([, cell]) => cell.join())).size).toBe(cells.length)
  })

  it('exist for every emoji in the list', () => {
    for (const [emoji, [name, label]] of Object.entries(EMOJI_ICONS)) {
      expect(ICON_MARKUP[name], emoji).toContain('<image href=')
      expect(label.length, emoji).toBeGreaterThan(0)
    }
  })
})
