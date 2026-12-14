import * as THREE from 'three'
import { buildPart, KINDS, type Preset } from '../game/designParts'
import { Kit } from '../game/kit'
import { TownLights } from '../game/lighting'
import { lookAt } from '../game/timeOfDay'

// Little pictures of each part for the Studio's library, drawn with the
// game's own kit and daylight, from the game's corner view. A wall part
// (a window, a door) is shown on a bit of wall, so it looks like itself.
//
// They're drawn one at a time with a short pause between, so the page stays
// responsive while they come in.

const SIZE = 96 // pixels across (drawn at twice that, for sharp screens)
const WALL = '#e9dcc4'

export async function drawThumbnails(presets: Preset[], done: (id: string, picture: string) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(2)
  renderer.setSize(SIZE, SIZE)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.05
  const scene = new THREE.Scene()
  const lights = new TownLights(scene, 0) // no shadows: they'd be cut off at the picture's edge
  lights.setLook(lookAt(12))
  const camera = new THREE.OrthographicCamera()
  // From the front right corner, like the game, a little higher.
  const from = new THREE.Vector3(1, 0.95, 1.15).normalize()

  try {
    for (const preset of presets) {
      const kind = KINDS[preset.kind]
      const kit = new Kit()
      buildPart(kit, { id: 0, kind: preset.kind, x: 0, y: 0, z: 0, turn: 0, values: { ...kind.defaults, ...preset.values } }, false)
      const model = kit.build()
      const box = new THREE.Box3().setFromObject(model)
      if (kind.mount === 'wall' && !box.isEmpty()) {
        // A bit of wall behind it.
        const size = box.getSize(new THREE.Vector3())
        const wall = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.12, size.y + 0.12, 0.04).translate(0, 0, -0.02), new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.9 }))
        wall.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, 0)
        model.add(wall)
        box.setFromObject(model)
      }
      // Fit the camera round it.
      const sphere = box.getBoundingSphere(new THREE.Sphere())
      const r = Math.max(0.05, sphere.radius) * 1.02
      Object.assign(camera, { left: -r, right: r, top: r, bottom: -r, near: 0.01, far: 100 })
      camera.position.copy(sphere.center).addScaledVector(from, 20)
      camera.lookAt(sphere.center)
      camera.updateProjectionMatrix()
      lights.aim(sphere.center, 0)
      scene.add(model)
      renderer.render(scene, camera)
      done(preset.id, renderer.domElement.toDataURL('image/png'))
      scene.remove(model)
      model.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose())
      // A breath for the page between pictures.
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
