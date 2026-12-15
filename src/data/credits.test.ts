import { describe, expect, it } from 'vitest'
import readme from '../../README.md?raw'
import { CREDITS } from '../ui/credits'

// Every model pack's License.txt, as plain text. import.meta.glob is Vite's way
// of loading many files at once: each key is a file's path (like
// '/public/models/farm/License.txt') and, with `?raw`, each value is its text.
const LICENSES = import.meta.glob<string>('/public/models/*/License.txt', { query: '?raw', import: 'default', eager: true })

// Every model file's path, only to learn which folders hold models. Without
// `eager` nothing is loaded: we just read the keys.
const MODEL_FILES = Object.keys(import.meta.glob('/public/models/*/*.{glb,gltf,fbx}'))

// Hearthvale's own models, made in Blender by the scripts in assets-src/blender:
// there's nobody else to credit.
const OUR_OWN = ['hearthvale']

// Packs licensed CC BY as a whole (not model by model), and the name the
// credits must carry for each.
const CC_BY_PACKS: Record<string, string> = { polyfork: 'Polyfork' }

// The folder a path sits in: '/public/models/farm/chicken.glb' → 'farm'.
const folderOf = (path: string) => path.split('/')[3]

// One CC BY model is written in its License.txt as two lines:
//   "Chicken" by jeremy, https://poly.pizza/m/1YE8U35HXsI
//   License: CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/)
const CC_BY_MODEL = /^\s*"([^"]+)" by .*\n\s*License: CC BY /gm

// The titles of every CC BY model named in any License.txt.
const ccByTitles = Object.values(LICENSES).flatMap((text) => [...text.matchAll(CC_BY_MODEL)].map((m) => m[1]))

// Only the README's Credits section counts, not a title mentioned elsewhere.
const start = readme.indexOf('## Credits')
const end = readme.indexOf('\n## ', start + 1)
const readmeCredits = readme.slice(start, end === -1 ? undefined : end)

describe('Credits', () => {
  it('every model pack has a License.txt in its folder', () => {
    const folders = [...new Set(MODEL_FILES.map(folderOf))].filter((f) => !OUR_OWN.includes(f))
    expect(folders.length).toBeGreaterThan(10)
    const missing = folders.filter((f) => !(`/public/models/${f}/License.txt` in LICENSES))
    expect(missing).toEqual([])
  })

  it('reads the CC BY models out of the License.txt files', () => {
    // A check on the check: if the pattern stopped matching, the tests below
    // would pass without testing anything.
    expect(ccByTitles).toEqual(expect.arrayContaining(['Jet', 'Chicken', 'Bulldozer', 'Dump truck']))
  })

  it('names every CC BY model, with a link, in the README', () => {
    const missing = ccByTitles.filter((title) => !readmeCredits.includes(`[${title}](`))
    expect(missing).toEqual([])
  })

  it('names every CC BY model in the credits inside the game', () => {
    const missing = ccByTitles.filter((title) => !CREDITS.includes(`"${title}"`))
    expect(missing).toEqual([])
  })

  it('knows how to credit every License.txt that mentions CC BY', () => {
    // A new CC BY pack written some other way must be added to CC_BY_PACKS
    // (or written model by model) before this passes.
    for (const [path, text] of Object.entries(LICENSES)) {
      if (!text.includes('CC BY')) continue
      const folder = folderOf(path)
      const understood = folder in CC_BY_PACKS || new RegExp(CC_BY_MODEL.source, 'm').test(text)
      expect(understood, path).toBe(true)
    }
    for (const name of Object.values(CC_BY_PACKS)) {
      expect(readmeCredits).toContain(name)
      expect(CREDITS).toContain(name)
    }
  })
})
