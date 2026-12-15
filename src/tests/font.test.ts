import { describe, expect, it } from 'vitest'
import subsets from '@fontsource-variable/fredoka/unicode.json'
import fontCss from '../font.css?raw'

// The font ships one of Fredoka's three files (src/font.css): the latin one.
// These tests make sure that's enough: every character the game's text uses
// that Fredoka has at all must be in that file, or it would show in a
// stand-in font.

// A unicode-range as number pairs: "U+0000-00FF, U+0131" → [[0, 255], [305, 305]].
// Each U+ number is a character's code, written in hexadecimal (base 16).
function ranges(unicodeRange: string): [number, number][] {
  return unicodeRange.split(',').map((part) => {
    const [from, to = from] = part.trim().replace('U+', '').split('-')
    return [parseInt(from, 16), parseInt(to, 16)]
  })
}
const covers = (list: [number, number][], code: number) => list.some(([from, to]) => code >= from && code <= to)

// What font.css declares.
const faces = fontCss.match(/@font-face\s*{[^}]*}/g) ?? []
const shipped = ranges(/unicode-range:\s*([^;]+);/.exec(faces[0] ?? '')?.[1] ?? '')
// Every character Fredoka has, in any of its files.
const anyFredoka = Object.values(subsets).flatMap(ranges)

// The game's own text: every file the game is built from (but its tests and
// the Design Studio, which isn't part of the build), and the page itself.
// `?raw` reads each as text; `eager` reads them all now.
const sources = {
  ...import.meta.glob(['/src/**/*.{ts,css,json}', '!/src/**/*.test.ts', '!/src/tests/**', '!/src/studio/**'], { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('/index.html', { query: '?raw', import: 'default', eager: true }),
} as Record<string, string>

describe('the font', () => {
  it('declares only the latin file, with its own list of characters', () => {
    expect(faces).toHaveLength(1)
    expect(faces[0]).toContain("font-family: 'Fredoka Variable'")
    expect(faces[0]).toMatch(/url\('@fontsource-variable\/fredoka\/files\/fredoka-latin-wght-normal\.woff2'\)/)
    // The same characters the package says that file has (so the browser
    // never asks it for one it hasn't got).
    expect(shipped).toEqual(ranges(subsets.latin))
  })

  it("nothing imports the package's own CSS, which would declare all three files", () => {
    const all = import.meta.glob(['/src/**/*.{ts,css}', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    // The package's name, then a quote: the whole package (all three files).
    // Its files/ and unicode.json are fine.
    const wholePackage = /@fontsource-variable\/fredoka['"]|@fontsource-variable\/fredoka\/[a-z]+\.css/
    expect(Object.keys(all).filter((path) => wholePackage.test(all[path]))).toEqual([])
    // And the game's page and the Studio do use font.css.
    expect(all['/src/main.ts']).toContain("import './font.css'")
    expect(all['/src/studio/main.ts']).toContain("import '../font.css'")
  })

  it("has every character of the game's text that Fredoka can draw", () => {
    const missing = new Set<string>()
    let checked = 0
    for (const [path, text] of Object.entries(sources)) {
      for (const char of text) {
        const code = char.codePointAt(0)!
        // Characters Fredoka doesn't have anywhere (emoji, arrows) come from
        // the next font either way; dropping files can't change those.
        if (!covers(anyFredoka, code)) continue
        checked++
        if (!covers(shipped, code)) missing.add(`${char} (U+${code.toString(16).toUpperCase()}) in ${path}`)
      }
    }
    // Empty: if not, a letter (from latin-ext or hebrew) has come into the
    // game's text. Reword it, or declare that file in font.css too.
    expect([...missing]).toEqual([])
    // It did read the game's text (the quests, the buildings, the page).
    expect(Object.keys(sources)).toEqual(expect.arrayContaining(['/index.html', '/src/data/quests.json', '/src/game/buildings.ts']))
    expect(checked).toBeGreaterThan(100_000)
  })

  it('would notice a letter only the other files have', () => {
    // ő (latin-ext) and א (hebrew): Fredoka has them, but not in the shipped file.
    for (const letter of ['ő', 'א']) {
      const code = letter.codePointAt(0)!
      expect(covers(anyFredoka, code)).toBe(true)
      expect(covers(shipped, code)).toBe(false)
    }
    // The game's own special characters are in it: × · − … é ↑.
    for (const char of '×·−…é↑') expect(covers(shipped, char.codePointAt(0)!), char).toBe(true)
  })
})
