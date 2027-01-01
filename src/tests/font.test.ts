import { describe, expect, it } from 'vitest'
import packageCss from '@fontsource-variable/gabarito/index.css?raw'
import fontCss from '../font.css?raw'

// The font ships one of Gabarito's files (src/font.css): the latin one.
// These tests make sure that's enough: every character the game's text uses
// that Gabarito has at all must be in that file, or it would show in a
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
// The package's own list of each file's characters (from its stylesheet):
// [file name, characters] for each.
const packageFaces = (packageCss.match(/@font-face\s*{[^}]*}/g) ?? []).map(
  (face) => [/gabarito-([a-z-]+)-wght/.exec(face)?.[1], ranges(/unicode-range:\s*([^;]+);/.exec(face)?.[1] ?? '')] as const,
)
// Every character Gabarito has, in any of its files.
const anyGabarito = packageFaces.flatMap(([, list]) => list)

// The game's own text: every file the game is built from (but its tests and
// the Design Studio, which isn't part of the build), and the page itself.
// `?raw` reads each as text; `eager` reads them all now.
const sources = {
  ...import.meta.glob(['/src/**/*.{ts,css,json}', '!/src/**/*.test.ts', '!/src/tests/**', '!/src/studio/**'], { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('/index.html', { query: '?raw', import: 'default', eager: true }),
} as Record<string, string>

// Characters left to the phone's own font on purpose: Gabarito draws them in a
// file we don't ship, and a few symbols aren't worth downloading it for. (The
// old font didn't have them either, so they look as they did. π is only in
// code comments.)
const FROM_THE_PHONE = ['→', '●', '○', 'π']

describe('the font', () => {
  it('declares only the latin file, with its own list of characters', () => {
    expect(faces).toHaveLength(1)
    expect(faces[0]).toContain("font-family: 'Gabarito Variable'")
    expect(faces[0]).toMatch(/url\('@fontsource-variable\/gabarito\/files\/gabarito-latin-wght-normal\.woff2'\)/)
    // The same characters the package says that file has (so the browser
    // never asks it for one it hasn't got).
    expect(shipped).toEqual(packageFaces.find(([name]) => name === 'latin')?.[1])
  })

  it("nothing imports the package's own CSS, which would declare every file", () => {
    const all = import.meta.glob(['/src/**/*.{ts,css}', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    // The package's name, then a quote: the whole package (every file).
    // Its files/ are fine.
    const wholePackage = /@fontsource-variable\/gabarito['"]|@fontsource-variable\/gabarito\/[a-z]+\.css/
    expect(Object.keys(all).filter((path) => wholePackage.test(all[path]))).toEqual([])
    // And the game's page and the Studio do use font.css.
    expect(all['/src/main.ts']).toContain("import './font.css'")
    expect(all['/src/studio/main.ts']).toContain("import '../font.css'")
  })

  it("has every character of the game's text that Gabarito can draw", () => {
    const missing = new Set<string>()
    let checked = 0
    for (const [path, text] of Object.entries(sources)) {
      for (const char of text) {
        const code = char.codePointAt(0)!
        // Characters Gabarito doesn't have anywhere (emoji, arrows) come from
        // the next font either way; dropping files can't change those.
        if (!covers(anyGabarito, code)) continue
        checked++
        if (FROM_THE_PHONE.includes(char)) continue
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
    // ő (latin-ext): Gabarito has it, but not in the shipped file.
    for (const letter of ['ő']) {
      const code = letter.codePointAt(0)!
      expect(covers(anyGabarito, code)).toBe(true)
      expect(covers(shipped, code)).toBe(false)
    }
    // The game's own special characters are in it: × · − … é ↑.
    for (const char of '×·−…é↑') expect(covers(shipped, char.codePointAt(0)!), char).toBe(true)
  })
})
