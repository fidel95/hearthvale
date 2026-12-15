import { BUILDING_TYPES, type BuildingType } from './buildings'
import { Emitter } from './events'
import type { City, CityEvent } from './City'
import type { Player } from './Player'
import type { Taxes } from './Taxes'

// A short guided start for a brand-new town: each step asks for one thing,
// and is done when the game sees you do it. It can be skipped at any time,
// and its progress is saved, so it never repeats.
//
// That's the first chapter. The second (LESSONS, further down) is a short
// lesson the first time each bigger part of the game opens up: taxes, the
// harbor and factories.

export interface TutorialStep {
  id: string
  text: string
  // Done when this City event happens, or (for UI steps) when the UI reports the step's id.
  doneWhen?: (e: CityEvent) => boolean
  // Already done some other way? Then it's skipped, so the tutorial never
  // holds you back for doing things in your own order.
  alreadyDone?: (city: City) => boolean
  // Steps that only explain something have a "Got it" button.
  info?: boolean
}

const count = (city: City, test: (category: string) => boolean) => [...city.all()].filter((b) => test(b.type.category)).length

export const TUTORIAL: TutorialStep[] = [
  {
    id: 'camera',
    text: '👋 Welcome to Hearthvale! Drag to look around, and scroll or pinch to zoom. (Arrow keys and + / − work too.)',
  },
  {
    id: 'collect',
    text: 'Tap the 🪙 over your Cottage to collect the rent.',
    doneWhen: (e) => e.kind === 'collected',
  },
  {
    id: 'harvest',
    text: 'Your strawberries are almost ripe. When the 🍓 bubble appears, tap it to harvest.',
    doneWhen: (e) => e.kind === 'harvested',
  },
  {
    id: 'plant',
    text: 'Tap the empty plot (🌱) and plant some more seeds.',
    doneWhen: (e) => e.kind === 'planted' && e.cost > 0,
  },
  {
    id: 'select',
    text: 'Tap a building when it has nothing to collect: a menu opens with Details, Move, Turn and more.',
  },
  {
    id: 'build',
    text: 'Tap 🔨 Build and choose a Cottage. Drag it where you like, then tap ✓ to buy it.',
    doneWhen: (e) => e.kind === 'added' && e.paid > 0 && e.building.type.category === 'home',
    alreadyDone: (city) => count(city, (c) => c === 'home') >= 2,
  },
  {
    id: 'quests',
    text: 'Tap 📜 Quests to see your goals and their rewards.',
  },
  {
    id: 'land',
    text: '🏷️ Signs around your town mark land for sale. From level 8 you can buy the lots next door, for coins and materials.',
    info: true,
  },
  {
    id: 'done',
    text: "That's the basics! Tap 🪙 in the top bar for your taxes and 👥 for town services. ❓ has help any time. Enjoy your town.",
    info: true,
  },
]

// ---- The second chapter: a lesson as each bigger part of the game opens ----
//
// The first time the town pays a tax, reaches the harbor's level, or reaches
// the factories' level, the coach gives a short lesson on it: an action step
// and an explanation, like the first chapter's steps. Lessons wait until the
// first chapter is over, come one at a time, and each can be skipped.

export type LessonId = 'taxes' | 'harbor' | 'factories'

// What the lessons look at to tell whether their part of the game is open.
export interface LessonWorld {
  level: number // the player's level
  paidTaxes: boolean // has the town paid any tax yet? (Taxes.hasPaid)
}

export interface Lesson {
  id: LessonId
  opened: (world: LessonWorld) => boolean // true once its part of the game is open
  steps: TutorialStep[] // step ids are different from every other step's, in either chapter
}

// The level a part of the game opens at, read from the building data, so the
// lessons and the Build menu can never disagree.
const firstLevel = (test: (type: BuildingType) => boolean) =>
  Math.min(...BUILDING_TYPES.filter(test).map((type) => type.unlockLevel))
// A factory: an industry building that makes products (not, say, a Coal Mine).
const isFactory = (type: BuildingType) => type.category === 'industry' && type.factory !== undefined
export const HARBOR_LEVEL = firstLevel((type) => type.harbor === true)
export const FACTORY_LEVEL = firstLevel(isFactory)
const has = (city: City, test: (type: BuildingType) => boolean) => [...city.all()].some((b) => test(b.type))

