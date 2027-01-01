// Round cartoon farm animals: one skinned mesh each, facing +z, feet at y=0,
// with the Idle and WalkSlow animations the game plays.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const BLACK = '#524d47', WHITE = '#fbf7ee', PINK = '#efafbc', HORN = '#eddbb1'
const BONES = ['Body', 'Head', 'LegFL', 'LegFR', 'LegBL', 'LegBR']

function animal(name, o) {
  return () => ({
    build() {
      const geos = []
      const add = (bone, geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
        geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)))
        const n = geo.attributes.position.count, c = new THREE.Color(color)
        geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : BONES.indexOf(bone))), 4))
        geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4))
        geo.deleteAttribute('uv')
        geos.push(geo)
      }
      const ball = (bone, color, x, y, z, rx, ry = rx, rz = rx, tx = 0) => add(bone, new THREE.SphereGeometry(1, 22, 16).scale(rx, ry, rz), color, x, y, z, tx)
      const cyl = (bone, color, x, y, z, rt, rb, h, rx = 0, rz = 0) => add(bone, new THREE.CylinderGeometry(rt, rb, h, 14), color, x, y, z, rx, 0, rz)

      const { bw, bh, bl, leg, lr } = o
      const by = leg + bh * 0.8
      const head = new THREE.Vector3(0, by + o.neck, bl * 0.85)
      const legs = [['LegFL', 1, 1], ['LegFR', -1, 1], ['LegBL', 1, -1], ['LegBR', -1, -1]].map(([b, x, z]) => [b, x * bw * 0.6, z * bl * 0.55])
      ball('Body', o.coat, 0, by, 0, bw, bh, bl)
      for (const [bone, x, z] of legs) {
        cyl(bone, o.leg_ ?? o.coat, x, leg * 0.55, z, lr, lr * 0.9, leg * 0.95)
        cyl(bone, o.hoof, x, leg * 0.09, z, lr * 1.05, lr * 1.15, leg * 0.18)
      }
      const h = (color, x, y, z, rx, ry = rx, rz = rx) => ball('Head', color, head.x + x, head.y + y, head.z + z, rx, ry, rz)
      const eyes = (x, y, z, r) => { for (const s of [-1, 1]) { h(WHITE, s * x, y, z, r); h(BLACK, s * x * 0.98, y, z + r * 0.65, r * 0.6); h(WHITE, s * x * 0.9, y + r * 0.25, z + r * 1.18, r * 0.18) } }
      o.draw({ h, ball, cyl, eyes, head, by, add })

      const geo = mergeGeometries(geos)
      const bones = BONES.map((b) => Object.assign(new THREE.Bone(), { name: b }))
      const at = [new THREE.Vector3(0, by, 0), head.clone().add(new THREE.Vector3(0, -o.neck * 0.4, -bl * 0.15)), ...legs.map(([, x, z]) => new THREE.Vector3(x, leg, z))]
      bones.forEach((b, i) => (i ? (b.position.copy(at[i]).sub(at[0]), bones[0].add(b)) : b.position.copy(at[0])))
      const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ name: 'coat', vertexColors: true, roughness: 0.6 }))
      const group = new THREE.Group()
      group.add(bones[0], mesh)
      group.updateMatrixWorld(true)
      mesh.bind(new THREE.Skeleton(bones))

      const turn = (bone, angles, duration) => {
        const q = angles.flatMap((a) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a, 0, 0)).toArray())
        return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, angles.map((_, i) => (i * duration) / (angles.length - 1)), q)
      }
      // Idle: looks down to graze and up again.
      const clips = [new THREE.AnimationClip('Idle', 3, [turn('Head', [0, 0.05, o.graze, o.graze * 0.8, o.graze, 0.05, 0], 3)])]
      if (o.walks) clips.push(new THREE.AnimationClip('WalkSlow', 1, [turn('LegFL', [0, 0.45, 0, -0.45, 0], 1), turn('LegBR', [0, 0.45, 0, -0.45, 0], 1), turn('LegFR', [0, -0.45, 0, 0.45, 0], 1), turn('LegBL', [0, -0.45, 0, 0.45, 0], 1), turn('Head', [0, 0.08, 0, 0.08, 0], 1)]))
      group.animations = clips
      return group
    },
  })
}

