// The toy palette's rule, in one place. The game's older drawings (rides, the
// harbor, the mine, the airport...) were painted in bright, hard colors. Each
// of their colors passes through toyColor(), which nudges it toward the soft,
// warm look of the newer models, so you don't have to repaint them one by one.
//
// It works on a color as hue, saturation and lightness ("HSL"):
//   hue         where it sits on the color wheel, 0–360 (0 red, 120 green, 240 blue)
//   saturation  how vivid it is, 0 (gray) to 1
//   lightness   how bright it is, 0 (black) to 1 (white)

// '#rrggbb' in, '#rrggbb' out. Anything else comes back untouched.
export function toyColor(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  // How far the color is from gray (0 for a pure gray).
  const chroma = max - min

  let l = (max + min) / 2
  let s = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (chroma > 0) {
    if (max === r) h = ((g - b) / chroma + 6) % 6
    else if (max === g) h = (b - r) / chroma + 2
    else h = (r - g) / chroma + 4
    h *= 60
  }

  // 1. Calm vivid colors. Golden yellows keep more of their punch.
  if (s > 0.45) s = 0.45 + (s - 0.45) * (h >= 38 && h <= 65 ? 0.75 : 0.4)
  // 2. Blues and purples step back further, so they don't shout.
  if (h > 200 && h < 300) s *= 0.75
  else if (h >= 140 && h <= 200) s *= 0.85 // teals and water, a little
  // 3. Greens lean toward a sunny sage and get a bit lighter.
  if (h > 75 && h < 140) {
    const deep = l < 0.45 // leaves and hedges, as opposed to lawns
    h += (95 - h) * 0.7
    s = Math.min(s, deep ? 0.37 : 0.46) // deep greens stay quiet
    l += Math.max(0, 0.66 - l) * (deep ? 0.15 : 0.3) // lawns come up fresh and light
  }
  // 4. No near-black: the darkest shades are lifted.
  if (l < 0.3) l = 0.3 - (0.3 - l) * 0.5
  // 5. Cold blue-grays become warm grays.
  if (chroma < 0.08 && h > 180) {
    h = 35
    s = 0.07
    l += (1 - l) * 0.08
  }

  // Back to red, green and blue.
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const sector = Math.floor(h / 60) % 6
  const rgb = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][sector]
  return '#' + rgb.map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')
}
