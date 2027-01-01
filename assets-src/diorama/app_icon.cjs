// Puts the Blender pictures (app_icon.py) on a sky and saves every size of the
// app's icon into public/. It uses a headless browser to draw and shrink them.
//
//   node app_icon.cjs <folder with scene.png and house.png>
//
// (Needs Playwright; point PLAYWRIGHT_FROM at a package.json that has it if this
// project doesn't.)
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const load = process.env.PLAYWRIGHT_FROM ? createRequire(process.env.PLAYWRIGHT_FROM) : require
const { chromium } = load('playwright')

const from = path.resolve(process.argv[2])
const out = path.join(__dirname, '../../public')
const data = (name) => `data:image/png;base64,${fs.readFileSync(path.join(from, name)).toString('base64')}`

// Runs in the page: a square picture of `size` pixels, the sky with the subject
// in the middle, `fill` of the way across.
async function draw({ src, size, fill }) {
  const picture = new Image()
  picture.src = src
  await picture.decode()
  const canvas = (w) => Object.assign(document.createElement('canvas'), { width: w, height: w })
  // Draw big, then halve until close to the size wanted: much crisper than one big shrink.
  let big = canvas(Math.max(size, 1024))
  const c = big.getContext('2d')
  const w = big.width
  const sky = c.createLinearGradient(0, 0, 0, w)
  sky.addColorStop(0, '#9fd3ee')
  sky.addColorStop(0.62, '#d6ecf0')
  sky.addColorStop(1, '#f7efd9')
  c.fillStyle = sky
  c.fillRect(0, 0, w, w)
  // A soft shadow under the little island.
  c.save()
  c.shadowColor = 'rgba(60, 70, 40, 0.32)'
  c.shadowBlur = w * 0.05
  c.shadowOffsetY = w * 0.028
  c.imageSmoothingQuality = 'high'
  const across = w * fill
  c.drawImage(picture, (w - across) / 2, (w - across) / 2, across, across)
  c.restore()
  while (big.width / 2 >= size) {
    const half = canvas(big.width / 2)
    const h = half.getContext('2d')
    h.imageSmoothingQuality = 'high'
    h.drawImage(big, 0, 0, half.width, half.width)
    big = half
  }
  const last = canvas(size)
  const l = last.getContext('2d')
  l.imageSmoothingQuality = 'high'
  l.drawImage(big, 0, 0, size, size)
  return last.toDataURL('image/png')
}

// An .ico file: a short table of contents, then each size as a PNG.
function ico(pictures) {
  const head = Buffer.alloc(6 + pictures.length * 16)
  head.writeUInt16LE(1, 2) // type: icon
  head.writeUInt16LE(pictures.length, 4)
  let at = head.length
  pictures.forEach(({ size, png }, i) => {
    const entry = 6 + i * 16
    head.writeUInt8(size, entry)
    head.writeUInt8(size, entry + 1)
    head.writeUInt16LE(1, entry + 4) // color planes
    head.writeUInt16LE(32, entry + 6) // bits per pixel
    head.writeUInt32LE(png.length, entry + 8)
    head.writeUInt32LE(at, entry + 12)
    at += png.length
  })
  return Buffer.concat([head, ...pictures.map((p) => p.png)])
}

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  const make = async (subject, size, fill) => Buffer.from((await page.evaluate(draw, { src: data(subject), size, fill })).split(',')[1], 'base64')
  // The installed app. Phones may crop these to a circle ("maskable"), so the
  // picture keeps inside the middle.
  fs.writeFileSync(path.join(out, 'icon-512.png'), await make('scene.png', 512, 0.82))
  fs.writeFileSync(path.join(out, 'icon-192.png'), await make('scene.png', 192, 0.84))
  fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), await make('scene.png', 180, 0.9))
  // Browser tabs: the house alone, which still reads when tiny.
  const tabs = []
  for (const size of [16, 32, 48]) tabs.push({ size, png: await make('house.png', size, 0.96) })
  fs.writeFileSync(path.join(out, 'favicon.ico'), ico(tabs))
  // icon.svg holds the picture itself, so it stays sharp in tabs that prefer SVG.
  const inside = (await make('house.png', 192, 0.96)).toString('base64')
  fs.writeFileSync(
    path.join(out, 'icon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192">\n  <!-- Hearthvale: a toy cottage (drawn by assets-src/diorama/app_icon.py). -->\n  <image width="192" height="192" href="data:image/png;base64,${inside}"/>\n</svg>\n`,
  )
  await browser.close()
  console.log('icons written to', out)
})()
