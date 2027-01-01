# Architecture

How Hearthvale's code is organized, and why. Read this before changing
something that crosses file boundaries.

## The big idea: state, views, input

The game is split into three kinds of code that only talk to each other in
fixed directions:

```
          ┌──────────── input ────────────┐
          │ CameraController  Builder  Hud │   turn clicks into requests
          └──────────────┬────────────────┘
                         │ calls methods (place, move, collect, …)
                         ▼
          ┌──────────── state ────────────┐
          │ City Player Services Clock    │   the rules and the data
          │ Taxes  (+ pure rule modules)  │
          └──────────────┬────────────────┘
                         │ emits events (added, coins, taxDay, …)
                         ▼
          ┌──────────── views ────────────┐
          │ CityView LandView PeopleView   │   draw what the state says
          │ IncomeView  Hud                │
          │ TaxPanel TownPanel LandPanel   │
          │ CropPicker  LevelUpPanel       │
          └───────────────────────────────┘
```

- **State** (`City`, `Player`, `Services`, `GameClock`, `Taxes`) knows the rules and holds the data.
  The rules themselves are pure functions and data in modules beside them:
  `buildings.ts`, `crops.ts`, `land.ts`, `progression.ts`, `utilityRules.ts`, `taxRules.ts`.
  It never touches three.js or the DOM, so it can be unit tested in plain Node
  (`*.test.ts`) and saved as plain JSON.
- **Views** listen for state events and update the screen. They never change
  the game themselves.
- **Input** turns pointer and keyboard events into calls on the state.

This one-way flow is the same idea behind React, Redux and most game engines'
"model / view" split. The payoff: when the coin count changes, nobody has to
remember to update the counter, the catalog's greyed-out buttons and the tax
panel. Each of them is listening for `coins` and updates itself.

`GameState.ts` creates every game system, and nothing that draws: it's the
whole game without a screen, which is what the save and the tests use.
`Game.ts` puts the views and windows on top of it and runs the frame loop.
If you want to know how two parts connect, start with those two.

## Systems and who owns what

No file owns rendering, economy, quests, saving and the interface at once.
Each responsibility has one home:

