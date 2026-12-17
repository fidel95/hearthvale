// Ambitions: the big late-game goals, for once the quests run out (they end
// around level 17). Each is something a grown town works toward for a long
// while: a thousand people, a million coins earned, owning half the world...
// Each pays coins and XP once, when it's reached, and three of them also give
// a monument you can't get any other way (a prize decoration, into your
// Inventory, like a festival's).
//
// This file is only the list and the rules, plain functions with no
// drawing; Goals (goals.ts) keeps track of which are reached, and the Goals
// tab in Quests shows them.

// Ambitions open at this level.
export const AMBITIONS_LEVEL = 15

// What an ambition measures, from the town as it is.
export interface AmbitionFacts {
  population: number
  happiness: number // 0 to 1, the average over the homes
  earned: number // coins earned from rent and sales, ever
  lots: number // lots of land owned
  mastered: number // buildings and crops with all three mastery stars
  upgrades: number
  harvests: number
  made: number // products made in factories
  helps: number // times you helped a neighbor
  sets: number // collections handed in
}

export interface Ambition {
  id: string
  icon: string
  name: string
  text: string // what to do
  goal: number
  progress: (f: AmbitionFacts) => number // toward the goal
  coins: number
  xp: number
  trophy?: string // a prize decoration's id (buildings.ts)
}

// Happiness only counts in a town big enough to be hard to please.
export const HAPPY_TOWN_PEOPLE = 300

export const AMBITIONS: Ambition[] = [
  { id: 'big-city', icon: '🏙️', name: 'A Real City', text: 'Grow to 1,000 people', goal: 1000, progress: (f) => f.population, coins: 25000, xp: 500, trophy: 'founders-statue' },
  { id: 'tycoon', icon: '💰', name: 'Tycoon', text: 'Earn 1,000,000 coins from rent and sales', goal: 1_000_000, progress: (f) => f.earned, coins: 50000, xp: 600, trophy: 'grand-arch' },
  { id: 'master', icon: '⭐', name: 'Master of All Trades', text: 'Master 25 buildings and crops (all three stars)', goal: 25, progress: (f) => f.mastered, coins: 20000, xp: 500, trophy: 'golden-obelisk' },
  {
    id: 'happy',
    icon: '😊',
    name: 'Happiest Town Around',
    text: `Keep happiness at 90% with ${HAPPY_TOWN_PEOPLE}+ people`,
    goal: 90,
    progress: (f) => (f.population >= HAPPY_TOWN_PEOPLE ? Math.floor(f.happiness * 100) : 0),
    coins: 15000,
    xp: 400,
  },
  { id: 'landowner', icon: '🗺️', name: 'Lord of the Land', text: 'Own 32 lots of land', goal: 32, progress: (f) => f.lots, coins: 20000, xp: 400 },
  { id: 'builder', icon: '🏗️', name: 'Master Builder', text: 'Upgrade buildings 150 times', goal: 150, progress: (f) => f.upgrades, coins: 15000, xp: 350 },
  { id: 'harvest', icon: '🌾', name: 'Breadbasket', text: 'Harvest 2,000 crops', goal: 2000, progress: (f) => f.harvests, coins: 12000, xp: 300 },
  { id: 'industry', icon: '🏭', name: 'Powerhouse', text: 'Make 1,500 products in factories', goal: 1500, progress: (f) => f.made, coins: 15000, xp: 350 },
  { id: 'neighbor', icon: '🤝', name: 'Good Neighbor', text: 'Help your neighbors 100 times', goal: 100, progress: (f) => f.helps, coins: 8000, xp: 250 },
  { id: 'collector', icon: '📚', name: 'Curator', text: 'Hand in 40 collections', goal: 40, progress: (f) => f.sets, coins: 10000, xp: 300 },
]

export const AMBITIONS_BY_ID = new Map(AMBITIONS.map((a) => [a.id, a]))

// How far along an ambition is: its progress, capped at its goal.
export function ambitionProgress(a: Ambition, f: AmbitionFacts): number {
  return Math.min(a.goal, Math.max(0, a.progress(f)))
}

// The ambitions newly reached: open (the level), not reached before, and
// at their goal now.
export function newlyReached(level: number, reached: ReadonlySet<string>, f: AmbitionFacts): Ambition[] {
  if (level < AMBITIONS_LEVEL) return []
  return AMBITIONS.filter((a) => !reached.has(a.id) && a.progress(f) >= a.goal)
}
