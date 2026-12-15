// npm run compress-models: makes the model files under public/models
// smaller to download, without changing how they look. Every player downloads
// all of them on their first visit (the offline cache keeps every file), so
// each byte saved here is saved for everyone.
//
// A model file is mostly long lists of numbers: for every corner of every
// triangle, where it is (3 numbers), which way its surface faces (3 more)
// and which spot of the palette picture colors it (2 more). Each number is
// stored as a 4-byte decimal ("float"), far more precision than a little
// low-poly house needs. With gltf-transform (a toolkit for glTF files) this:
//
// 1. Rounds them to a fine grid and stores them as whole numbers of 1 or 2
//    bytes ("quantization", the KHR_mesh_quantization extension). Positions
//    get 1/16384 of the model's size: under a millimetre on a 10 m house.
//    So that the whole numbers fit, each part is shrunk into a box from −1
//    to 1, and the part's place in the model (its "node") gets a scale and a
//    shift that grow it back. The model is drawn exactly where it was.
// 2. Packs the lists with meshopt compression (EXT_meshopt_compression):
//    neighbouring corners have similar numbers, so it stores the small
//    differences between them, which take far fewer bytes. Corners are put
//    in the order that packs best first ("reorder").
// 3. Keeps a picture that many models share as one file of its own, which
//    each model links to: Kenney's Textures/colormap.png stays linked, and a
//    copy inside a model that's the same as a file in its folder's Textures/
//    (our own models' palette.png) becomes a link to it.
//
// three.js unpacks both as it loads a model (the meshopt decoder in
// modelLoading.ts), and the game then turns the whole numbers back into
// plain decimals (unpackVertices), so the code that reads models (corner
// shading, chimneys, fitting to the lot, merging) sees what it always did.
//
// A file that's already packed is left alone, so this is safe to run again
// and again: after downloading a new model, or after `npm run models` (which
// runs it for you). src/game/packedModels.test.ts fails if a model is ever
// added unpacked.
//
// Usage:
//   npm run compress-models                 every model under public/models
//   npm run compress-models -- <folder|file> only those
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const MODELS = join(ROOT, 'public/models')

// The table of contents at the start of a .glb file: a JSON text after a
// 12-byte header and an 8-byte chunk header (its length, then "JSON").
export function glbJson(bytes) {
  const length = bytes.readUInt32LE(12)
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'))
}

// Is this file packed already? (Polyfork's kit came that way.)
export function isPacked(json) {
  return (json.extensionsUsed ?? []).includes('EXT_meshopt_compression')
}

// The same .glb with a new table of contents. The JSON must be a whole
// number of 4-byte words long, padded with spaces; the rest of the file (the
// binary chunk with the packed numbers) is copied as it is.
function withJson(bytes, json) {
  const rest = bytes.subarray(20 + bytes.readUInt32LE(12))
  let text = JSON.stringify(json)
  while (Buffer.byteLength(text) % 4) text += ' '
  const jsonBytes = Buffer.from(text, 'utf8')
  const header = Buffer.alloc(20)
  header.writeUInt32LE(0x46546c67, 0) // "glTF"
  header.writeUInt32LE(2, 4) // version 2
  header.writeUInt32LE(20 + jsonBytes.length + rest.length, 8) // the whole file's length
  header.writeUInt32LE(jsonBytes.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16) // "JSON"
  return Buffer.concat([header, jsonBytes, rest])
}

