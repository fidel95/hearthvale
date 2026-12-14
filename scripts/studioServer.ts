import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, join, resolve } from 'node:path'
import type { Plugin } from 'vite'

// The Design Studio's link to the project folder (npm run studio). While the
// dev server runs, the Studio page asks it to list, open, save and delete the
// design files in src/data/designs/, the folder the game reads its designs
// from (src/game/designs.ts). A page can't write files on its own, so the
// dev server does it. The built game doesn't have any of this.
//
//   GET    /__studio/designs          the list of designs
//   GET    /__studio/designs/<id>     one design
//   PUT    /__studio/designs/<id>     save it (the body is the design)
//   DELETE /__studio/designs/<id>     delete it

export const DESIGNS_FOLDER = 'src/data/designs'

// What an id may look like (the same rule as DESIGN_ID in src/game/designs.ts,
// which can't be imported here): it becomes a file name, so no slashes or dots
// that could reach outside the folder.
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/
// The most a design may weigh (a big one is about 100 kB).
const MAX_BYTES = 2_000_000

export function studioServer(): Plugin {
  let folder = ''
  return {
    name: 'hearthvale-studio',
    apply: 'serve', // only while developing
    configResolved(config) {
      folder = resolve(config.root, DESIGNS_FOLDER)
    },
    configureServer(server) {
      server.middlewares.use('/__studio/designs', (req, res) => {
        handle(req, res, folder).catch((err: unknown) => send(res, 500, { error: String(err) }))
      })
    },
    // When a design file changes, Vite would reload every open page, and the
    // Studio would lose its place. Instead: mark the files stale, so the next
    // load reads them afresh, and send the pages a message. The game reloads
    // itself when it hears it (src/main.ts); the Studio carries on.
    hotUpdate: {
      order: 'post', // after Vite's own handling of new files (import.meta.glob)
      handler({ file, modules }) {
        if (!file.startsWith(folder + '/')) return
        for (const mod of modules) this.environment.moduleGraph.invalidateModule(mod)
        if (this.environment.name === 'client') this.environment.hot.send({ type: 'custom', event: 'hearthvale:designs', data: { file: basename(file) } })
        return []
      },
    },
  }
}

async function handle(req: IncomingMessage, res: ServerResponse, folder: string) {
  // Only pages from this same dev server may ask (not another website open in
  // the browser at the same time).
  const origin = req.headers.origin
  if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error: 'Not from the Studio' })
  // The address after /__studio/designs: '/' or '/<id>'.
  const id = decodeURIComponent(new URL(req.url ?? '/', 'http://studio').pathname.slice(1))
  if (req.method === 'GET' && id === '') return send(res, 200, listDesigns(folder))
  if (!ID.test(id)) return send(res, 400, { error: 'A design id is lowercase letters, digits and dashes' })
  const file = join(folder, `${id}.json`)

  if (req.method === 'GET') {
    if (!existsSync(file)) return send(res, 404, { error: 'No such design' })
    return send(res, 200, JSON.parse(readFileSync(file, 'utf8')))
  }
  if (req.method === 'PUT') {
    // JSON only: a browser asks first before sending JSON to another site,
    // so another site can't slip a design in.
    if (!String(req.headers['content-type']).startsWith('application/json')) return send(res, 415, { error: 'Send JSON' })
    const design = JSON.parse(await readBody(req)) as { format?: unknown; id?: unknown; parts?: unknown }
    if (design.format !== 1 || design.id !== id || !Array.isArray(design.parts)) return send(res, 400, { error: 'That is not a design' })
    mkdirSync(folder, { recursive: true })
    // Written to a temporary file and then renamed, so a half-written file
    // never exists (the game might read it at just that moment).
    const temporary = `${file}.saving`
    writeFileSync(temporary, formatDesign(design as Record<string, unknown> & { parts: unknown[] }))
    renameSync(temporary, file)
    return send(res, 200, { saved: `${DESIGNS_FOLDER}/${id}.json` })
  }
  if (req.method === 'DELETE') {
    if (existsSync(file)) unlinkSync(file)
    return send(res, 200, { deleted: id })
  }
  send(res, 405, { error: 'Not allowed' })
}

// Each design file in the folder: what the Open window shows.
function listDesigns(folder: string) {
  if (!existsSync(folder)) return []
  const designs = []
  for (const name of readdirSync(folder).filter((n) => n.endsWith('.json')).sort()) {
    try {
      const d = JSON.parse(readFileSync(join(folder, name), 'utf8'))
      designs.push({ id: d.id, name: d.name, size: d.size, use: d.use ?? null, parts: Array.isArray(d.parts) ? d.parts.length : 0 })
    } catch {
      designs.push({ id: name.slice(0, -5), name: `${name} (can't be read)`, size: null, use: null, parts: 0 })
    }
  }
  return designs
}

// A design as text for its file: the settings spread out, and each part on
// a line of its own, so the file is easy to read and a change to one part
// shows as a change to one line (in git, too).
export function formatDesign(design: Record<string, unknown> & { parts: unknown[] }): string {
  const { parts, ...settings } = design
  const head = JSON.stringify(settings, null, 2).slice(0, -2) // without the closing "\n}"
  const list = parts.length ? `[\n${parts.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]` : '[]'
  return `${head},\n  "parts": ${list}\n}\n`
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BYTES) {
        fail(new Error('Too big'))
        req.destroy()
      } else chunks.push(chunk)
    })
    req.on('end', () => done(Buffer.concat(chunks).toString('utf8')))
    req.on('error', fail)
  })
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}
