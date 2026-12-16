import type { ProductId } from './products'
import { IN_SEASON_GROWTH, type Season } from './seasons'
// The crop catalog and the rules for how a planted crop changes over time.
// Like buildings.ts, crops are plain data: adding a crop means adding an entry.

export type PlantShape = 'bush' | 'stalk' | 'cob' | 'vine' | 'flower'

export interface CropType {
  id: string
  name: string
  emoji: string
  seedCost: number // paid when planting
  growSeconds: number // planting → ripe
  sellPrice: number // coins for the harvest, sold wholesale at the market
  // Goods the harvest adds to storage when your shops can use them. Shops sell
  // a good for about 10 coins, more than the market pays, so stocking your own
  // shops earns more than selling wholesale (that's a store's markup).
  goods: number
  xp: number // experience for harvesting it
  unlockLevel: number // the player level that makes it available (progression.ts)
  // How long it stays ripe before it withers and the harvest is lost.
  freshSeconds: number
  // When it's in season (seasons.ts): planted then, it's ready 20% sooner
  // and yields 25% more.
  season: Season
  // Farm products the harvest also puts in town storage, for a farm workshop
  // (wheat for the Bakehouse, grapes for the Winery) or the Farmers' Market.
  produce?: { product: ProductId; units: number }
  // How to draw it (see createCropObject in models.ts).
  look: { shape: PlantShape; leaf: string; fruit: string; height: number; perTile: 1 | 2 }
}

const MINUTE = 60
const HOUR = 60 * MINUTE

// Quick crops pay best per minute but need you to keep coming back; slow ones
// pay less per minute but can be left overnight. The same trade-off as
// short- and long-timer crops in the genre's classics.
export const CROP_TYPES: CropType[] = [
  {
    id: 'strawberries',
    name: 'Strawberries',
    emoji: '🍓',
    seedCost: 10,
    growSeconds: 1 * MINUTE,
    sellPrice: 40,
    goods: 6,
    xp: 1,
    unlockLevel: 1,
    freshSeconds: 3 * MINUTE,
    season: 'spring',
    look: { shape: 'bush', leaf: '#3f8f3a', fruit: '#e0383e', height: 0.2, perTile: 2 },
  },
  {
    id: 'wheat',
    name: 'Wheat',
    emoji: '🌾',
    seedCost: 15,
    growSeconds: 5 * MINUTE,
    sellPrice: 120,
    goods: 18,
    xp: 2,
    unlockLevel: 2,
    freshSeconds: 15 * MINUTE,
    season: 'summer',
    produce: { product: 'wheat', units: 3 },
    look: { shape: 'stalk', leaf: '#7fb34a', fruit: '#e8c75a', height: 0.4, perTile: 2 },
  },
  {
    id: 'carrots',
    name: 'Carrots',
    emoji: '🥕',
    seedCost: 20,
    growSeconds: 10 * MINUTE,
    sellPrice: 220,
    goods: 33,
    xp: 3,
    unlockLevel: 4,
    freshSeconds: 30 * MINUTE,
    season: 'winter',
    look: { shape: 'stalk', leaf: '#5fae45', fruit: '#f08a24', height: 0.25, perTile: 2 },
  },
  {
    id: 'pumpkins',
    name: 'Pumpkins',
    emoji: '🎃',
    seedCost: 30,
    growSeconds: 20 * MINUTE,
    sellPrice: 360,
    goods: 54,
    xp: 4,
    unlockLevel: 5,
    freshSeconds: 1 * HOUR,
    season: 'fall',
    look: { shape: 'vine', leaf: '#4f9a3c', fruit: '#e9822f', height: 0.25, perTile: 1 },
  },
  {
    id: 'tomatoes',
    name: 'Tomatoes',
    emoji: '🍅',
    seedCost: 35,
    growSeconds: 40 * MINUTE,
    sellPrice: 520,
    goods: 78,
    xp: 5,
    unlockLevel: 6,
    freshSeconds: 2 * HOUR,
    season: 'summer',
    look: { shape: 'bush', leaf: '#4f9a3c', fruit: '#e0383e', height: 0.35, perTile: 2 },
  },
  {
    id: 'corn',
    name: 'Corn',
    emoji: '🌽',
    seedCost: 40,
    growSeconds: 1 * HOUR,
    sellPrice: 750,
    goods: 110,
    xp: 7,
    unlockLevel: 7,
    freshSeconds: 3 * HOUR,
    season: 'summer',
    look: { shape: 'cob', leaf: '#4f9a3c', fruit: '#f2d23c', height: 0.6, perTile: 2 },
  },
  {
    id: 'grapes',
    name: 'Grapes',
    emoji: '🍇',
    seedCost: 50,
    growSeconds: 2 * HOUR,
    sellPrice: 1100,
    goods: 165,
    xp: 9,
    unlockLevel: 11,
    freshSeconds: 6 * HOUR,
    season: 'fall',
    produce: { product: 'grapes', units: 4 },
    look: { shape: 'vine', leaf: '#4a8a3a', fruit: '#7b3fa0', height: 0.4, perTile: 2 },
  },
  {
    id: 'sunflowers',
    name: 'Sunflowers',
    emoji: '🌻',
    seedCost: 60,
    growSeconds: 4 * HOUR,
    sellPrice: 2000,
    goods: 300,
    xp: 12,
    unlockLevel: 9,
    freshSeconds: 8 * HOUR,
    season: 'spring',
    look: { shape: 'flower', leaf: '#4f9a3c', fruit: '#f5c518', height: 0.55, perTile: 2 },
  },
  {
    id: 'potatoes',
    name: 'Potatoes',
    emoji: '🥔',
    seedCost: 80,
    growSeconds: 8 * HOUR,
    sellPrice: 3000,
    goods: 450,
    xp: 16,
    unlockLevel: 10,
    freshSeconds: 16 * HOUR,
    season: 'winter',
    look: { shape: 'bush', leaf: '#5d9e45', fruit: '#c79a5b', height: 0.18, perTile: 2 },
  },
]