// Pack one file, in place. Returns its size before and after, in bytes.
async function pack(io, file) {
  const before = statSync(file).size
  const document = await io.read(file)
  // 'high' rounds positions to 14 bits, palette spots to 12 and the way
  // surfaces face to 8 (stored as two angles, "octahedral"), as gltfpack
  // (meshopt's own tool) does by default.
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }))
  const textures = document.getRoot().listTextures()
  // A picture inside the model that's the very same, byte for byte, as a
  // picture file in its folder's Textures/ becomes a link to that file. Our
  // own models need this: Blender puts a copy of Textures/palette.png into
  // every .glb it writes (see palette_image in assets-src/blender/hv.py).
  const shared = sharedPictures(dirname(file))
  for (const texture of textures) {
    const image = texture.getImage()
    if (texture.getURI() || !image) continue // a link already, or no picture
    const link = shared.get(fingerprint(image))
    if (link) texture.setURI(link)
  }
  // Pictures that are files of their own, shared by a whole kit (Kenney's
  // Textures/colormap.png, our palette.png): gltf-transform would copy the
  // picture into every .glb, so we leave it out and write the link back.
  const uris = textures.map((texture) => texture.getURI())
  for (const texture of textures) if (texture.getURI()) texture.setImage(null)
  const packed = Buffer.from(await io.writeBinary(document))
  const json = glbJson(packed)
  uris.forEach((uri, i) => {
    if (!uri) return // a picture of the model's own, kept inside the file
    json.images[i].uri = uri
    delete json.images[i].mimeType // (only needed for a picture inside the file)
  })
  const bytes = withJson(packed, json)
  writeFileSync(file, bytes)
  return { before, after: bytes.length }
}

// The picture files in a model folder's Textures/, by fingerprint:
// fingerprint → 'Textures/name.png'.
function sharedPictures(folder) {
  const shared = new Map()
  const pictures = join(folder, 'Textures')
  if (!existsSync(pictures)) return shared
  for (const name of readdirSync(pictures)) shared.set(fingerprint(readFileSync(join(pictures, name))), `Textures/${name}`)
  return shared
}

// A short text worked out from some bytes (SHA-256): the same bytes always
// give the same text, and different bytes, in practice, never do. So two
// pictures are the same if their fingerprints are.
function fingerprint(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

// Every .glb in a folder and the folders inside it.
function modelFiles(path) {
  if (statSync(path).isFile()) return path.endsWith('.glb') ? [path] : []
  return readdirSync(path)
    .sort()
    .flatMap((name) => modelFiles(join(path, name)))
}

// gltf-transform's reader and writer for .glb files. It needs to know every
// glTF extension the models use, and meshopt's encoder and decoder.
async function createIO() {
  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  })
  // Only real errors, not a line for every step. (Its warnings are about
  // lists it leaves as they were, and that's fine: palette spots outside
  // 0 to 1, which rounding can't hold, and parts with no list of corner
  // numbers, which it can't put in a better order.)
  io.setLogger(new Logger(Logger.Verbosity.ERROR))
  return io
}

// Copies of the packed models in a folder (not the folders inside it) that
// Blender can read, for `npm run models -- --preview-only`: Blender's glTF
// importer can't unsqueeze meshopt. The numbers stay rounded (Blender reads
// KHR_mesh_quantization), and linked pictures go inside each copy.
export async function unpackModels(from, to) {
  const io = await createIO()
  for (const name of readdirSync(from).filter((n) => n.endsWith('.glb'))) {
    const document = await io.read(join(from, name))
    // Dropping the extension makes the writer store the lists unsqueezed.
    for (const extension of document.getRoot().listExtensionsUsed()) {
      if (extension.extensionName === 'EXT_meshopt_compression') extension.dispose()
    }
    writeFileSync(join(to, name), await io.writeBinary(document))
  }
}

// Pack every unpacked model under these paths (all of public/models if none).
export async function compressModels(paths = [MODELS]) {
  const io = await createIO()
  let before = 0
  let after = 0
  let packedNow = 0
  let already = 0
  for (const file of paths.flatMap((p) => modelFiles(resolve(p)))) {
    if (isPacked(glbJson(readFileSync(file)))) {
      already++
      continue
    }
    const size = await pack(io, file)
    before += size.before
    after += size.after
    packedNow++
    console.log(`packed ${relative(ROOT, file)}: ${kb(size.before)} → ${kb(size.after)}`)
  }
  const saved = packedNow ? `, ${kb(before)} → ${kb(after)} (${Math.round((100 * after) / before)}%)` : ''
  console.log(`${packedNow} model${packedNow === 1 ? '' : 's'} packed${saved}; ${already} already packed`)
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`

// Run from the command line (not imported by scripts/blender.mjs).
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const paths = process.argv.slice(2)
  await compressModels(paths.length ? paths : undefined)
}