// In the order they usually open; if two are waiting, the first goes first.
export const LESSONS: Lesson[] = [
  {
    id: 'taxes',
    opened: (world) => world.paidTaxes,
    steps: [
      {
        id: 'taxes-books', // done when the tax books open (Game reports it)
        text: '🧾 Your town has paid its first tax. Tap the 📅 date in the top bar to open the tax books.',
      },
      {
        id: 'taxes-day',
        text: 'Shops collect sales tax from their customers and send it in every quarter. On Tax Day, after December, the town pays income and property tax. Keep some 🪙 by: an unpaid bill becomes debt, with a penalty every month.',
        info: true,
      },
    ],
  },
  {
    id: 'harbor',
    opened: (world) => world.level >= HARBOR_LEVEL,
    steps: [
      {
        id: 'harbor-pier',
        text: '⚓ The harbor is open! Tap 🔨 Build → ⚓ Harbor and put a Fishing Pier on the shore, facing the sea.',
        doneWhen: (e) => e.kind === 'added' && e.building.type.id === 'fishing-pier',
        alreadyDone: (city) => has(city, (type) => type.id === 'fishing-pier'),
      },
      {
        id: 'harbor-fish',
        text: "Once it's built, the pier's boat brings home 🐟 fish as well as 🪙 coins. A Fish Market or the Farmers' Market sells them, and more of the harbor opens as you level up.",
        info: true,
      },
    ],
  },
  {
    id: 'factories',
    opened: (world) => world.level >= FACTORY_LEVEL,
    steps: [
      {
        id: 'factories-build',
        text: '🏭 Factories are open! Tap 🔨 Build → 🏭 Industry and put up a Cannery beside a road.',
        doneWhen: (e) => e.kind === 'added' && isFactory(e.building.type),
        alreadyDone: (city) => has(city, isFactory),
      },
      {
        id: 'factories-batch',
        text: "Once it's built, tap it to start a batch: 📦 10 goods make 🫙 5 preserves. A Deli sells them for more than the goods were worth.",
        info: true,
      },
    ],
  },
]

const lessonById = (id: LessonId) => LESSONS.find((lesson) => lesson.id === id)!
const isLessonId = (id: unknown): id is LessonId => LESSONS.some((lesson) => lesson.id === id)

// The second chapter in a save: the lessons finished, skipped or not needed,
// and the one under way (its id, and the index of its step on the card).
export interface LessonsSave {
  done: LessonId[]
  current?: { id: LessonId; step: number }
}

export interface TutorialSave {
  step: number // index into TUTORIAL; TUTORIAL.length when finished
  skipped: boolean
  // Ids of steps the player did before the coach asked (say, harvesting
  // while the coach was still asking for the rent). Saves from before this
  // was added don't have it, which means none.
  early?: string[]
  // The second chapter. Saves from before it don't have this; what that
  // means is in Tutorial.load.
  lessons?: LessonsSave
}

export class Tutorial {
  step = 0
  skipped = false
  private events = new Emitter<void>()
  // Later steps already done, out of order: skipped when the coach gets to them,
  // so it never asks for something you've done ("harvest" with the plot already empty).
  private early = new Set<string>()
  // The second chapter: lessons finished, skipped or not needed, and the one
  // under way (null when none is).
  private lessonsDone = new Set<LessonId>()
  private lesson: { id: LessonId; step: number } | null = null
  // How to look at the player's level and the taxes (set by follow). Until
  // it's set, no lesson can start: a Tutorial on its own is the first chapter.
  private world: (() => LessonWorld) | null = null
  private lessonStarts = new Emitter<LessonId>()

  private city: City

  constructor(city: City) {
    this.city = city
    city.onChange((e) => {
      if (this.current?.doneWhen?.(e)) this.advance()
      else this.noteEarly((step) => step.doneWhen?.(e) === true)
    })
  }

  // GameState calls this once the player and the taxes exist: from then on a
  // lesson can start, when a level-up or a tax payment opens its part of the game.
  follow(player: Player, taxes: Taxes) {
    this.world = () => ({ level: player.level, paidTaxes: taxes.hasPaid })
    player.onChange((e) => e.kind === 'levelUp' && this.startDueLessonNow())
    taxes.onChange((e) => (e.kind === 'remitted' || e.kind === 'taxDay') && this.startDueLessonNow())
  }

  onChange(listener: () => void) {
    this.events.on(listener)
  }

  // Told the id of each lesson as it starts (GameState uses it to put away
  // the tip about the same thing, since the lesson covers it).
  onLessonStart(listener: (id: LessonId) => void) {
    this.lessonStarts.on(listener)
  }

  // Is the first chapter still going (not finished, not skipped)?
  get inFirstChapter(): boolean {
    return !this.skipped && this.step < TUTORIAL.length
  }

  // The lesson on the coach's card, if one is (null during the first chapter).
  get currentLesson(): LessonId | null {
    return this.inFirstChapter ? null : (this.lesson?.id ?? null)
  }

  // The step on the coach's card: the first chapter's, else the lesson's, else none.
  get current(): TutorialStep | null {
    if (this.inFirstChapter) return TUTORIAL[this.step]
    if (!this.lesson) return null
    return lessonById(this.lesson.id).steps[this.lesson.step] ?? null
  }

  // For steps the UI completes (opening a screen, pressing "Got it").
  complete(id: string) {
    if (this.current?.id === id) this.advance()
    // Opening Quests before the coach asks counts too. ("Got it" steps can't
    // be done early: their button only shows while they're the current step.)
    else this.noteEarly((step) => step.id === id && !step.info)
  }

