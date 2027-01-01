// Saves the cartoon models as game files (<id>.glb): the buildings, and the
// vehicles, animals, boats, trains, trees and building-site machines.
//
// The models are drawn by code (kit.js, catalog.js) that only runs inside a
// browser. So this script opens each model page in a hidden browser, asks the
// page for its models as .glb bytes, and writes them to disk.
//
//   1. npm run dev                 (leave it running in another terminal)
//   2. node assets-src/cartoon/export.cjs http://localhost:5173 public/models/cartoon
//   3. npm run compress-models     (makes the files smaller to download)
//
// It needs Playwright, a browser-driving library the game itself doesn't use.
// If it isn't installed here, point PLAYWRIGHT_FROM at the package.json of any
// folder that has it.
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const load = process.env.PLAYWRIGHT_FROM ? createRequire(process.env.PLAYWRIGHT_FROM) : require
const { chromium } = load('playwright')

const base = process.argv[2] || 'http://localhost:5173'
const out = path.resolve(process.argv[3] || 'public/models/cartoon')
// The list of files the game ships: we only write models it already uses.
const shipped = new Set(fs.readdirSync(path.join(__dirname, '../../public/models/cartoon')))

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('page error:', e.message))
  const save = (name, base64) => fs.writeFileSync(path.join(out, name), Buffer.from(base64, 'base64'))
  let count = 0
  const skipped = []

  // sheet.html draws every catalog model at once: one file per id.
  await page.goto(`${base}/assets-src/cartoon/sheet.html`)
  await page.waitForFunction(() => window.ids && window.exportModel, null, { timeout: 180000 })
  for (const id of await page.evaluate(() => window.ids)) {
    if (!shipped.has(`${id}.glb`)) {
      skipped.push(id)
      continue
    }
    save(`${id}.glb`, await page.evaluate((i) => window.exportModel(i), id))
    count++
  }

  // The countryside's trees and bushes go in the folder beside these.
  const wild = path.join(out, '../wild')
  fs.mkdirSync(wild, { recursive: true })
  await page.goto(`${base}/assets-src/cartoon/wild.html`)
  await page.waitForFunction(() => window.ids && window.exportModel, null, { timeout: 180000 })
  for (const id of await page.evaluate(() => window.ids)) {
    save(path.join('../wild', `${id}.glb`), await page.evaluate((i) => window.exportModel(i), id))
    count++
  }

  // The barn and the tall tower each have a page of their own.
  for (const [html, name] of [['barn.html', 'barn.glb'], ['tower.html', 'high-rise.glb']]) {
    await page.goto(`${base}/assets-src/cartoon/${html}`)
    await page.waitForFunction(() => document.body.dataset.ready && window.exportModel, null, { timeout: 180000 })
    save(name, await page.evaluate(() => window.exportModel()))
    count++
  }

  // Everything else the kit draws: animals, cars, semis, the refinery, boats,
  // trains, planes, trees and building-site machines. These go in the other
  // folders of public/models. Most pages name each one by its path there
  // ('trains/train-locomotive-a'); the animal and car pages use bare names.
  for (const [html, folder] of [['animals', 'animals'], ['cars', 'cars'], ['heavy', ''], ['refinery', ''], ['things', '']]) {
    await page.goto(`${base}/assets-src/cartoon/${html}.html`)
    await page.waitForFunction(() => window.ids && window.exportModel, null, { timeout: 180000 })
    for (const id of await page.evaluate(() => window.ids)) {
      const file = path.join(folder, `${id}.glb`)
      if (!fs.existsSync(path.join(__dirname, '../../public/models', file))) {
        skipped.push(id)
        continue
      }
      fs.mkdirSync(path.dirname(path.join(out, '..', file)), { recursive: true })
      save(path.join('..', file), await page.evaluate((i) => window.exportModel(i), id))
      count++
    }
  }

  console.log(`saved ${count} models to ${out}`)
  if (skipped.length) console.log('drawn but not used by the game:', skipped.join(', '))
  await browser.close()
})()
