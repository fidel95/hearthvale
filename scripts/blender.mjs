// npm run models: runs assets-src/blender/build.py in Blender, which builds
// our own models into public/models/hearthvale/, then packs them small for
// the download (compress-models.mjs). Finds Blender from $BLENDER, the PATH,
// or the usual install folders. Arguments pass through, e.g.
//   npm run models -- town-hall school
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compressModels, unpackModels } from './compress-models.mjs'

const candidates = [
  process.env.BLENDER,
  '/Applications/Blender.app/Contents/MacOS/Blender',
  'C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe',
  '/usr/bin/blender',
  '/snap/bin/blender',
].filter(Boolean)
const onPath = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' }).stdout?.trim().split('\n')[0]
const blender = candidates.find((p) => existsSync(p)) ?? onPath
if (!blender) {
  console.error('Blender not found. Install it (blender.org, or brew install --cask blender), or set BLENDER to its path.')
  process.exit(1)
}
const script = fileURLToPath(new URL('../assets-src/blender/build.py', import.meta.url))
const models = fileURLToPath(new URL('../public/models/hearthvale/', import.meta.url))
const args = process.argv.slice(2)
// --preview-only pictures models built before, and those are packed
// (meshopt), which Blender can't read. So it pictures plain copies, made in a
// folder of their own (build.py's --from) and deleted afterwards.
let copies = null
if (args.includes('--preview-only')) {
  copies = mkdtempSync(join(tmpdir(), 'hearthvale-preview-'))
  await unpackModels(models, copies)
  args.push('--from', copies)
}
const run = spawnSync(blender, ['-b', '--factory-startup', '-P', script, '--', ...args], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' })
if (copies) rmSync(copies, { recursive: true, force: true })
// Blender is chatty; show our own lines.
for (const line of (run.stdout ?? '').split('\n')) if (/^(built|preview|flicker)|Error|Traceback|File "/.test(line)) console.log(line)
if (run.status !== 0) process.exit(run.status ?? 1)
// Blender writes plain .glb files; pack the new ones (the rest are left alone).
await compressModels([models])