  // Remember any later step of the first chapter that `matches` (it was just
  // done, ahead of time). Lessons don't need this: each checks what's already
  // done (alreadyDone) as it gets to a step.
  private noteEarly(matches: (step: TutorialStep) => boolean) {
    if (!this.inFirstChapter) return // skipped or finished: nothing to remember
    for (let i = this.step + 1; i < TUTORIAL.length; i++) {
      if (matches(TUTORIAL[i])) this.early.add(TUTORIAL[i].id)
    }
  }

  // The card's skip button: during the first chapter it skips all of it;
  // during a lesson, just that lesson (the next one still comes when its
  // part of the game opens).
  skip() {
    if (this.inFirstChapter) this.skipped = true
    else if (this.lesson) this.finishLesson()
    else return
    this.moveOn()
  }

  // Help → "Replay the tutorial": the first chapter again from the start. A
  // lesson under way waits on until the first chapter is over again.
  replay() {
    this.step = 0
    this.skipped = false
    this.early.clear()
    this.emit()
  }

  toSave(): TutorialSave {
    return {
      step: this.step,
      skipped: this.skipped,
      // `early` is only written when there's something in it, so most saves look just as before.
      ...(this.early.size > 0 ? { early: [...this.early] } : {}),
      // `lessons` is always written, even with nothing in it: a save without
      // it is one from before lessons, which load treats differently.
      lessons: { done: [...this.lessonsDone], ...(this.lesson ? { current: { ...this.lesson } } : {}) },
    }
  }

  load(save: TutorialSave) {
    this.step = save.step
    this.skipped = save.skipped
    // Older saves have no `early`; anything that isn't a list of names is ignored rather than trusted.
    this.early = new Set(Array.isArray(save.early) ? save.early.filter((id) => typeof id === 'string') : [])
    this.loadLessons(save.lessons)
    this.startDueLesson()
    this.emit()
  }

  // The lessons from a save. (Called after the town, the player and the taxes
  // are loaded: SaveSystem loads the tutorial after them.)
  private loadLessons(saved: LessonsSave | undefined) {
    this.lessonsDone = new Set()
    this.lesson = null
    // Anything that isn't what we wrote (a damaged or hand-made file) counts
    // as missing, rather than being trusted.
    if (saved && typeof saved === 'object' && Array.isArray(saved.done)) {
      for (const id of saved.done) if (isLessonId(id)) this.lessonsDone.add(id)
      const under = saved.current
      if (under && isLessonId(under.id) && !this.lessonsDone.has(under.id) && Number.isInteger(under.step) && under.step >= 0) {
        this.lesson = { id: under.id, step: under.step }
      }
      this.settleLesson()
      return
    }
    // A save from before lessons: whatever is open already, the player found
    // without one, so those lessons aren't needed. (Parts that open later
    // still get theirs.)
    const world = this.world?.()
    if (world) for (const lesson of LESSONS) if (lesson.opened(world)) this.lessonsDone.add(lesson.id)
  }

  private advance() {
    if (this.inFirstChapter) {
      this.step++
      // Pass over steps done early, or already done some other way.
      while (this.inFirstChapter && (this.early.has(TUTORIAL[this.step].id) || TUTORIAL[this.step].alreadyDone?.(this.city))) this.step++
    } else if (this.lesson) {
      this.lesson.step++
    }
    this.moveOn()
  }

  // After the card changes: tidy up the lesson, start the next one if its
  // time has come, and tell the coach (and the autosave).
  private moveOn() {
    this.settleLesson()
    this.startDueLesson()
    this.emit()
  }

  // A level-up or a tax payment: if it opened a lesson's part of the game,
  // and the coach is free, the lesson starts now.
  private startDueLessonNow() {
    if (this.startDueLesson()) this.emit()
  }

  // Start the first lesson that's waiting (its part of the game is open, and
  // it isn't done), unless the first chapter or another lesson is under way.
  // Says whether it started one (so whoever asked knows to tell the coach).
  private startDueLesson(): boolean {
    if (!this.world || this.inFirstChapter) return false
    let started = false
    while (!this.lesson) {
      const world = this.world()
      const next = LESSONS.find((lesson) => !this.lessonsDone.has(lesson.id) && lesson.opened(world))
      if (!next) break
      this.lesson = { id: next.id, step: 0 }
      started = true
      this.lessonStarts.emit(next.id)
      // If every step were already done, it finishes at once and the loop
      // looks for the next one.
      this.settleLesson()
    }
    return started
  }

  // Pass over the lesson's steps that are already done (say, the Fishing
  // Pier was built before the lesson got to it). A lesson with no steps left
  // is finished.
  private settleLesson() {
    if (!this.lesson) return
    const steps = lessonById(this.lesson.id).steps
    while (this.lesson.step < steps.length && steps[this.lesson.step].alreadyDone?.(this.city)) this.lesson.step++
    if (this.lesson.step >= steps.length) this.finishLesson()
  }

  private finishLesson() {
    if (!this.lesson) return
    this.lessonsDone.add(this.lesson.id)
    this.lesson = null
  }

  private emit() {
    this.events.emit(undefined)
  }
}