| Responsibility | Where | What it does |
|---|---|---|
| Grid | `grid.ts`, `CameraController.ts` | Tile ↔ world coordinates (`tileToWorld`, `worldToTile`, footprints, lots); screen → ray → ground → tile |
| PlacementSystem | `PlacementSystem.ts` | Can this building go here: unlocks, coins, one-of-a-kind, rating, room for residents, footprint, owned land, collisions, road warning. One answer, with reasons, for the build menu and the builder. (`City.canPlace` is the footprint part, which City also uses to protect its own state.) |
| EconomySystem | `Economy.ts` (`city.economy`) | Coins, goods and debt: spending, income, bills, awards, expenses, deliveries. Enforces "never negative" in one place |
| ProductionSystem | `ProductionSystem.ts` (`city.production`) | Collecting, restocking, planting, harvesting, clearing, finishing construction, upgrading, all from timestamps. `production.ts` turns time into a display state |
| Projects | `projects.ts` | Actions that need several systems (materials + coins + level): finish, upgrade, buy land. Quotes say what they'd cost and whether they'd work, from the same checks |
| QuestSystem | `quests.ts` + `src/data/quests.json` | Tracks objectives from events (City, Taxes, Collections, Neighbors, Player) |
| ProgressionSystem | `progression.ts` (rules), `Player.ts` (state) | XP, levels, energy, level-up rewards paid once |
| UnlockSystem | `UnlockSystem.ts` | What's available: buildings, crops and features by level |
| SaveSystem | `SaveSystem.ts` (what's in a save, restore order), `save.ts` (storage, versions, backups, files), `saveVault.ts` (the copy and backups in IndexedDB) | Serializes and restores every system |
| EventBus | `events.ts` (`Emitter`) | Each system has a typed channel for its own events (`placed`/`added`, `collected`, `harvested`, …); others subscribe. Typed channels, rather than one global bus, make each system's dependencies visible in its imports |
| UI panels | `src/ui/` | Show state and send commands. They ask the systems (`placement.check`, `upgradeQuote`, `landQuote`, `production.payout`) rather than working out rules themselves |

The other systems follow the same pattern: `Services` (utilities, location
bonuses, the rating), `Taxes`, `Docks`, `Inventory`, `Collections`,
`Neighbors`, `Tutorial`, `GameClock`.

`Tutorial` listens to City events (and the UI reports screens opened): the
current step moves on when its event comes. An event for a *later* step is
remembered (`early`, saved with the tutorial) and that step is skipped when
the coach gets to it, so doing things in your own order never leaves the
coach asking for something already done.

Its second chapter is `LESSONS`: one per bigger part of the game (taxes,
the harbor, factories), each with an `opened` test and its own steps.
GameState calls `tutorial.follow(player, taxes)`, so a level-up or a tax
payment can start a lesson. `current` is the first chapter's step while it
lasts, else the lesson's, so everything that waits for the coach (the tip
card, which shares its spot) waits for lessons too, with no changes. The
daily gift waits only for the first chapter (`inFirstChapter`): a lesson
card left up for days mustn't hold it back. A lesson starts only when the
coach is free, one at a time, in `LESSONS` order, and passes over a step
already done (`alreadyDone`, checked at each step rather than remembered as
`early`). When a lesson starts it puts away the tip of the same name
(`onLessonStart` → `tips.dismiss`). How saves from before lessons are read
is in [DATA_MODEL.md](DATA_MODEL.md#the-tutorials-lessons-tutoriallessons).

## Screens and windows

The HUD (`ui/Hud.ts`) is a top bar of stat chips, each also a button, and a
bottom toolbar. On a desktop the top bar is one row; on a phone it's two: the
counters wrap on the left while the round buttons sit in two rows of three on
the right (`style.css`, under 440px), which `scripts/topbar-check.mjs`
measures. Their icons are the game's own (`ui/icons.ts`), so they look the
same on every device, where emoji differ from one brand of phone to the next.
The small round buttons are one-color SVG drawings; everything else is a little
3D picture ([the pictures](#the-pictures), below). The game's words and data
still hold ordinary emoji: `el()` and `setText()` pass text through
`withIcons()`, which swaps each one for its picture, with a label for screen
readers. Text outside them (tooltips, `<option>`s) can't hold a picture, so it
avoids emoji. Everything else is a **Sheet** or a **Modal** (`ui/Sheet.ts`):

- A Sheet slides up from the bottom (a drawer on the right on wide screens)
  and leaves the city visible. Only one is open at a time, and tapping the map
  closes it: `Builder.interceptClick` asks `Sheet.closeCurrent()` first.
- A Modal is centered over a dimmed map, for level-ups, Tax Day and welcome back.

Selecting works through Builder: tapping a building runs its *quick action*
(`hasQuickAction`: collect, harvest, plant, restock, finish, unload) if it has
one, and otherwise selects it. Selection shows the `ContextMenu` (an HTML label
in the 3D scene, like the bubbles) and an outline; **Details** opens the
`BuildingPanel` sheet, which redraws twice a second for its timers.

Placing is two steps: tap to put a ghost down, then ✓ to buy (Builder's
`pending` tile). Restoring a stored building uses the same flow with a
`restore` mode.

The build menu's pictures are drawn by three.js (`ui/thumbnails.ts`): one
small offscreen renderer draws each model once and keeps a data URL. Each
building object exposes `userData.ready`, a promise for when its model has
loaded. What has no model of its own gets a little scene (`pictureOf`): a
road is drawn by a `RoadView` of its own over a pretend town holding just
three road tiles in a row (`ROAD_PICTURE_TILES`, the middle one where the
lamps and the highway's gantry go), whose meshes are freed after the
drawing; the Stone Path is three of its tiles; the Dock adds PortView's
`harborPicture` (the quay's office, lamps and crane rails from the same
`dressQuay` the town uses, the crane, seven containers and a strip of sea).

## Construction, stock, upgrades and storing

- **Construction.** A building with `build` data starts with
  `construction: { endsAt }`. City treats it as not built: no income, no
  storage, no utility use, no bonuses. When the timer is done, `projects.ts`
  `finishConstruction` checks the materials, uses them from the `Inventory`
  (getting their cost) and calls `City.finish`, which emits `finished`.
- **Stock.** Shops have `stock` and `stockCapacity`. Sales take goods from the
  shop's own stock; `City.restock` moves goods from town storage onto the
  shelves. (For taxes that's a move within inventory, not a sale.)
- **Upgrades.** `level` (1–3) multiplies income, residents, utility use and
  shelf space by `levelFactor` (1, 1.5, 2). `upgradeBuilding` checks player
  level, coins and materials, then `City.upgrade` emits `upgraded` with the
  full cost.
- **Storing.** `City.store` moves a building from the map to a `stored` map
  (same object, same id), emitting `stored`; `restore` puts it back. Because
  the id survives, the tax record (`Taxes.assets`) survives too, and because
  `Taxes.accrue` only looks at buildings on the map, a stored one pays no
  property tax and isn't depreciated.

## Inventory, collections and quests

- **Inventory** keeps stacks of items (materials and collectibles) with a
  count *and a cost*, like goods. Using materials returns their average cost,
  which becomes part of the building's basis.
- **Collections** listens to City: collecting, harvesting, unloading and
  finishing each have a chance to find an item from their set (it picks among
  the items you have fewest of). Handing in a set pays a prize through
  `city.economy.award` (taxable), plus XP and energy. Its random function is
  injectable for tests.
- **Quests** keeps lifetime **stats** counted from events. A "do X" task
  compares a stat with its value when the quest started; a "have X" task looks
  at the town. Up to three quests are active; finished ones wait to be claimed.
  **Achievements** are tiers on the same stats.

## Production states, roads and debt

- `production.ts` turns a building and the time into one state (building,
  idle, producing, ready, blocked with a reason). Bubbles, the info card and
  details all ask it, so they can't disagree.
- Shops have `requiresRoad`. `City.hasRoadAccess` applies one rule (a road on
  a tile touching a side), `isOperating` gates sales, and `cutOffBy(road)`
  lists what removing a road would disconnect.
- Coins never go below zero. `economy.bill()` pays what it can and adds the
  rest to `debt`; `economy.adjust` sends income to the debt first and throws if
  spending would go negative (every purchase checks first, so that's a bug).

## Rating, landmarks, sound and saves

- `cityRating.ts` adds up six parts from the town (`Services.rating()`); the
  Town window shows each. Landmarks have `unique`, `minRating` and
  `townBonus`; `PlacementSystem.check` is the one check for room, one of a
  kind and rating, used by the build menu and placement alike.
- `sound.ts` synthesizes every sound with Web Audio oscillators and envelopes;
  Game plays them from events. A note can be `'noise'` (a hiss through a
  band-pass filter: the poof, the pat) and can glide to another pitch (the
  UFO). The same sound asked for again within 0.08 s is skipped. Town sounds
  are separate: `ambienceMix` turns daylight (1 minus the window glow),
  season, snow cover and rain into levels for the sea, wind, birds and
  crickets; Game sets the mix every frame (the Sound acts only on a real
  change). The sea and wind are looping hisses with a slow swell; birds and
  crickets are calls picked four times a second, more often the louder they
  are. `hourStruck` finds the moment the shown hour passes a whole hour,
  small steps only, so the Settings time-lapse never sets it off; Game then
  rings `chimeNotes(hour)` if a Clock Tower is built. Settings →
  `townSounds` switches all of it, chime included.
- `readSave` returns the newer of localStorage's save and IndexedDB's copy,
  nothing, or a problem; an unreadable save is moved to a backup key instead
  of being discarded. `importProblem` checks a file through `upgradeSave`
  before anything is stored (see "Two places, and backups" under Saving).
- Quests and achievements are JSON (`src/data/quests.json`): "have X" tasks are
  data (`{ "building": "bakery" }`), measured by `quests.measure`.

## Balance

Prices, timers, unlock levels and rewards live in the catalogs
(`buildings.ts`, `crops.ts`) and the rule modules. `balance.ts` works out a
worksheet from them (payback, coins per minute and per energy, the mechanic
each level introduces), which `npm run balance` writes into
[BALANCE.md](BALANCE.md), and `balance.test.ts` checks the design principles
against it. `safetyNet.ts` is the one rule that exists only for balance: the
county grant for a town that couldn't otherwise recover.

## Events

State objects use a tiny observer pattern: `onChange(listener)` registers a
function, and `emit(event)` calls them all. Events are TypeScript
*discriminated unions*: each has a `kind`, and TypeScript narrows the type
inside `switch (event.kind)`.

| Source | Event | Fired when | Who listens |
|---|---|---|---|
| City | `added` | a building is placed or loaded | CityView (creates the 3D object), Taxes (opens an asset record) |
| City | `moved` | a building moves | CityView |
| City | `removed` | a building is demolished | CityView, IncomeView, Taxes (stops taxing it) |
| City | `collected` | income is collected | IncomeView (pop-up), Taxes (records income, adds sales tax) |
| City | `planted` | seeds go into a farm plot | IncomeView (seed cost pop-up), Taxes (farm expense) |
| City | `harvested` | a ripe crop is harvested | IncomeView (pop-up), Taxes (farm income) |
| City | `cleared` | a withered crop is cleared | IncomeView (pop-up) |
| City | `award` | prize coins are given (a level-up reward) | Taxes (other income) |
| City | `expense` | a running cost is paid (utility upkeep) | Taxes (operating expense) |
| City | `land` | a lot is bought, or a save loaded | LandView (ground and signs) |
| City | `goods` | the goods in storage change | Hud (goods line) |
| City | `goodsIn` | bought goods are unloaded | Taxes (inventory and its cost), Player (energy, XP) |
| City | `coins` | the coin balance changes | Hud (counter, catalog), TaxPanel, LandView (sign affordability) |
| Services | `changed` | the utility report changed | Hud (utility line), TownPanel |
| Services | `shortage` | utilities just started falling short | Game → Hud warning toast |
| Player | `xp` | XP is earned | Hud (level and bar), Game → IncomeView "+2 ⭐" pop-up |
| Player | `levelUp` | a new level is reached | Game → LevelUpPanel, Hud (unlocks catalog items) |
| Player | `energy` | energy is spent, refilled or loaded | Hud, autosave |
| Taxes | `salesTax` | sales tax is collected on a sale | Game → IncomeView pop-up |
| Taxes | `remitted` | quarterly sales tax is sent | Game → Hud toast |
| Taxes | `taxDay` | the yearly return is filed | Game → TaxPanel report |
| Taxes | `penalty` | a late penalty is charged | Game → Hud toast |
| Taxes | `changed` | anything in the books changed | TaxPanel, autosave |
| City | `finished` | construction is finished | CityView (site → building), Taxes (in service, materials into basis), Player (XP), Quests, Collections |
| City | `restocked` / `upgraded` | a shop's shelves were filled / a building went up a level | IncomeView, Taxes (upgrade into basis), Player (XP), Quests |
| City | `stored` / `restored` | a building went into the inventory / back on the map | CityView, Services, Builder |
| Inventory | `items` / `used` | items changed / materials were used | InventoryPanel, CollectionsPanel, autosave |
| Collections | `found` / `completed` | an item turned up / a set was handed in | Game → pop-up or toast, Quests |
| Quests | `questDone` / `claimed` / `achievement` | quest progress | Game → toast and Quests badge, QuestsPanel |

Order matters in one place: listeners must be registered **before** the town is
loaded, or they miss the `added` events. `Game`'s constructor creates the views
first and loads the save last.

## The frame loop

`renderer.setAnimationLoop` calls `Game.tick()` once per screen refresh:

1. Work out `dt`, the real milliseconds since the last frame.
2. `clock.advance(dt)` moves the calendar forward. For each month that just
   ended, `services.endOfMonth()` pays the utilities' running costs, then
   `taxes.endOfMonth(month)` runs: property tax and depreciation accrue,
   the quarter's sales tax is sent, and in December the return is filed.
3. The time of day (`timeOfDay.ts`) catches up with the clock and hands its
   look to the lights, the sky (`WeatherView`), the windows
   (`setWindowGlow`), the street lamps (`RoadView.setGlow`) and the few
   unlit things (foam, sea, rain, smoke) that would otherwise glow at night.
   Then the lights (`lighting.ts`) move to stay over the point the camera looks
   at, so the shadow box (sharp, but only ~48 tiles wide) covers what's on
   screen. They turn with the view too: the sun always shines from the
   screen's left, so shadows fall to the right where you can see them.
4. `cityView.update(now)` swaps a farm plot's crop model when its look
   changes (sprout → young → grown → ripe → withered), springing the new one
   up, and plays the pops, bounces and shrinking-away of buildings.
5. `peopleView.update(dt)` moves the walking residents.
6. `incomeView.update(now)` adds, changes or removes bubbles (coins, plant,
   harvest, withered) and refreshes the info card countdown.
7. `hud.update(clock, now)` refreshes energy (it refills with time, so it's
   checked every frame), the date and the month progress bar.
8. Draw the 3D scene (straight to the screen, or through the miniature look
   if it's switched on), then the HTML labels on top.

Nothing in the game "ticks down". Timers are stored as **timestamps**
(`readyAt`) and compared with the current time. That's cheaper, survives the
tab being in the background, and makes offline progress automatic.

## Time and the device clock

Every timer is a timestamp from the device clock (`Date.now()`). There's no
server, so nothing checks the clock: changing it changes the timers. That's a
deliberate trade-off for a local, offline game, and nothing breaks if the clock
goes backward; timers just take longer.

## Two kinds of time

| | Real time (`Date.now()`) | Play time (`GameClock`) |
|---|---|---|
| Used for | Income timers (`readyAt`), crops (`plantedAt`), energy (`energyAt`) | The calendar: months, quarters, Tax Day |
| Runs while the game is closed? | Yes, so rent is waiting and crops grow (or wither) while you're away | No |
| Why | Matches the genre: come back later and collect | Otherwise a week away would mean 800 years of tax bills |

Because everything on real time is a timestamp, coming back after a day
needs no catch-up simulation: asking each timer about *now* is the catch-up.
`offline.ts` only *counts* what's waiting for the "Welcome back" window
(shown when a save is at least 5 minutes old, or a hidden tab comes back
after 5 minutes). A crop counts as "withered while you were away" if its
wither time falls between when you left and now.

`GameClock` also caps each step at 250 ms, so a stalled browser can't skip
months in one frame, and has a development-only `speed` multiplier (`?speed=60`).

The time of day is a third kind: the **real** hour on the player's clock
(`timeOfDay.ts`), so an evening game has a sunset and a late one a moonlit
night. It's only looks, so nothing in the game depends on it. Play time
couldn't drive it: a game month passes in minutes, which would make day and
night flash by. Settings can hold it at day, golden hour or night instead.

### The seasons: the real calendar too

The season is the **real** date's as well (`seasons.ts`): northern seasons,
winter from December to February, the same calendar as the festivals
(`eventData.ts`). Settings → Season can hold one instead (`SeasonChoice`:
`'calendar'` or a season), which is what the old Snow mode switch became:
a save with `snowMode: true` loads holding winter. Play time couldn't drive
this either: a season would last three minutes. So the date chip shows two
calendars side by side, the town's quick one (for taxes) and, after a thin
line, the player's season.

- **Crops** (`GameState.season(now)`, wired into `ProductionSystem.season`):
  a crop planted in its season gets `inSeason: true` on its `PlantedCrop`.
  `growSecondsOf` makes it ripen 20% sooner, and the harvest is 25% bigger.
  It's settled when the crop goes in, from the planting's own timestamp, so
  a change of season later (or a different date in a test) can't change a
  crop already growing, and tests that plant at fixed times are always in
  the same season. A `City` on its own has no seasons (`season` returns
  `null`).
- **Looks** (Game's `applySeason`, on any settings change and every 30
  seconds, since the calendar's season turns at midnight): `WeatherView.setSeason`
  picks the season's shower schedule (`SEASON_WEATHER`) and snow in winter;
  `LandView.setSeason(yearPosition(...))` tints the grass (`grassTint`) and
  turns the leaves in fall (`leafTurn`, one shader value shared by every
  model's leaves, plus a repaint of the round trees' crowns); and the Hud
  shows the season. Each only does anything when its value changes, so
  nothing runs per frame, and there are no new meshes: the tints are colors
  and shader values, and winter's two extra draw calls (the snow on the
  ground and the flakes) are the old Snow mode's. Winter is still cheaper
  to draw than summer: the flowers under the snow aren't drawn at all.

## 3D rendering

- **Color:** every home gets one of eight color schemes (`HOME_SCHEMES` in
  `models.ts`), picked from its id so it never changes. The model pack paints
  all houses from one palette texture; for each scheme we copy the texture and
  repaint the roof and wall swatches, so the models are untouched and each
  scheme costs one small texture. (`repaintSwatches` works on either kind of
  palette picture, `PALETTE_GRIDS`: Kenney's 16 × 4 or our 16 × 8.) Owned grass alternates two greens (vertex
  colors), and `scenery.ts` scatters trees, bushes and flowers over land the
  town doesn't own, drawn with instancing so hundreds cost about one draw each.
  They grow in groves and meadows, not evenly: two smooth "value noise" maps
  (`woodland` and `meadow`, from `patchNoise`) set the chances, and LandView
  tints the countryside's ground with the same maps (darker under the woods,
  lighter in the meadows), under a faint grass-blade texture.
- **Shadow bias:** without `shadow.bias` and `normalBias`, surfaces shadow
  themselves in a speckled pattern ("shadow acne") that grays out colors.
- **Contact shadows:** `contactShadows.ts` darkens the ground softly round the
  foot of every building (not roads, plots or decorations), sized from each
  model's measured outline (`CityView.baseOf`), so buildings look grounded
  even with the sun's shadows off. One InstancedMesh with a small shader that
  fades the shade by distance from the outline in tiles, so the soft band is
  the same width round every building.
- **Soft shadows:** `PCFShadowMap` with the sun's `shadow.radius` (lighting.ts)
  blurs each shadow's edge. (three.js dropped `PCFSoftShadowMap`; asking for
  it quietly gave hard edges.)
- **Corner shading, baked:** `occlusion.ts` darkens each model's corners
  once, when `loadModel` loads it: for every vertex, a fan of 12 short rays
  (`occlusionMath.ts`, through a tree of boxes round the triangles) counts
  how much of the model is close by, plus a darker foot where walls meet the
  ground. The answer is multiplied into the vertex colors (materials get a
  copy with `vertexColors` on, never the original: a mesh without colors
  would draw black). It runs on up to two Web Workers (`occlusionWorker.ts`),
  so a big kit model doesn't stall the game; tests use the same code on one
  thread. Free per frame.
- **Shade where things meet, live:** at the `best` drawing quality only,
  `ambientOcclusion.ts` works out from each frame's depth what's tucked in
  next to something else (a tree by a wall, a car on the road): 12 points
  per pixel at half size, a depth-aware 4 × 4 blur, then the picture
  multiplied by it. See post-processing below.
- **Smudges under people and vehicles:** `groundShadows.ts`, one
  InstancedMesh each for PeopleView and TrafficView, refilled every frame
  (`begin`, `add`, `end`). People cast no sun shadow at all (a skinned mesh
  is dear to draw twice), and vehicles get both.
- **Mountains:** `mountainShape.ts` builds each peak from the summit down in
  rings, as a smooth toy shape: a soft top, a few broad swells (a wave round
  the mountain), soft lumps, and smooth shading. Snow is the top of the same
  surface with a wavy, dripping edge and a small step down to the rock, like
  icing; grass comes up from the foot. The Highlands' lower halves keep
  exactly to `mountainHeight` (the cable car's top station and the tunnel
  stand on them); above that they're drawn rounder and a little lower.
  Beyond the world's edge, LandView lays a coarser copy of the
  countryside (same colors, texture and seasons), so there's no seam.
- **Time of day:** `timeOfDay.ts` pins five complete looks (night, dawn, day,
  golden hour, dusk: light colors and strengths, the sun's height, the sky,
  how lit the windows are) to hours, and blends between the two either side
  of the clock's hour, so the light changes too slowly to notice. Midday is
  exactly `lighting.ts`'s constants. A new choice in Settings plays like a
  time-lapse, forward through the hours, in about two seconds.
  `WeatherView` multiplies whatever sky that gives by its rain and winter
  tints (worked out from the old daytime colors), and reports `dimming` for
  the lights.
- **Lit windows:** buildings are painted from palette textures, and the
  window glass is one swatch (Kenney's kits: column 11, row 1 of 16 × 4; our
  Blender kit: `glass` and `glassdark`). `windowGlow.ts` gives each building
  material an emissive map, a 16 × 4 (or 16 × 8) `DataTexture` with one pixel
  per swatch, white only for the windows, so only the glass glows. Code-built
  glass (the kit's `window` finish, placeholder window colors) glows all over.
  Every window material shares ONE emissive `Color` object, so
  `setWindowGlow` brightens them all with no list of materials to keep up to
  date. The build menu's pictures switch it off while they're drawn.
- **Street lamps:** `RoadView` notes every lamp's head while drawing the
  roads, brightens the bulbs at night (`setGlow`), and hands the heads to
  `lampGlow.ts`: an additive pool of light on the road under each lamp (one
  InstancedMesh) and a halo round each head (one `Points`). Real lights would
  cost every pixel the work of every lamp. Vehicles' headlights, the pool of
  light ahead of them and their red taillights work the same way
  (`vehicleLights.ts`, listed by TrafficView every frame).
- **Post-processing (off unless wanted):** `postEffects.ts`. With the live
  shade (`best` quality) or the miniature look (Settings, `tiltShift.ts`) on,
  `Game.draw` sends each frame through an `EffectComposer`: the scene is
  drawn into an off-screen picture (half-float), then the shade, then the
  tilt-shift blurs (twice sideways and up and down, more the further from the
  middle line), then `OutputPass` tone-maps it onto the screen. For the
  miniature look alone the picture is 4× multisampled; for the shade it
  keeps depth instead and SMAA smooths the edges at the end (multisampled
  depth was slower to hand on than drawing the town). Neighbors' towns are
  drawn the same way (`Visit.render` takes the draw function). It's made
  afresh when the quality or the setting changes, resized with the screen and
  the quality governor's pixel ratio, and freed when nothing needs it.
- **Camera:** an `OrthographicCamera` at `(20, 20, 20)` relative to its target,
  looking at it. Orthographic means no perspective, so this angle gives the
  classic isometric look. `CameraController` moves the *target* to pan and
  changes `camera.zoom` to zoom. Zoomed all the way out, a wide screen shows
  60 world units top to bottom (zoom 0.4); a phone held upright may zoom
  further out, until its width shows those 60 too (`farthestZoom`).
- **Fitting a town:** 🏠 and arriving at a neighbor's call
  `CameraController.fit` with the box round the town's buildings (`townBox`)
  and how much of each screen edge the bars cover (`barInsets`, measured from
  the top bar, toolbar or visit bar, and the coach's card). `fitView`
  (`viewFit.ts`, plain math) projects the box's eight corners along the
  screen's right and up directions, picks the zoom that fits them in the free
  area (never closer than 1, never past the farthest zoom), and solves for the
  ground point to look at so the town sits in the middle of the free area,
  not of the whole screen. These zooms don't call `onMove`, which is kept
  for the player moving the view (the tutorial waits for it).
- **Picking:** to find what's under the pointer, `groundPointAt` shoots a ray
  from the camera through the pixel (`Raycaster`) and intersects it with the
  ground plane `y = 0`. `worldToTile` turns that point into a tile. We never
  raycast against building meshes: the `City` occupancy grid answers "what's on
  this tile?" instantly.
- **Grid:** tiles are 1 world unit. The map is centered on the origin, so tile
  `(x, z)` has its center at `(x − 40 + 0.5, 0, z − 40 + 0.5)`. A building's
  `tile` is its footprint's lowest corner; `footprintCenter` finds the middle.
- **Models:** `models.ts` loads each `.glb` once (a cached promise), clones it
  per building, scales it to fit the footprint (capping height so trees stay
  tree-sized) and sits it on the ground. Until it loads, or if it fails, a
  placeholder shape built from boxes and cones is used.
- **Shop fronts:** Kenney's shop models have their doors and shop windows on
  the far side (−z), so `fitToFootprint` turns the ten shops half round (a
  half turn keeps width and depth, so each still fits its lot). Then
  `shopFronts.ts` adds striped awnings over the ground floor and a sign on
  the roof's front edge showing what the shop sells, on both faces (a shop
  can face any way, so the back is often the side in view). The awnings and
  the sign are Kit shapes, built once per kind of shop (`loadShopFront`) and
  merged into one mesh, so a shop costs one more draw call (two with its
  shadow). `SHOP_FRONTS` holds where each part goes, measured on each model
  (how deep its walls are, where its roof's edge is), and the tests cast
  rays at the real model files to keep those numbers true. `shopFronts.ts`
  imports the Kit's types only and loads the Kit itself with `import()`, so
  the Kit stays in its own file, downloaded when first needed. The three
  look-alike industrial sheds (Warehouse, Recycling Center, Furniture
  Workshop) get a roof sign the same way (`SHED_SIGNS`: boxes, the recycling
  arrows, a saw), but aren't turned: their doors already face +z.
- **Model paints:** a few model files' colors are put right once, as the file
  loads (`paintModel` in `modelLoading.ts`, the table in `modelPaints.ts`,
  keyed `'kit/name'` like the chimneys). Textured Kenney models get swatches
  of their palette picture repainted (`palette.ts`: `repaintSwatches` on a
  canvas copy, `repaintPixels` the pixel arithmetic the tests run); the Nature
  Kit's plain-colored rock gets its material's color, made matte (glTF counts
  a material that doesn't say as metal). That gives every rock one
  `STONE_GREY` (also the Kit's `stonedark`), white pickets, and the three
  sheds their own walls, roofs and bands. Since it's the cached original that
  changes, scenery, the wilds, buildings and the build menu's pictures all
  agree, and the season tints (snow, fall leaves) still work on top. The
  industrial kit's palette has its swatches in another order: its top row
  isn't all black (the upside-down check looks at the row's last swatch), and
  its glass is column 9 of row 3, which `windowGlow.ts` lights as the
  `'industrial'` palette.
- **Labels:** bubbles, pop-ups and the info card are HTML elements placed by
  `CSS2DRenderer`, which converts a 3D point to screen pixels every frame. Two
  gotchas found the hard way, both commented in `style.css`:
  - It positions elements with `transform`, so margins don't move them; we use
    the separate `translate` property instead.
  - An element that is itself animating can lose clicks to the canvas below,
    so the bubble is a still button with an animated face inside.
  Labels stay the same size on screen at any zoom, so zoomed out they would
  bury a big town. Below `FAR_ZOOM` (CameraController), Game and Visit add the
  class `far` to the labels layer, and the CSS makes bubbles smaller and shows
  land-for-sale signs as small tags without prices.

## Model files and download size

Everything under `public/` ships with the game, and the offline cache (`sw.js`,
written by `scripts/serviceWorker.ts` at build time) downloads all of it on a
player's first visit, used or not, except `public/share/`: the share card's
picture and the manifest's screenshots, which only other sites and install
sheets fetch (`scripts/offlineFiles.ts`). So a model file has to earn its place:

- **Spare models stay out.** Kenney models the game doesn't use yet live in
  `assets-src/spare-models/`, not `public/`, so nobody downloads them. Copying
  one into `public/models/` is all it takes to use it.
- **The farm tractor** is the Car Kit's tractor with a front loader
  (`makeTractor` in `farmModels.ts`), with the old box tractor standing in
  while it loads. TractorView turns its wheels by the distance driven over
  each wheel's radius. Which way each wheel turns isn't written down but
  measured (`tractorWheel`): the axle is the thinnest way through the wheel's
  shape, and the right way round is the one that rolls the tractor toward its
  front. So the kit's wheels (axles along x, in a model turned a quarter) and
  the stand-in's (axles along z) both come out right.
- **Farm animals are glTF too.** Quaternius's pack came as `.fbx`;
  `assets-src/blender/animals.py` turns each into a `.glb` (run it with
  Blender, see the top of the file), keeping only the Idle and WalkSlow
  animations, at most 4 bones per point, and the colors three.js's FBX loader
  gave them. So the game has no FBX loader (52 kB less script) and the files
  are a quarter the size (3.1 MB to 0.8 MB). It was faster to draw too: the FBX
  loader cut each animal into a piece per run of faces of one color (106 for a
  cow, each a draw call, twice over with its shadow); a glTF animal is one
  piece per color (a farm with all four pens: about 1,400 draw calls to 330).
  `loadAnimatedModel` (modelLoading.ts) loads them with the shared loader and
  keeps their animations; AnimalView asks for each animal only once a pen in
  the town needs it (`packAnimalsFor`: the pen's own animal and its companion).
- **Every model is packed (meshopt).** `npm run compress-models`
  (`scripts/compress-models.mjs`, with the gltf-transform library) packs each
  `.glb` that isn't packed yet, in place: it rounds every list of numbers to
  a small whole number (*quantization*: a corner 14 bits, a palette spot 12,
  a color 8, a facing an 8-bit direction) and squeezes the lists the way
  meshopt does, which also lets the download's gzip squeeze them further. All
  182 files went from 17.8 MB to 4.9 MB, and a first visit from 19.4 MB to
  6.6 MB. Kenney's models keep their kit's shared `Textures/colormap.png` as
  a separate file (gltf-transform would put a copy inside every model, so the
  script takes it out and writes the link back). `npm run models` packs what
  Blender builds, so `public/` never holds an unpacked model; a test fails if
  one slips in.
  - **Rounded corners stay put.** Each part's corners are stored as numbers
    from −1 to 1, with the part's real size and place moved onto its node
    (a part with parts on it, like a car's body, gets a new node of its own
    for its shape). Everything that measures a model already goes through
    the nodes (`matrixWorld`), so a model measures as before to within about
    0.0001 of a tile.
  - **The game unpacks as it loads.** Code that changes corners in place
    (`loadMeshParts` and `loadStanding` moving a lamp or a tree, `mergeByMaterial`
    merging a car into one mesh per material) would break packed numbers:
    `applyMatrix4` on a −1-to-1 list wraps anything past 1 round to −1, and
    `mergeGeometries` won't merge a packed list with a plain one. So every
    loader (`loadModel`, `loadAnimatedModel`, and through it the townspeople
    in `characters.ts`) calls `unpackVertices`, which copies each packed list
    into plain decimals (bone numbers, `skinIndex`, stay whole: they pick bones,
    they don't measure anything). The download stays small; once loaded, a
    model is as it was before packing.
  - `createModelLoader()` is the one place a loader is made: it has the
    meshopt decoder, without which a packed file won't load. Tests use it too
    (`src/tests/modelFiles.ts`).
  - Blender can't read packed files either (its glTF importer has no meshopt
    decoder), so `npm run models -- --preview-only`, which pictures models
    built before, hands it plain copies made by `unpackModels`
    (compress-models.mjs) in a temporary folder (build.py's `--from`).
- **Our own models share one palette file.** Every model built in Blender
  (`assets-src/blender`) is painted from the same 512 × 512 palette, and each
  of the 48 files used to carry its own 12 kB copy. Blender's `.glb` export
  can't link to a picture file (only its `.gltf` export can), but it copies
  a picture read from a file byte for byte. So `palette_image` (hv.py) draws
  the palette once per build and saves it as
  `public/models/hearthvale/Textures/palette.png`, each model reads that file,
  and the packing step `npm run models` runs (compress-models.mjs) swaps
  every copy that matches a file in its folder's `Textures/` for a link to
  it, as Kenney's kits link to their `colormap.png`. 0.57 MB less to
  download. Rebuilt this way, every model has the same corners, triangles
  and palette as before. Because all of them read the one file, a color
  changed in `COLORS` retints every model at once, and a new color must go
  at the end (the models find colors by where the swatches sit).
- **The font: only the letters the game uses.** The `@fontsource-variable/gabarito`
  package splits Gabarito into three files (latin, latin-ext and extra), and
  importing the package declares all three, so the build made all three and
  the offline cache downloaded them. `src/font.css` declares only the latin
  file (its `url()` names the file in the package; Vite copies it into the
  build), and both the game (`main.ts`) and the Studio import it. Every
  character in the game's text is in that file, apart from a few symbols the
  test lists and leaves to the phone's own font, and `src/tests/font.test.ts`
  keeps it so. The tests read `.css` files as text, which Vitest only allows
  for the files listed in `test.css.include` (vite.config.ts); before that
  was set, the offline test's check of the styles was reading empty text.

## Farming: a state machine with no stored state

A plot's crop is stored as just `{ cropId, plantedAt }`. Its stage (empty,
growing, ripe, withered) is never saved or updated; `cropState()` in
`crops.ts` works it out from the timestamp and the crop's timings whenever
something asks. That's why crops keep growing while the game is closed, and
why there's nothing to keep in sync: the views ask for the state each frame
and only rebuild things when the answer changes.

Tapping a plot (`Builder.tap`, also used by bubbles) does whatever the stage
calls for: open the `CropPicker` on an empty plot, say how long is left on a
growing one, harvest a ripe one, clear a withered one.

Crops are drawn by `createCropObject` in `models.ts`. A plot has 4–16 plants
of a few shapes each; rather than hundreds of meshes, every shape of the same
color is merged into one geometry (`mergeGeometries`), so a whole plot is 2–4
draw calls.

## The world and land

The world is 80×80 tiles split into 8×8 lots of 10×10 (`grid.ts`); it grew
from 60×60 (6×6 lots) eastward and southward, so the starting lots (tiles
20–39) are no longer in the world's middle: their center is (−10, 0, −10).
Anything that needs "the middle of a town" asks `middleOfLots` for the
middle of its land instead of assuming (0, 0, 0). City
keeps the owned lots and what each cost; `canPlace` only allows owned tiles.
`canBuyLot` allows lots next to owned land; `land.ts` sets the rising price
and level. `LandView` draws the whole world as muted ground, owned lots as one
merged grass mesh with a grid, and a sign on every buyable lot.

## Utilities

`utilityRules.ts` turns the list of buildings into a report: population, and
for water, power and trash the supply (county + plants), demand and the
share met. `incomeMultiplier` turns that into how much of its income each
building earns. `Services` recomputes the report when buildings are added or
removed, plugs `City.incomeMultiplier` into it (so `City.collect` and
`City.harvest` pay the reduced amount, and stay testable without Services),
and pays running costs at each month's end via `city.economy.expense`.

Supply is town-wide, as if every building were connected to every pipe and
wire. That keeps it understandable; coverage areas or pipes could come later.

## Roads and community buildings

Roads are ordinary 1×1 buildings (category `road`), so placing, saving,
demolishing and taxes all work as for anything else. Two things are special:

- **Drawing.** In road mode, `Builder` sets `CameraController.paint`, so a
  one-finger drag paints tiles instead of panning. A fast drag skips tiles
  between pointer events, so `paintRoad` fills in every tile from the last
  one painted.
- **Rendering.** `CityView` gives roads an empty placeholder; `RoadView`
  rebuilds the whole network, merged into one mesh per color, at most once a
  frame after a change. Each tile's shape comes from `roadMask`, a 4-bit
  number of which neighbors are roads (bitmask autotiling).

Community buildings have an `amenity: { bonus, radius }`. `locationBonus`
(`communityRules.ts`) sums the amenities whose footprint is within `radius`
tiles of a home or shop, adds `ROAD_BONUS` if one touches a road, and caps it.
`Services` recomputes every building's bonus when anything is added, moved or
removed, and gives City two hooks:

- `incomeMultiplier(b)` = utility share × (1 + bonus): what it earns,
- `valueMultiplier(b)` = 1 + bonus: what it's worth, for property tax.

## The coast, goods and docks

- **Terrain.** `terrain.ts` defines the sea with a formula (`coastZ(x)`, two
  sine waves), not stored data, so every world has the same coast. City
  refuses to build on water; walkers won't walk on it; an all-sea lot isn't for
  sale; a building marked `onShore` (the Dock) needs two sea tiles along its
  edges. LandView draws grass up to the shore, and `coast.ts` the beach, the
  foam and the sea. They follow `shoreZ(x)`, a smooth curve through the
  staircase of whole tiles that never comes inland of it (so the rules and
  the picture agree about every land tile). The sea is colored by depth, and
  its waves are moved in its shader (`onBeforeCompile`), with no work per
  vertex on the main thread.
- **Goods.** City keeps a goods count (like coins) and a storage capacity
  (100 + each building's `storage`). `collect` on a shop with `goodsPerSale`
  needs that many goods and uses them. `harvest` puts goods into storage if the
  town has a shop, selling the rest at the market.
- **Inventory accounting.** Taxes keeps `inventory = { units, cost }`. Goods in
  (`goodsIn` from a shipment, or a harvest at no cost) add to it; each sale
  moves its share of the cost to `costOfGoodsSold` at the average cost per
  unit.
- **Docks.** `Docks` holds one shipment per dock: `orderedAt`, `arrivesAt`,
  units and cost, saved with the game. It's real-time and stored as
  timestamps, like crops. `ShipView` positions each cargo ship from those two
  timestamps alone, so a ship is in the right place even right after loading.
  Unloading calls `City.addGoods`, which takes what fits; the rest stays aboard.
- **The harbor district.** Buildings with `facesSea` stand on the shore with
  their front to the sea. `seaReach(type, tile, rotation)` (buildings.ts) is
  the strip of sea in front of one, as far out as its pier or pontoons go;
  `City.canPlace` wants it all open water, and keeps it clear of other
  harbor buildings and of offshore buildings (the Oil Refinery). If a
  building would fit turned another way, PlacementSystem says to turn it.
  The models are built with the code kit (`harborModels.ts`); what stands
  out over the water is drawn inside `Kit.offshore()`, which puts it in a
  child group marked `userData.offshore`, so CityView's contact shadow and
  the footprint test leave it out. `harbor.ts` holds where the boats tie
  up, shared by the models and `HarborView`, which sails them: a fishing
  boat's trip follows its pier's catch timer (`readyAt`), out while the
  catch is on its way and back at the jetty once it's in; the ferry and
  the Marina's yachts keep timetables worked out from the clock. A trip is
  a list of legs (back out, turn, sail along a curve, trawl round), each a
  function from a share of the way to a pose, so where a boat is depends
  only on the time, like the cargo ships. Fish is a farm product
  (`ProductionSystem.produceOf` adds the Boatyard's `fishingBonus`), so
  storage, the Farmers' Market and the farm-income tax rules take it as
  they are.

## Visiting neighbors

A visit (`Visit.ts`) is a second little world: its own `THREE.Scene`, its own
`City` filled from `planTown` (a seeded random generator, so a neighbor's town
is the same every visit for a given level), and its own `LandView`,
`CityView`, `RoadView` and `PeopleView`. It also has its own `CSS2DRenderer`,
because a label renderer only manages labels in the scene it draws: the main
one is hidden during a visit and the visit's is removed after.

You arrive with their whole town and its 🤝 bubbles fitted between the top
bar and the visit bar (`Visit.townBox`, see "Fitting a town" above); the top
bar's 🏠 (or the Home key) takes you home during a visit, like the visit
bar's Go home, rather than moving the view over their town. Going home puts
your view back exactly as it was, zoom included (`CameraController.view` and
`restore`).

While visiting, `Game.tick` keeps running your town (timers, calendar) but
draws the visit's scene instead, and `Builder.interceptClick` sends map taps
to the visit. Leaving disposes the visit's geometry, except geometry shared
with cached models (`isSharedGeometry`): clones share geometry with the
original, so disposing it would break the same buildings in your town.

`Neighbors.ts` keeps friendship and the day's progress (helps, gift, request),
reset each calendar day; `neighborData.ts` holds who the neighbors are and
what they give and ask for.

## Photo mode

Photo mode (`Game.enterPhotoMode` and `takePhoto`, `ui/PhotoBar.ts`,
`photo.ts`) leaves only the town on screen so the player can take a picture
of it. It changes nothing in the game: it only hides and blocks.

- **Hiding.** One class, `photo-mode` on the game's container, hides the top
  bar, the toolbar, the hints and the coach's card (the `.photo-mode` rules
  in `style.css`), and Game hides the labels layer (bubbles, signs, the info
  card). Toasts stay, so the game can still say where a photo went. The photo
  bar (turn, 📷 Take photo, Done) is the only control left.
- **Blocking.** `Builder.interceptClick` swallows every tap on the map, and
  `CameraController.grab` is set aside until photo mode ends, so a drag always
  pans and never picks up a building. Pinching, twisting and the camera keys
  still move the view. It can't start during a visit.
- **Taking the photo.** WebGL empties its drawing buffer once the browser has
  shown a frame (three.js leaves `preserveDrawingBuffer` off, which is
  faster), so the canvas can't be read at any old moment: `takePhoto` draws
  the scene once more and calls `toDataURL` straight after. It goes through
  `Game.draw`, so the miniature look and the live shade (at Best quality) are
  in the photo when they're on. If the quality governor had lowered the pixel ratio,
  it's raised for that one drawing (to the screen's, at most 2), so the photo
  is sharp. The bars and labels are HTML, not part of the canvas, so they're
  never in a photo, and the camera flash is added after the picture is read.
- **Handing it over** (`deliverPhoto`). A phone (a coarse pointer) that can
  share files gets the share sheet; anything else downloads
  `hearthvale-YYYY-MM-DD-HHMM.png` (`photoFileName`, the player's own clock).
  A phone only opens the share sheet while the tap that asked for it is
  fresh, so the picture is turned into a file at once (`dataUrlToBlob`)
  rather than with `canvas.toBlob`, which answers later. Closing the sheet
  isn't a failure; any other refusal downloads the file instead.
- **Keys.** P starts and ends it, and Esc ends it. P with Ctrl, Cmd or Alt is
  left to the browser (Ctrl/Cmd+P is Print), and repeats from a held-down key
  (`e.repeat`) are ignored, so holding P doesn't flick it on and off.

## Traffic, buses, trains and the army

`TrafficView` is like `PeopleView`: purely for looks, never saved, worked out
again from the town whenever roads, track or stops change. The route-finding
is in `routes.ts` as pure, tested functions: `nextTile` (wander on, turning
back only at dead ends), `reachable` and `pathToFarthest` (breadth-first), and
`Polyline`, which turns a path of tile centers into a position and heading for
any distance along it, shifted into the right-hand lane. Cars step tile to
tile; buses loop through their stops (found with A*); a train shuttles from
the station to the end of the line, the locomotive pulling out and pushing
back; the squad drills two abreast round the base's parade ground. Roads
have sidewalks along their edges (`SIDEWALK` in `roadSurface.ts`): walkers keep to
one side, cutting each corner diagonally (`PeopleView.spot`), and cars keep
to their lane inside them. `groundHeight` (roadSurface.ts) says how high
the ground is anywhere (a road's surface, a sidewalk's top), so walkers
stand on the sidewalk and vehicles on the road (`liftVehicle`) instead of
sinking in. Each Car Kit car is merged into one mesh when it loads
(`loadMergedModel`): one draw call, not five. Railway track is its own
category (`rail`, the one new mechanic at level 14) and is drawn by `RailView`
like roads; `isTrack()` covers both wherever roads and track behave alike
(drawn by dragging, removed with the picker, walkable for residents).

`FlightView` flies the airport's plane through a fixed cycle (wait, takeoff
roll, a Catmull-Rom curve round the town, landing roll, turn round) in the
airport's own coordinates, then turns and moves it to where the airport
stands. It banks the plane by how fast its heading changes.

## Feedback and ambient life ("juice")

Small effects make every action feel good, and none of them affect the game.
Each one has a reason: it shows something is working, keeps an effect after
its cause, or bridges a sudden change. `EffectsView` is a tiny particle system
(a capped pool of little meshes with
velocity, gravity, drag, growth and fade): dust when a building lands or is
removed, sparkles and confetti when it's finished or upgraded, chimney smoke,
fireworks on level-up. `flyToHud` (DOM, Web Animations API) sends coin, star
and goods icons in an arc from a building to its counter, which bumps;
they're limited to a few a second so "collect all" stays tidy. The counters
hold their old number while icons fly and roll to the new one as they land
(`Hud.hold`, `rollingNumber.ts`), so the number never changes before the
coins arrive. `CityView` adds a squash-and-stretch bounce on collecting, turns
the cranes on construction sites, springs crops up when they're planted or
grow into their next look (`sprouting`), and lets a removed or stored
building shrink away for 200 ms (`leaving`): it's out of the town at once
(no taps, shade or smoke), only its look lingers. `AmbientView` drifts soft
cloud-shadow decals across the land, flies flocks of birds in a V, puffs
dust on building sites and smoke from real chimneys: each chimney is an empty
marker object at its top (`chimneys.ts`; added by `kit.chimney()` for
code-built models and from a measured table for the Kenney files), so the
smoke leaves the chimney however the building is turned or sized. Homes puff
now and then; working buildings puff steadily (a factory only while it makes
a batch, so an idle one goes quiet), from the six stacks nearest the middle
of the view, since every puff is a draw call. The scenery's trees sway.
`CameraController` keeps a pan's speed and glides to a stop. The easing
curves are pure functions in `motion.ts`. Reduce motion turns all of it off
(the counters then change at once). It does that by cutting every CSS
animation to 0.01 ms, so anything that fades *out* must not rely on its
animation to be seen: toasts opt out (`.reduce-motion .toast`) and simply show,
still, until their timer removes them.

A few code-built buildings have moving parts of their own (`liveParts.ts`):
the Clock Tower's hands show the hour the sky shows (the real time, or the
time of day picked in Settings) and tick over each minute; the Lighthouse
sweeps a faint beam once every 8 s, fading in as the street lamps come on;
a duck and her duckling swim round the Duck Pond; the Fountain's water falls
from its bowls in sliding streaks and ripples spread across its basin. A
model is built once and every building is a `clone()` of it, which keeps
shapes but not functions, so these parts are made fresh for each building
by `createBuildingObject` (keyed by the model's address, so a Design Studio
look that replaces the model drops them) and driven by CityView like the
rides. Their shapes and materials are shared; the eight clock hands are one
`InstancedMesh` (one draw call); the beam is only made the first time it's
dark, so it's never in a build-menu picture or the ghost, and it's left out
of the building's measurements and taps. In all: 8 draw calls by day, 9 at
night. `liveParts.ts` downloads with the kit models, when a town first needs
one; what the parts follow (the hour on show, Reduce motion) lives in the
tiny `liveState.ts`, which Game sets every frame. With Reduce motion the
ducks and water hold still, the hands jump instead of ticking, and there's
no beam.

## Animals, snow and disasters

Animal pens are farm buildings with `animals` and `income`: they earn like
shops (as farm income), while `isPlot()` picks out the crop plots wherever the
code means "can grow crops". `AnimalView` walks each pen's animals to random
spots in the yard and lets them eat.

`WildlifeView` puts herds in the countryside, on land the town doesn't own
(so they move off as it buys land; the same seeded spots each time): deer
away from the mountains, goats near them, rabbits anywhere, and an eagle
circling each of the three tallest peaks. Their shapes come from
`wildlifeModels.ts`, built with the Kit (`buildWildModels`, shared through
`wildModels()`) and downloaded once the game has started. An animal is a few
pieces: a body, a head built round its neck joint (turned down by `graze`, an
angle worked out from the shape so the lowest point just reaches the grass),
and one leg shape for all four legs, hung from `hips` and swung about them,
opposite corners together; an eagle is a body and one wing shape, the left
wing the right turned half a turn. `placeAnimal` and `placeEagle` turn a pose
into a matrix for each piece, and the view puts each piece's matrices into
one `InstancedMesh` per shape (11 in all), leaving out animals outside the
camera's view: however many animals, never more than 11 draw calls (and 9
more for their shadows; the eagles cast none). With Reduce motion they stand
where they are and the eagles hold their glide. Winter's snow is `WeatherView.snow`
(set by the season): showers fall as snowflakes (points), with light flurries
between them, `snowCover` eases to 1 (or starts at 1 when the game opens in
winter), and Game hands it to `LandView.setSnow` (a white sheet just above
the grass, under roads and fields), the scenery trees and the hills. Snow
falls quietly: the rain sound is held at 0. `Disasters.ts` is the rule: damaged
buildings stop operating until repaired (`repairCost`, an operating expense),
crops on flooded tiles are lost, roads and decorations are spared; damage is
saved per building. `DisasterView` schedules and draws them (a funnel of
spinning rings with orbiting debris, a jagged bolt with a screen flash and
thunder, a rising sheet of water, a wave of instanced columns along the
coast) and asks `Disasters` what each one hits.

## The army

`Army.ts` holds the one rule that touches the books: a parade costs coins (an
operating expense), adds +10% to all rent and sales for three minutes (through
`Services.extraTownBonus`), and needs a ten-minute rest before the next; it's
saved as `army.lastParadeAt`. `ArmyView` is the life of each base, for looks:
a squad of six runs a drill (march, form up, salute while the flag is raised,
jumping jacks, push-ups, a run, at ease), easing from one part to the next;
the flag's cloth ripples vertex by vertex (still with Reduce motion); a sentry
scans from the tower; a helicopter spins up, circles the town and lands; and
during a parade the squad marches out along the roads behind a flag bearer
and a drummer and comes home when it ends. Positions on the base
(`ARMY_BASE` in models.ts) are shared with the model, and the formation and
push-up numbers (`FORMATION`, `PUSH_UP`) are tested against the real models.

The soldiers are townspeople in uniform (`soldiers.ts`, its own small
download, fetched once a base exists): five of the twelve characters whose
skin is one swatch of the atlas, given new UVs so their clothes point at
olive swatches painted into a copy of the atlas (`repaintSwatches`), their
hair dropped and a helmet joined to the head's geometry, so a soldier is
still two draws. Walking and running are the characters' own animations,
sped up to the squad's pace; the rest is the idle animation with arms set by
hand on top (`strikePose`), and props held on bones (`Character.hold`).
Until the uniforms load, simple figures stand in. The helicopter is the Oil
Refinery's model, turned to fly nose first along +x and painted from a copy
of our palette with olive where it's hazard yellow and red (`HELICOPTER_PAINT`,
checked against hv.py's color list). Out of the camera's view, soldiers aren't
drawn or animated, and smudges stand in for their shadows.

## Leisure, mountains and weather

`LeisureView` adds people having fun, for looks only: sunbathers on each
Public Beach's towels and swimmers off whichever side faces the sea, and
skiers who zigzag down the Ski Resort's mountain and ride the chairlift up.
They're the townspeople, posed: lying on their backs (`lieOnTowel`), treading
water with their shoulders at the sea's resting height (`SWIMMER`; they hold
still with Reduce motion), standing on skis, and sitting on the lift's chairs,
whose hangers rise behind their heads (`LIFT_CHAIR`). Simple figures stand in
until the characters load. The mountain's shape (`SKI_SLOPE`, `slopeHeight` in
models.ts) is shared by the model and the skiers, so they stay on the snow,
and the umbrellas and towels (`BEACH`) by the beach model and the sunbathers. `MountainView` builds the
countryside and snowy peaks beyond the world's edge once. `WeatherView` runs
the showers: a schedule from the season (`SEASON_WEATHER`: the most showers
in spring, the fewest in summer, the longest in fall), an intensity that
eases between 0 and 1, rain streaks in a box that follows the view, and
dimmer lights and a grayer sky while it rains; Game tells PeopleView
(umbrellas), LeisureView (the beach empties) and the sound (rain noise).
Changing season mid dry spell brings the next shower no later than the new
season's longest dry spell.

## People

`PeopleView` is purely visual: nothing is saved and nothing affects the
game. Homes send out about one walker per two residents (max 40). A walker
picks a destination (a shop or park half the time), finds a path with A*
(`pathfinding.ts`, through owned tiles that are empty or road, with grass
costing 2.5× a road step so paths stick to roads), walks it tile by tile,
lingers longer in parks, pauses, and goes on or goes home. If something gets built in its way,
it plans again from where it stands.

Each character comes in seven outfits (`characters.ts`): copies of its body
whose clothes point at other color swatches in the shared texture (only the
UVs differ; the rest of the geometry is shared). Anyone out of the camera's
view isn't drawn or animated, and a soft smudge under each walker stands in
for a sun shadow (`groundShadows.ts`). The same characters are the beach and
ski people (LeisureView) and, in uniform, the soldiers (ArmyView):
`makeCharacter` can be asked for a given one and outfit, and `hold` puts a
thing (a drum, a flag) on one of its bones.

## XP, levels and energy

`Player` watches City the same way `Taxes` does, so neither City nor the input
code knows these rules exist:

- `added` with `paid > 0` → XP for building (free and loaded buildings give none),
- `collected` / `harvested` → XP, and 1 energy,
- `planted` (paid) / `cleared` → 1 energy.

Energy is checked *before* an action, by the code that handles the tap
(`Builder.tap`, `CropPicker`), and spent *after* it, when City reports that
it happened. So a tap that does nothing (a building that isn't ready) never
costs energy.

Energy is stored as a value and the time it was true (`energy`, `energyAt`),
the same trick as crops: `Player.energy(now)` adds one point per full regen
period since then. When spending, the clock only moves forward by the whole
periods already counted, so partial progress toward the next point is kept.

Levels come from XP with a formula (`levelForXp`), never stored. Each new
level calls `city.economy.award`, which emits `award` so Taxes can record the
prize as income.

## Saving

### Save versions

`upgradeSave` in `save.ts` brings any older save up to date one version at a
time: 1 → 2 moves every building onto the bigger world; 2 → 3 regroups the
file into sections and adds settings and tutorial progress. Details in
[DATA_MODEL.md](DATA_MODEL.md#versions).
`save.test.ts` checks it with a real version 1 save.

`save.ts` stores one JSON document in `localStorage` under `hearthvale.save`:

The file's sections and every field are described in [DATA_MODEL.md](DATA_MODEL.md).

- **What's saved:** only data. Buildings are saved by `typeId`, not by copying
  the type, so changing a building's stats in `buildings.ts` applies to old
  saves. If a type is removed, `City.load` skips those buildings with a
  warning instead of failing. A *renamed* type goes in `RENAMED_BUILDING_IDS`
  (the Stage 4 `wheat-field` → `farm-plot` rename is the first), so old
  saves keep their buildings.
- **Additive changes don't need a version bump.** Stage 4 added `crop` to
  buildings and farm lines to the tax books; the loaders fill in defaults
  when they're missing (`crop: null`, `farmIncome: 0`), so older saves load as is.
  Stage 5 added `player`; a save without it starts at level 1 with full energy.
  Stage 9 added `inventory`, `collections` and `quests`, and building `level`,
  `stock`, `construction` and `stored`; older saves get the defaults (and the
  starting materials).
- **When:** `AutoSaver` saves one second after any change, batching bursts into
  one write, and immediately when the tab is hidden or closed (`pagehide`,
  `visibilitychange`).
- **Loading order:** clock, then city, then taxes (see the comment in
  `Game.loadOrSeed`).
- **Versioning:** bump `SAVE_VERSION` when the format changes in a way old
  saves can't simply default (like moving every tile), and add a step to
  `upgradeSave` (see "Save versions" above).
- **Safety:** every `localStorage` call is wrapped in `try/catch`, and every
  IndexedDB call has a time limit. Private windows and strict browser settings
  can block storage, and the game still runs without it. But it tells you:
  each automatic save reports how it went (`AutoSaver.onResult`; stored in
  either place counts), and `SaveHealth` turns that into a warning at the
  first failure (repeated every 5 minutes while it lasts, pointing to Settings
  → Export) and a note when saving works again. "Update now" saves first, and
  if that fails it says so and offers "Update anyway" or Later, since the
  update reloads the page.

### Two places, and backups

localStorage is simple and written at once, even while the page closes, but
it holds only about 5 MB, and a browser short of space may clear it. So every
save also goes to IndexedDB (`saveVault.ts`), which has far more room and
keeps backups. The layout is in [DATA_MODEL.md](DATA_MODEL.md#the-copy-and-backups-indexeddb).

- **Saving:** `AutoSaver.saveNow` writes localStorage first (synchronously,
  so a closing page still gets it), then `SaveVault.write` puts the same text
  in `latest`. The day's first save is also that day's backup. Writes run one
  at a time in the order they were asked (`inTurn`), so a slow older save can
  never land on a newer one.
- **Starting:** `main.ts` reads `latest` before the game starts, and
  `readSave` opens the newer of it and localStorage's save (a tie goes to
  localStorage). Daily backups never open by themselves; Settings restores them.
  The service worker is set up before that wait, since it registers on the
  page's `load` event, which a listener added afterwards could miss.
- **Nothing written over unseen:** before `latest` is first written over in a
  visit, the vault looks at what it holds (`lookAfterWhatWasThere`). The town
  the game opened, or anything older, may go; anything else (a copy that
  didn't answer in time, a damaged one, one from a newer version) is kept in
  Backups first. A small note in localStorage (`hearthvale.save.unchecked`)
  carries this across visits when IndexedDB stays out of reach for a whole
  visit, and `markReplaced` uses it when a replacement couldn't reach IndexedDB.
- **Replacing the town** (Restore, Import, Start a new town) takes three steps
  in `SettingsPanel`: check the new town opens, before asking anything; keep
  the town now in Backups (`keepTown`), or ask whether to go on without a
  backup; then `replaceTown` (save.ts) writes both places, and the page
  reloads. If IndexedDB couldn't take the new town, its old copy isn't
  deleted (it may be the only copy left): the note says not to open it, and
  it's kept aside on the next visit.
- **Never stuck:** IndexedDB can be missing, refuse, or (on some phones) never
  answer. Every call gives up after 3 seconds (`VAULT_WAIT_MS`), so the game
  starts and saves without it.
- **Keeping the storage:** `keepStorageQuietly` asks for persistent storage
  where that never shows a prompt (Chromium and WebKit, told apart by
  `navigator.vendor`); Firefox would ask the player, so there only the button
  in Settings asks.
- **For browser checks:** `localStorage.clear()` no longer starts a new town,
  since IndexedDB's copy opens: use a new browser context. To change the
  saves by hand, do it from a page where the game isn't running, such as
  `/icon.svg`, with the service worker blocked (Playwright's
  `serviceWorkers: 'block'`), since it answers every page of the site with
  the game.

## The look

The screens follow one design system, a soft toy-model ("diorama") style: warm
cream surfaces, deep green ink, gold for the main button, no borders, soft warm
shadows. Colors and shadows are variables at the top of `style.css`, so a
change there changes every screen. Window titles are plain words (`headline()`
in `ui/Sheet.ts` leaves off a leading emoji).

The town itself follows the same look. The newer models were repainted by
hand; the older drawings (rides, harbor, mine, airport and so on) pass each
color through one rule, `toyColor()` (`game/toyColor.ts`), which calms vivid
colors, lifts near-black and turns cold grays warm. Their written-down color
lists (`kit.ts`, `hv.py`'s palette, the cartoon vehicle pages) were run through
the same rule once, so those files show the colors the game really uses.
Colors that code looks for exactly are left alone: the two window-glass blues
(they light up at night).

The big places (rides, harbor, mine, airport and so on) share one toy base: a
rounded slab in its surface color inside a stone rim. It is `Kit.plate()`
(`kit.ts`) for sites drawn with the kit, `addPlate()` (`toyShape.ts`) for the
ones drawn part by part, and `hv.plate()` for the rides built in Blender. Their
trees and bushes are the same leaf tufts as the cartoon models'
(`Kit.foliage()`, `Kit.needles()`), and heaps of coal or rubble are soft lumpy
domes (`heapGeometry()`). A new site should use these, not a plain box.

### The pictures

About 200 soft 3D pictures, one for each emoji the game uses. Blender draws
them from simple shapes (`assets-src/diorama/`): `icon_kit.py` has the shapes
and paints, `icons_things.py`, `icons_people.py`, `icons_places.py` and
`icons_nature.py` have one function per picture, and `icons.py` frames and
renders each one and lays them all side by side in one file,
`src/art/icons.webp` (about 600 KB), writing `src/art/atlas.ts` to say which
square is which. An icon is an SVG that shows just its square, so the whole
set costs one download.

To add one: write its function, add it to that file's `ICONS` list, run
`icons.py` (the command is at its top) and give its emoji a line in
`EMOJI_ICONS` (`ui/icons.ts`). `src/tests/icons.test.ts` fails if the game
uses an emoji that has no picture.

## Layers on screen

From bottom to top: the WebGL canvas, the map labels (`.labels`, z-index 1:
bubbles, pop-ups, info card), the HUD (`.hud`, 2), and windows (`.overlay`,
10: Taxes, Tax Day, crop picker). CSS2DRenderer sets each label's z-index
every frame to sort them by depth; because `.labels` is its own stacking
context, those numbers can't lift a label above the HUD or a window.

## The Design Studio

A tool for making the game, served only by the development server
(`npm run studio` opens `studio.html`). The built game never loads it:
`offlinePlay.test.ts` checks that nothing in the game imports `src/studio`.

- **Designs** (`src/game/designs.ts`) are JSON files in `src/data/designs/`:
  a lot size, a list of parts, and how the game uses the design (`use`). A
  decoration becomes a `BuildingType` (`designBuildingTypes()`); a look
  replaces a building type's `model` (`designLooks()`). `buildings.ts` adds
  both before `BUILDINGS_BY_ID` is made. The files are read at build time with
  `import.meta.glob`, so designs ship inside the game's scripts like the kit
  models; a file that doesn't pass `designProblem()` is skipped with a warning.
- **Parts** (`src/game/designParts.ts`): each kind in `KINDS` has its settings
  (`fields`, which draw the settings panel and clamp values in `partValues`),
  defaults, whether it stands on the ground or goes on a wall, and a
  `build(kit, values)` that draws it with `Kit`. `LIBRARY` is the parts
  library. `buildDesign()` draws a whole design, placing each part with
  `Kit.within()` (moved, turned and scaled).
- **Models:** a design's model is `design:<id>`. `modelLoading.ts` builds it
  like a `kit:` model, so it gets the same merging, baked shading and windows
  that glow at night.
- **The Studio** (`src/studio/`): `Editor` holds the design and every change
  (undo, attached parts) and knows nothing of 3D; `Viewport` draws it with the
  game's `TownLights` and turns the pointer into Editor calls (picking and
  placing by raycasting); `StudioUI` builds the panels; `main.ts` wires them
  together with the keys, opening and saving. `placement.ts` has the pure
  math: snapping, faces, fitting the lot, fitting a roof.
- **Saving:** `scripts/studioServer.ts`, a Vite plugin, serves
  `/__studio/designs` (list, read, write, delete; same-origin requests only,
  ids checked, each file written whole). When a design file changes it sends
  `hearthvale:designs`, and an open game reloads (`main.ts`).

## Adding things

- **A decoration, or a new look for a building, without code:** make it in the
  Design Studio (above) and save it.
- **A new building:** add an entry to `BUILDING_TYPES` in `buildings.ts`, with
  an optional `model: suburban('…')` from `public/models/suburban/`. The
  catalog, placement, income, property tax and depreciation all pick it up
  automatically. A new shop on one of Kenney's commercial models needs its
  front in `SHOP_FRONTS` (`shopFronts.ts`) too: `shopFronts.test.ts` fails
  until it has one, and checks its awnings and sign against the model.
- **A new crop:** add an entry to `CROP_TYPES` in `crops.ts` with its timings,
  prices and `look` (one of the plant shapes in `createCropObject`). The
  picker, bubbles, growth stages and taxes pick it up. `crops.test.ts` checks
  that it pays back its seeds and fits the speed-vs-profit curve.
- **A new tax rule:** put the constant or formula in `taxRules.ts` with a
  comment naming its real-world source, apply it in `Taxes.ts`, test it in
  `Taxes.test.ts`, and explain it in `docs/TAXES.md` and the in-game explainer
  (`TaxPanel.explainer`).
- **A new HUD element:** add it in `Hud.ts`, use `el()` from `ui/dom.ts`
  (which adds text as text, never `innerHTML`), and `setText()` from
  `ui/icons.ts` for text that changes; style it in `style.css`, and
  remember `.hud` has `pointer-events: none`, so interactive elements need
  `pointer-events: auto`.

## Testing

- `npm test` runs the unit tests. They cover the rules: placement, occupancy,
  costs, income timing, crop stages, planting and harvesting, save round-trips
  (including old saves), every tax and the bookkeeping across months and years.
- Rendering and input are checked by playing the game. With `?speed=60` a full
  tax year takes 12 seconds.
