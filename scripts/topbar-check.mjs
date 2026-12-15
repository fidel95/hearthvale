// The phone top bar check (docs/TESTING.md), run in a real browser:
//
//   npm run build && npx vite preview --port 4173
//   then run this with a Playwright runner that calls `run(page)`
//
// On a phone the top bar is meant to take two rows: the counters (coins,
// goods, people, energy, level) on the left, the round buttons on the right.
// It's easy to break by adding a button, so this measures it at common phone
// widths, with a new town's numbers and with a grown town's (fake ones
// written into the chips), and with the Admin tools button showing or not.
// It returns one line per width and throws if the bar is ever deeper than two
// rows (three on a 320px phone with millions of coins), or pokes off the screen.
export default async function run(page, url = 'http://localhost:4173/') {
  const report = []
  const problems = []
  for (const width of [320, 360, 375, 390, 414, 430]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(url)
    await page.waitForSelector('.topbar')
    await page.waitForTimeout(500)
    for (const [label, values] of [
      ['new town', null],
      ['grown town', ['9,876,543', '12,345', '4,321', '120', '42']],
    ]) {
      for (const admin of [false, true]) {
        const { rows, offScreen } = await page.evaluate(
          ({ values, admin }) => {
            document.querySelector('[aria-label="Admin tools"]').hidden = !admin
            if (values) {
              const chips = [...document.querySelectorAll('.topbar-stats > .chip')]
              chips.forEach((chip, i) => (chip.querySelector('.chip-value').textContent = values[i]))
            }
            const shown = [...document.querySelectorAll('.topbar .chip')].filter((e) => !e.hidden && e.offsetParent)
            // Chips on the same row share the same top edge.
            const rows = new Set(shown.map((e) => Math.round(e.getBoundingClientRect().top))).size
            const offScreen = shown.some((e) => e.getBoundingClientRect().right > innerWidth + 0.5)
            return { rows, offScreen }
          },
          { values, admin },
        )
        const allowed = width <= 320 && values ? 3 : 2
        const line = `${width}px, ${label}${admin ? ', Admin tools' : ''}: ${rows} rows${offScreen ? ', off the screen' : ''}`
        report.push(line)
        if (rows > allowed || offScreen) problems.push(line)
      }
    }
  }
  if (problems.length) throw new Error(`The top bar is too deep:\n${problems.join('\n')}`)
  return report
}