export const animals = {
  Cow: animal('Cow', { coat: WHITE, hoof: BLACK, bw: 0.34, bh: 0.34, bl: 0.5, leg: 0.3, lr: 0.09, neck: 0.3, graze: 0.55, walks: true, draw({ h, ball, cyl, eyes, by, add }) {
    for (const [x, y, z, r] of [[0.27, 0.1, 0.05, 0.17], [-0.28, -0.02, -0.2, 0.16], [0.05, 0.27, -0.25, 0.16], [-0.18, 0.2, 0.24, 0.13]]) ball('Body', BLACK, x, by + y, z, r * 0.6, r * 0.6, r)
    ball('Body', PINK, 0, by - 0.3, -0.15, 0.13, 0.09, 0.14)
    h(WHITE, 0, 0.04, 0, 0.29, 0.29, 0.26); h(PINK, 0, -0.09, 0.19, 0.22, 0.15, 0.15); for (const s of [-1, 1]) { h('#c6637b', s * 0.08, -0.07, 0.335, 0.03); h(BLACK, s * 0.31, 0.12, -0.02, 0.13, 0.065, 0.05); h(HORN, s * 0.14, 0.33, -0.02, 0.05, 0.11, 0.05) }
    h(BLACK, 0.14, 0.14, 0.13, 0.13); eyes(0.12, 0.11, 0.21, 0.07)
    cyl('Body', WHITE, 0, by - 0.02, -0.55, 0.02, 0.02, 0.36, 0.35); ball('Body', BLACK, 0, by - 0.22, -0.62, 0.05, 0.08, 0.05)
  } }),
  Horse: animal('Horse', { coat: '#bf7743', hoof: '#593929', bw: 0.27, bh: 0.28, bl: 0.45, leg: 0.46, lr: 0.075, neck: 0.48, graze: 0.7, walks: true, draw({ h, ball, cyl, eyes, by, head }) {
    cyl('Head', '#bf7743', 0, by + 0.27, 0.36, 0.11, 0.16, 0.5, 0.45)
    h('#bf7743', 0, 0.02, 0.02, 0.2, 0.22, 0.21); h('#dfb993', 0, -0.09, 0.19, 0.14, 0.13, 0.17)
    for (const s of [-1, 1]) { h(BLACK, s * 0.06, -0.08, 0.35, 0.025); h('#bf7743', s * 0.11, 0.24, -0.03, 0.05, 0.11, 0.045) }
    eyes(0.1, 0.07, 0.17, 0.065)
    for (let i = 0; i < 5; i++) ball('Head', '#643b26', 0, head.y + 0.21 - i * 0.11, head.z - 0.07 - i * 0.065, 0.07, 0.1, 0.09)
    ball('Body', '#643b26', 0, by - 0.06, -0.52, 0.08, 0.26, 0.11, 0.45)
  } }),
  Pig: animal('Pig', { coat: '#f1b9c5', hoof: '#c6637b', bw: 0.36, bh: 0.33, bl: 0.46, leg: 0.16, lr: 0.09, neck: 0.08, graze: 0.4, walks: false, draw({ h, add, eyes, by }) {
    h('#f1b9c5', 0, 0.06, 0.04, 0.29, 0.28, 0.25); h('#ec9fae', 0, -0.02, 0.29, 0.14, 0.11, 0.07)
    for (const s of [-1, 1]) { h('#a8465f', s * 0.055, -0.02, 0.355, 0.028, 0.04, 0.02); add('Head', new THREE.ConeGeometry(0.11, 0.19, 12), '#ec9fae', s * 0.18, by + 0.4, 0.4, 0.15, 0, -s * 0.5) }
    eyes(0.12, 0.13, 0.23, 0.065)
    add('Body', new THREE.TorusGeometry(0.07, 0.022, 8, 20, Math.PI * 1.7), '#ec9fae', 0, by + 0.08, -0.5, 0, Math.PI / 2)
  } }),
  Sheep: animal('Sheep', { coat: WHITE, leg_: '#5d5851', hoof: BLACK, bw: 0.3, bh: 0.29, bl: 0.4, leg: 0.24, lr: 0.065, neck: 0.22, graze: 0.55, walks: false, draw({ h, ball, eyes, by }) {
    for (let i = 0; i < 38; i++) { const y = 1 - (i / 37) * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4; ball('Body', WHITE, Math.cos(a) * r * 0.27, by + y * 0.26, Math.sin(a) * r * 0.37, 0.13) }
    h('#69635b', 0, -0.01, 0.06, 0.19, 0.22, 0.19); for (const [x, y, z, r] of [[0, 0.22, 0.04, 0.12], [-0.11, 0.18, 0.02, 0.09], [0.11, 0.18, 0.02, 0.09]]) h(WHITE, x, y, z, r)
    for (const s of [-1, 1]) h('#69635b', s * 0.23, 0.04, 0.02, 0.11, 0.055, 0.045)
    eyes(0.08, 0.05, 0.2, 0.062); h(PINK, 0, -0.1, 0.235, 0.04, 0.025, 0.02)
    ball('Body', WHITE, 0, by + 0.05, -0.44, 0.11)
  } }),
  Pug: animal('Pug', { coat: '#dcb683', hoof: '#ebd7b7', bw: 0.24, bh: 0.23, bl: 0.3, leg: 0.17, lr: 0.075, neck: 0.25, graze: 0.3, walks: false, draw({ h, ball, eyes, by }) {
    h('#dcb683', 0, 0.02, 0, 0.27, 0.25, 0.23); h('#524039', 0, -0.07, 0.17, 0.15, 0.11, 0.1); h(BLACK, 0, -0.02, 0.265, 0.045, 0.032, 0.03); h(PINK, 0.02, -0.15, 0.235, 0.045, 0.05, 0.02)
    for (const s of [-1, 1]) h('#524039', s * 0.23, 0.13, -0.02, 0.09, 0.13, 0.05)
    eyes(0.11, 0.07, 0.17, 0.075); ball('Body', '#c5955e', 0, by + 0.23, -0.24, 0.08)
  } }),
}
