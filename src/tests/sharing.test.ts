import { describe, expect, it } from 'vitest'
import { keepOffline } from '../../scripts/offlineFiles'
import { EMOJI_ICONS, ICON_MARKUP } from '../ui/icons'

// Icons and sharing: the favicon for browsers that can't draw SVG icons, the
// manifest's id and screenshots, the picture a shared link shows, and the
// emoji that older devices draw as empty boxes.

// The files' bytes: Vite hands each over as a data URL (?inline), whose
// base64 text turns back into bytes.
const pictures = import.meta.glob(['/public/favicon.ico', '/public/share/*.jpg'], { query: '?inline', import: 'default', eager: true }) as Record<string, string>
function file(path: string): Uint8Array {
  const url = pictures[`/${path}`]
  expect(url, path).toBeTruthy()
  return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
}
const texts = import.meta.glob(['/index.html', '/public/manifest.webmanifest'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const text = (path: string) => texts[`/${path}`]
// Two bytes as one number, big end first (JPEG) or little end first (.ico).
const big16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1]
const little16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8)

// A JPEG's size in pixels, read from its "start of frame" block (the one
// that describes the picture), without a library.
function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  expect(big16(bytes, 0)).toBe(0xffd8) // every JPEG starts so
  let at = 2
  while (at < bytes.length) {
    const marker = big16(bytes, at)
    const length = big16(bytes, at + 2)
    // Start-of-frame markers are C0 to CF, except C4, C8 and CC (other blocks).
    if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) {
      return { height: big16(bytes, at + 5), width: big16(bytes, at + 7) }
    }
    at += 2 + length
  }
  throw new Error('no size in this JPEG')
}

// Every one of the game's own source files (not tests), with its text.
const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.json', '/index.html', '!/src/**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

// Emoji added to Unicode in 2019 to 2021: phones and computers older than
// that draw an empty box for each.
const NEWER_EMOJI = ['🪙', '🫙', '🪵', '🪨', '🪑', '🪴', '🪣', '🪧', '🧊', '🪂', '🪸']

describe('newer emoji', () => {
  it('appear only where the game draws its own icon instead', () => {
    const leftovers: string[] = []
    for (const [path, source] of Object.entries(sources)) {
      for (const emoji of NEWER_EMOJI) if (source.includes(emoji) && !EMOJI_ICONS[emoji]) leftovers.push(`${emoji} in ${path}`)
    }
    expect(leftovers).toEqual([])
  })

  it('each have an icon, drawn on the 24-unit grid', () => {
    for (const emoji of ['🪙', '🫙', '🪵', '🪨', '🪣', '🪸']) {
      const [name] = EMOJI_ICONS[emoji]
      const markup = ICON_MARKUP[name]
      expect(markup, emoji).toMatch(/^\s*</)
      expect(markup).not.toContain('undefined') // (a missing ${...} piece)
      // Every number in it is on the grid, 0 to 24 (with a little room for outlines).
      // (Colors like #8f5208 aren't numbers on the grid: they're left out.)
      for (const n of markup.replace(/#[0-9a-f]{3,6}/gi, '').match(/-?\d*\.?\d+/g) ?? []) expect(Math.abs(Number(n)), `${name}: ${n}`).toBeLessThanOrEqual(25)
    }
  })
})

describe('icons and sharing', () => {
  const html = text('index.html')

  it('offers a favicon.ico before the SVG icon, for browsers without SVG icons', () => {
    const ico = html.indexOf('href="./favicon.ico"')
    const svg = html.indexOf('href="./icon.svg"')
    expect(ico).toBeGreaterThan(0)
    expect(ico).toBeLessThan(svg) // browsers that can draw SVG take the later SVG one
    // A real .ico, holding 16, 32 and 48 pixel pictures.
    const bytes = file('public/favicon.ico')
    expect(little16(bytes, 2)).toBe(1) // type 1: an icon
    const count = little16(bytes, 4)
    const sizes = Array.from({ length: count }, (_, i) => bytes[6 + i * 16])
    expect(sizes).toEqual([16, 32, 48])
  })

  it('gives the manifest an id and screenshots of the right sizes', () => {
    const manifest = JSON.parse(text('public/manifest.webmanifest'))
    expect(manifest.id).toBe('./') // the same as start_url, so existing installs stay the same app
    expect(manifest.start_url).toBe('./')
    const forms = manifest.screenshots.map((s: { form_factor: string }) => s.form_factor)
    expect(forms.sort()).toEqual(['narrow', 'wide'])
    for (const shot of manifest.screenshots) {
      const { width, height } = jpegSize(file(`public/${shot.src}`))
      expect(shot.sizes).toBe(`${width}x${height}`)
      expect(shot.type).toBe('image/jpeg')
      expect(shot.label.length).toBeGreaterThan(0)
      // Stores want the long side at most 2.3 times the short one.
      expect(Math.max(width, height) / Math.min(width, height)).toBeLessThanOrEqual(2.3)
      expect(shot.form_factor === 'wide' ? width > height : height > width).toBe(true)
    }
  })

  it('shows a 1200 × 630 picture when a link is shared', () => {
    const meta = (property: string) => html.match(new RegExp(`(?:property|name)="${property}" content="([^"]+)"`))?.[1]
    expect(meta('og:title')).toMatch(/Hearthvale/)
    expect(meta('og:description')).toBeTruthy()
    expect(meta('twitter:card')).toBe('summary_large_image')
    // Link previews need the picture's full address: the live game's.
    expect(meta('og:url')).toBe('https://fidel95.github.io/hearthvale/')
    expect(meta('og:image')).toBe(`${meta('og:url')}share/og-image.jpg`)
    expect(jpegSize(file('public/share/og-image.jpg'))).toEqual({ width: 1200, height: 630 })
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630'])
    expect(meta('og:image:alt')).toBeTruthy()
  })

  it("leaves the share pictures out of the offline copy (the game never shows them)", () => {
    expect(keepOffline('share/og-image.jpg')).toBe(false)
    expect(keepOffline('share/screenshot-wide.jpg')).toBe(false)
    // The game's own files stay, the icons included.
    for (const kept of ['index.html', 'assets/index-1.js', 'favicon.ico', 'icon.svg', 'manifest.webmanifest', 'models/kit/oak.glb']) expect(keepOffline(kept), kept).toBe(true)
  })
})
