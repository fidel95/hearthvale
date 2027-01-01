// The countryside's trees and bushes (public/models/wild/<name>.glb): leafy
// like the town's, but with fewer, bigger leaves, because there can be
// hundreds of them on screen at once.
//
// Their leaves are saved white and grey, in a part of their own named
// 'leafsGreen'. The game looks for that name, and paints every copy its own
// green, or autumn colors in the fall (src/game/scenery.ts).
import { Model, WOOD } from './kit.js'

const LEAF = '#ffffff'
const BALL = { leafSize: 0.14, cover: 0.45, core: [8, 6] } // a light tuft
const TIER = { leafSize: 0.14, cover: 0.7, sides: 8 } // a light pine tier

// One plant: the wooden part and the leafy part, as two meshes.
function plant(draw) {
  const wood = new Model(), leaves = new Model()
  draw(wood, leaves)
  const group = wood.build()
  const crown = leaves.build().children[0]
  crown.material.name = 'leafsGreen'
  group.add(crown)
  return group
}
const model = (draw) => () => ({ build: () => plant(draw) })

export const wild = {
  'tree-round': model((wood, leaves) => {
    wood.cyl(0.075, 0.5, WOOD, 0, 0, 0, 6, 0.05)
    leaves.foliage(0.37, LEAF, 0, 0.76, 0, 0.9, BALL).foliage(0.24, LEAF, 0.07, 1.07, -0.03, 0.9, BALL)
  }),
  'tree-pine': model((wood, leaves) => {
    wood.cyl(0.065, 0.3, WOOD, 0, 0, 0, 6, 0.045)
    for (let i = 0; i < 3; i++) leaves.needles(0.38 - i * 0.085, 0.5, LEAF, 0, 0.18 + i * 0.28, 0, i * 0.4, TIER)
  }),
  bush: model((wood, leaves) => {
    leaves.foliage(0.22, LEAF, -0.04, 0.16, 0, 0.8, BALL).foliage(0.15, LEAF, 0.18, 0.11, 0.07, 0.8, BALL)
  }),
}