export const CROPS_BY_ID = new Map(CROP_TYPES.map((c) => [c.id, c]))

// What's growing on a plot, as saved: which crop and when it went in.
// Like income timers, it's a Date.now() timestamp, so crops keep growing
// (and can wither) while the game is closed.
export interface PlantedCrop {
  cropId: string
  plantedAt: number
  // Planted in its season (seasons.ts): it ripens sooner and the harvest is
  // bigger. Only ever true; left out otherwise, and in saves from before
  // seasons.
  inSeason?: true
}

// A crop as saved, checked: only its known fields, so an odd value in a save
// (inSeason: "yes") can't come along.
export function plantedCrop(saved: PlantedCrop): PlantedCrop {
  const crop: PlantedCrop = { cropId: saved.cropId, plantedAt: saved.plantedAt }
  if (saved.inSeason === true) crop.inSeason = true
  return crop
}

// How long this planting takes to ripen: the crop's time, or 20% less if it
// went in in its season (rounded to the second).
export function growSecondsOf(planted: PlantedCrop, crop: CropType): number {
  return planted.inSeason === true ? Math.round(crop.growSeconds * (1 - IN_SEASON_GROWTH)) : crop.growSeconds
}

// A plot is a small state machine: empty → growing → ripe → withered.
// We never store the stage. It's worked out from the timestamp whenever it's
// needed, so there's nothing to update every frame and nothing to get out of sync.
export type CropState =
  | { stage: 'empty' }
  | { stage: 'growing'; crop: CropType; progress: number; readyAt: number }
  | { stage: 'ripe'; crop: CropType; witherAt: number }
  | { stage: 'withered'; crop: CropType }

export function cropState(planted: PlantedCrop | null, now: number): CropState {
  const crop = planted && CROPS_BY_ID.get(planted.cropId)
  if (!planted || !crop) return { stage: 'empty' }
  const grow = growSecondsOf(planted, crop) // shorter when planted in season
  const readyAt = planted.plantedAt + grow * 1000
  const witherAt = readyAt + crop.freshSeconds * 1000
  if (now < readyAt) {
    const progress = (now - planted.plantedAt) / (grow * 1000)
    return { stage: 'growing', crop, progress: Math.max(0, progress), readyAt }
  }
  if (now < witherAt) return { stage: 'ripe', crop, witherAt }
  return { stage: 'withered', crop }
}

// Mastery (goals.ts): each star a crop has earned makes its harvests 10%
// bigger (and worth a point more XP).
export function masteryBonus(stars: number): number {
  return 0.1 * stars
}

// Profit per minute of growing: the number the crop picker shows to compare crops.
export function profitPerMinute(crop: CropType): number {
  return (crop.sellPrice - crop.seedCost) / (crop.growSeconds / MINUTE)
}
