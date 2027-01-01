# Learning journal

What each stage of Hearthvale teaches, where to find it in the code, and
exercises to try. Read the files alongside this; the comments in the code pick
up where this leaves off.

---

## Stage 0: a 3D scene in the browser

**Files:** `index.html`, `src/main.ts`, `src/game/Game.ts`

- **The toolchain.** Vite serves TypeScript straight to the browser in
  development and bundles it for production. `tsconfig.json` turns on `strict`
  mode, so TypeScript catches `null`s and typos before you run anything.
- **The three.js trio:**
  - the *scene* holds every object,
  - the *camera* decides what's visible,
  - the *renderer* draws the scene through the camera onto a `<canvas>`.
- **Orthographic vs. perspective cameras.** A perspective camera makes distant
  things smaller, like your eyes. An orthographic one doesn't. Put an
  orthographic camera at `(20, 20, 20)` looking at the origin and you get the
  isometric view classic city builders use.
- **Lights and shadows.** A `HemisphereLight` gives soft sky/ground fill. A
  `DirectionalLight` is the sun; it casts shadows from objects with `castShadow`
  onto objects with `receiveShadow`. Where the sun stands matters as much as
  how bright it is: from behind the camera, every shadow hides behind what
  casts it and the town looks flat. From the side, walls get a light side and
  a shade side, and shadows show (`lighting.ts`). A second, gentle "fill"
  light from the viewer keeps the shade side from going black.
- **The game loop.** `setAnimationLoop` calls `tick()` once per screen refresh.

**Try it:** change the camera offset in `CameraController.ts` to
`(20, 30, 20)`. What happens to the view angle? Then change the sun's position
(`SUN_OFFSET` in `lighting.ts`) and watch the shadows move.

---

## Stage 1: from a mouse click to a tile

**Files:** `src/game/CameraController.ts`, `src/game/grid.ts`

- **Coordinate spaces.** A click arrives as screen pixels; three.js wants
  *normalized device coordinates* (−1 to 1, with +Y up); the game wants tiles.
  `groundPointAt` and `worldToTile` convert between them.
- **Raycasting.** Shoot a ray from the camera through the clicked pixel and
  find where it hits the ground plane (`y = 0`). It's just a line-plane
  intersection; no meshes involved.
- **"Grab the ground" panning.** Remember the ground point under the pointer
  when the drag starts, then keep moving the camera so that point stays under
  the pointer. Zoom-toward-cursor and pinch zoom reuse the same trick.
- **Click vs. drag.** A press only becomes a drag after moving 5 px, so shaky
  clicks still count as clicks.
- **Pointer events.** One API for mouse, pen and touch. Each finger has its
  own `pointerId`, which is how pinch works. `setPointerCapture` keeps events
  coming when the pointer leaves the canvas.

**Try it:** add keyboard panning with the arrow keys. Hint: change
`controls.target` and call the same code `apply()` uses.

---

## Stage 2: data-driven buildings

**Files:** `buildings.ts`, `City.ts`, `CityView.ts`, `models.ts`, `Builder.ts`

- **Data, not code.** Every building is an entry in `BUILDING_TYPES`. Adding a
  building means adding data; placement, income, taxes and the UI all pick it
  up.
- **Separating state from view.** `City` stores what's where and enforces the
  rules, with no 3D code. `CityView` listens for its events and keeps 3D
  objects in sync. Because of that split, `City` can be unit tested and saved
  as JSON.
- **An occupancy grid.** A flat array with one slot per tile (`z * 20 + x`)
  answers "what's here?" in one step, with no raycasting against models.
- **Discriminated unions.** `Mode` and `CityEvent` are unions with a `kind`
  field. Inside `switch (mode.kind)` TypeScript knows exactly which fields
  exist; for example, `mode.type` is only reachable in build mode.
- **Async loading with a cache.** `models.ts` stores *promises* in a `Map`, so
  ten cottages trigger one download. Objects appear immediately as empty groups
  and fill in when the model arrives.
- **Fitting arbitrary models.** Measure a model's bounding box, scale it to the
  footprint, then move it so its base sits on the ground.

**Try it:** add a building. Copy a spare model from
`assets-src/spare-models/suburban/` (say `building-type-m.glb`) into
`public/models/suburban/`, add an entry with `model: suburban('building-type-m')`,
and give it a size, a cost and income. No other code changes are needed.

---

## Stage 3: an economy on timers

**Files:** `City.ts` (`collect`, `readyAt`), `IncomeView.ts`, `ui/Hud.ts`

- **Timestamps, not countdowns.** Each building stores `readyAt`, a moment in
  time. Nothing decrements every frame; we just compare `now >= readyAt`. It's
  cheaper, survives background tabs, and makes offline progress free.
- **HTML in a 3D world.** `CSS2DRenderer` moves ordinary HTML elements to the
  screen position of 3D points every frame, so the bubbles get CSS styling
  and animation.
- **One-way data flow.** `City` changes coins and announces it. The counter,
  the catalog's greyed-out buttons and the tax window each update themselves.
- **Bugs worth remembering:**
  - Clicks on an element that is itself animating fell through to the canvas.
    The fix: a still button with an animated child.
  - `CSS2DRenderer` positions with `transform`, so `margin` does nothing; use
    the `translate` property.

**Try it:** make homes pay a bonus if collected within 5 seconds of being
ready. Where should that rule live: in `City`, in `IncomeView`, or in
`buildings.ts` data? (Answer: the rule goes in `City.collect`, the bonus amount
in the building data.)

---

## Stage 3.5: saving, a calendar and taxes

**Files:** `save.ts`, `GameClock.ts`, `taxRules.ts`, `Taxes.ts`, `ui/TaxPanel.ts`,
the `*.test.ts` files, and [TAXES.md](TAXES.md)

- **Serialization.** Save *data*, not objects: buildings are saved by `typeId`,
  so changing a building's stats updates old saves. Loading rebuilds the town
  by replaying `added` events, so the views need no special loading code.
- **Defensive storage.** `localStorage` can throw (private mode) or hold
  garbage, so every access is in `try/catch`, and the format carries a
  `version` for future upgrades.
- **Debouncing.** Autosave waits one second after the last change, so a burst
  of changes is one write. It also saves immediately on `pagehide`.
- **Two clocks.** Income uses real time; the calendar uses play time. The
  [architecture doc](ARCHITECTURE.md#two-kinds-of-time) explains why mixing
  them up would be a disaster.
- **Pure functions.** `taxRules.ts` has no state: same input, same output. That
  makes it trivial to test and easy to trust.
- **Accrual accounting.** Property tax and depreciation build up month by
  month and are paid later. Sales tax is a *liability*: coins you hold but
  owe.
- **Unit tests.** `npm test` runs 26 tests in under a second. They pin down
  the rules (brackets, rounding, quarter ends, Tax Day, penalties, saves), so
  refactors can't silently break them.
- **Real-world modeling.** Every tax rule has a real counterpart, and
  [TAXES.md](TAXES.md) explains each one. While building it we caught a
  mistake: demolition losses aren't deductible in the US (IRC §280B). Good
  documentation forces you to check your assumptions.

**Try it:**

1. Change `SALES_TAX_RATE` to `0.1`, run `npm test`, and read which tests fail
   and why. Then put it back.
2. Run `npm run dev`, open `http://localhost:5173/?speed=60`, build a few
   shops, and watch a year go by in 12 seconds. Open the Taxes window before
   and after Tax Day.
3. Add the 25% cap on late penalties (see "What the game simplifies" in
   TAXES.md), with a test.

---

## Stage 4: farms

**Files:** `crops.ts`, `City.ts` (`plant`, `harvest`, `clearPlot`),
`Builder.tap`, `CityView.update`, `models.ts` (`createCropObject`),
`ui/CropPicker.ts`, and the farm section of [TAXES.md](TAXES.md)

- **A state machine you don't store.** A crop goes empty → growing → ripe →
  withered, but the save only holds `{ cropId, plantedAt }`. `cropState()`
  derives the stage from the clock. No timers, no "update every second", and
  offline growth comes free. If a value can be computed from data you already
  have, don't store it: stored copies drift out of sync.
- **Discriminated unions again.** `CropState` only has `readyAt` when it's
  `growing` and `witherAt` when it's `ripe`; TypeScript won't let you read a
  field that doesn't exist in the current stage.
- **Change detection.** Every frame, `CityView` asks each plot what it should
  look like and compares a short key (`"wheat:young"`) with what it built last
  time. Only when the key changes does it rebuild, a handful of times per
  crop instead of 60 times a second. `IncomeView` does the same for bubbles.
- **Draw calls.** A GPU draws each mesh with a separate "draw call", and
  hundreds of tiny ones get slow, especially on phones. Merging every
  same-colored shape of a plot with `mergeGeometries` turns ~60 meshes into
  2–4. And since each plot's merged geometry is unique, it's `dispose()`d when
  replaced, or the GPU memory would leak.
- **Game design as numbers.** Quick crops earn the most per minute but need
  you around; slow crops earn less per minute but survive a night away.
  `crops.test.ts` checks that curve, so a typo in a price can't quietly make
  one crop better at everything.
- **Renaming without breaking saves.** The old `wheat-field` became
  `farm-plot`. Saves store type ids, so `RENAMED_BUILDING_IDS` maps old ids to
  new ones, and a test loads a pre-Stage-4 save to prove it.
- **The tax side.** Seeds are a farm expense deducted when bought (the cash
  method), harvests are farm income, and crops sold wholesale have no sales
  tax. A withered crop gives no extra deduction, since its cost was already
  deducted once.
- **A stacking bug.** Pop-ups use `z-index: 1000` to beat other labels, which
  also put them on top of the crop picker. Giving `.labels` its own stacking
  context (`z-index: 1`) keeps label z-indexes competing only with each other.

**Try it:**

1. Add a crop: carrots, 10 minutes, a `bush` look with orange fruit. Run
   `npm test`. Does it fit the speed-vs-profit curve? Adjust its price until
   it does.
2. Make withered crops cost something to clear (real farms pay to clear
   ruined fields). Where does the cost go, and should it be deductible?
   (It should: it's a farm expense.)
3. Show a progress bar on growing plots' info cards using
   `cropState(...).progress`.

---

## Stage 5: XP, levels and energy

**Files:** `progression.ts`, `Player.ts`, `ui/LevelUpPanel.ts`, `ui/Hud.ts`,
`Builder.tap`, `ui/CropPicker.ts`

- **Derive, don't store (again).** The save holds total XP, not the level;
  `levelForXp` computes it. Energy is a value plus a timestamp, and the
  current amount is computed. Same lesson as crops: fewer stored numbers,
  fewer ways to disagree.
- **Curves as formulas.** XP per level grows by 10 each level, so the total is
  `5·k·(k+1)`. A formula covers every level forever; a hand-written table
  would end and need editing. Tests pin the first values so changes are deliberate.
- **Check first, spend after.** Input code asks `hasEnergy()` before acting;
  Player spends energy when City *reports* the action. That way a tap that
  turns out to do nothing costs nothing, and energy logic lives in one place.
- **Partial progress.** When you spend energy mid-refill, the regen clock
  keeps the time you'd already waited. Getting that wrong (resetting the
  clock on every spend) is a classic bug, and there's a test for it.
- **Injecting the clock.** `new Player(city, () => time)` lets tests control
  time exactly; the game passes nothing and gets `Date.now`.
- **A loop that can't miss levels.** One big action can cross two levels.
  `addXp` loops over every level crossed, so each one's reward is paid.
- **A bug from editing by search-and-replace.** The HUD's level display was
  first inserted *inside* the coin listener because the search text appeared
  there too, so every coin change added another listener. The browser test
  showed the label missing at start. Lesson: after automated edits, read the
  result, and test what the screen shows.
- **The tax side.** Level rewards are prizes, and prizes are taxable income
  (IRC §74). City emits an `award` event for them so Taxes can tell a prize
  from a plain coin adjustment.

**Try it:**

1. Change `ENERGY_REGEN_MS` to 30 seconds and play a few minutes. Does the
   game feel better or worse? Why do you think the genre limits energy at all?
2. Add XP for planting (1 per planting). Which test needs updating?
3. Give level 5 a special reward: a free decoration placed next to your
   biggest building.

---

## Stage 5.5: land, utilities and people

**Files:** `grid.ts` (lots), `land.ts`, `LandView.ts`, `ui/LandPanel.ts`,
`save.ts` (`upgradeSave`), `utilityRules.ts`, `Services.ts`,
`ui/TownPanel.ts`, `pathfinding.ts`, `PeopleView.ts`

- **Changing the world size breaks every save.** Tile (9, 9) on the old
  20×20 map is a different place on the 60×60 one. Rather than throw old saves
  away, `upgradeSave` converts them, one version at a time, and a test feeds
  it a real version 1 save. Versioned data plus step-by-step upgrades is how
  real apps change their file formats and databases ("migrations").
- **Sets of objects need keys.** `{x: 2, z: 3} !== {x: 2, z: 3}` in JavaScript,
  so owned lots live in a `Map` keyed by the string `"2,3"`.
- **Rules vs. bookkeeping, again.** `utilityRules.ts` is pure: buildings in,
  report out. `Services` applies it over time and pays the bills. City only
  knows "a building earns `incomeMultiplier(b)` of its income", which keeps
  City's tests working without utilities at all.
- **Capital vs. operating costs.** A plant's price is depreciated over years;
  its running cost is deducted each year. The Power Plant vs. Solar Farm choice
  makes the trade-off concrete, with real recovery periods.
- **A* pathfinding.** Explore tiles in order of "steps so far + estimated
  steps left". With a guess that never overestimates (Manhattan distance on a
  4-way grid), the first path to the goal is a shortest one. A **binary heap**
  hands out the most promising tile in O(log n) instead of scanning a list.
- **Visual-only systems.** `PeopleView` changes nothing and saves nothing, so
  it can use `Math.random` freely. Keeping it out of the game state means it
  can't cause bugs in the rules, and the rules' tests don't need to know it exists.
- **Shadows on a big map.** A shadow map is one texture over a box. Stretching
  it over 60×60 tiles would blur every shadow, so the sun follows the camera
  and its box covers what's on screen.
- **Two bugs worth remembering:**
  - On macOS, `services.ts` and `Services.ts` are the *same file*: the file
    system ignores case. Writing the second replaced the first. That's why
    the rules file is `utilityRules.ts`.
  - Loading a town that was already short fired three warnings at once; now
    one `shortage` event lists every utility.

**Try it:**

1. Add a Water Treatment Plant: bigger and pricier than the tower, but
   supplying 60. Where do its numbers go, and what's its real recovery
   period? (Water utility property: 25 years.)
2. Make trash visible: when trash pickup is short, scatter a few bags near
   homes in `CityView`.
3. Give walkers a favorite shop: the nearest business to their home.
   `findPath` gives you the distance.

---

## Stage 6: welcome back

**Files:** `offline.ts`, `ui/WelcomeBackPanel.ts`, `Builder.collectAll`,
`Game.setUpWelcomeBack`, `save.ts` (`upgradeSave`, from Stage 5.5)

- **Timestamps pay off.** Many games "simulate" the hours you were away,
  tick by tick. Because every timer here is a timestamp, the town is already
  up to date the moment it loads. `awaySummary` just counts what's waiting.
- **Asking about the past.** "Did this crop wither while I was away?" is
  "is its wither time between when I left and now?" No history needed, only
  the same numbers the crop already has.
- **Two ways to leave.** Closing the game is detected from the save's
  `savedAt`; hiding the tab is detected with `visibilitychange`. Both feed
  the same window.
- **Convenience vs. the game's rules.** Collect all still spends ⚡1 per
  pickup and stops when energy runs out, so a shortcut doesn't break the
  pacing the energy system exists for.

**Try it:**

1. Add "🏗️ N plots empty" to the summary, so the player knows to replant.
2. Change `WELCOME_BACK_AFTER_MS` to 10 seconds, switch tabs and come back.

---

## Stage 7: roads and community

**Files:** `communityRules.ts`, `RoadView.ts`, `Builder.paintRoad`,
`CameraController.paint`, `pathfinding.ts` (costs), `Services.ts` (bonuses),
`ui/Hud.ts` (catalog tabs)

- **Bitmask autotiling.** Each road tile asks its four neighbors "are you a
  road?" and packs the answers into 4 bits: 16 possible shapes, picked with
  no if-else chains. Many 2D games tile walls, water and paths this way.
- **Rebuild once per frame.** Dragging a road can add 10 tiles in one frame.
  RoadView marks itself dirty and rebuilds once in `update()`, not 10 times.
  This "dirty flag" pattern shows up everywhere in UI and game code.
- **Weighted A*.** Give each step a cost instead of counting steps, and A*
  finds the cheapest path. Roads cost 1, grass 2.5, so walkers detour to a
  road when it's worth it. The heuristic must never overestimate, which holds
  as long as no step costs less than 1.
- **Input modes.** The same drag pans the camera, or paints roads. The
  controller doesn't know about roads; Builder lends it a `paint` function
  while road mode is on. Small hooks like this keep classes independent.
- **Location, location, location.** Amenities raise income and value with
  one number, `valueMultiplier`, which Taxes uses for property tax: the real
  link between a nice neighborhood and a higher tax bill.
- **Balance bugs are bugs.** Roads first gave 1 XP per tile, making a scribble
  of road the fastest way to level. A playtest (the screenshot was full of
  "+1 ⭐") caught it; `buildXp` now rounds down, with a test for road tiles.
- **Testing with a frozen clock.** Playwright waits for an element to stop
  moving before clicking it, which needs animation frames, which a frozen
  test clock never delivers. The browser tests click through the DOM instead.

**Try it:**

1. Add a Library: 2×2, +5% within 8 tiles, cheap to run. Only data changes.
2. Make roads required: homes with no road beside them earn half. Where
   does that rule belong? (In `locationBonus`, or next to it in `Services`.)
3. Give RoadView crosswalks at junctions (`links.length >= 3`).

---

## Stage 8: the coast, goods and docks

**Files:** `terrain.ts`, `coast.ts` (sea, beach, foam), `ShipView.ts`, `Docks.ts`,
`ui/DockPanel.ts`, `City.ts` (goods), `Taxes.ts` (inventory), `supply.test.ts`

- **Procedural terrain.** The coast is `46 + 2·sin(x/5) + sin(x/2.3 + 1)`.
  Two waves of different lengths look natural, and because it's a formula, not
  random, every world and every test sees the same coast.
- **Animating vertices, on the graphics card.** The sea is a sheet of points
  whose height follows a wave formula. At first JavaScript moved every point
  each frame; now a few lines added to three.js's own shader
  (`onBeforeCompile`) do it on the GPU, which is built for exactly that, and
  JavaScript only passes in the time. With `flatShading`, lighting comes from
  each triangle's shape on the GPU, so there are no normals to recompute.
  Boats use the same wave formula so they ride the swell.
- **The rules and the picture can differ.** The rules need whole tiles (a tile
  is land or sea), which makes a staircase coast. The drawing follows a smooth
  curve through the staircase's outer corners (`shoreZ`), which never comes
  inland of it, so no building ever stands in the water. A test checks that.
- **Color carries depth.** Turquoise shallows, a darker blue further out, wet
  sand at the water's edge and a band of foam that runs up the sand and back
  read as "water" far better than one flat blue.
- **Position as a function of time.** A cargo ship's position is computed from
  `orderedAt` and `arrivesAt` and the clock, not moved a little each frame.
  It's in the right place after a reload, or after an hour away, for free.
  Same idea as crops and energy, now for something that moves.
- **Inventory is an asset.** Buying goods isn't an expense; selling them is.
  The average cost method turns "which goods did we sell?" into one division.
  The tests check a concrete case: 80 goods costing 240, sell 4, deduct 12.
- **Design that keeps old play working.** Harvests only go into storage once
  you have a shop; until then they're sold like before, so a new town (and
  every older test) still earns from farming.
- **A circular import that isn't.** City imports `edgeTiles` from
  `communityRules.ts`, which only imports *types* from buildings and grid.
  Type-only imports disappear when compiled, so there's no runtime cycle.

**Try it:**

1. Add a Fish Market: a shop that only needs goods from fishing boats. What
   new state would a fishing trip need? (Look at how `Docks` stores a shipment.)
2. Make the container ship's price change with the season, using `GameClock.month`.
3. Switch inventory to FIFO: keep a list of batches `{ units, costPerUnit }`
   and sell from the oldest. Which test changes?

---

## Stage 9: the new interface, building systems, quests and collections

**Files:** `ui/Sheet.ts`, `ui/Hud.ts`, `ui/BuildMenu.ts`, `ui/thumbnails.ts`,
`ContextMenu.ts`, `ui/BuildingPanel.ts`, `construction.ts`, `projects.ts`,
`Inventory.ts`, `items.ts`, `collections.ts`, `quests.ts`, `ui/QuestsPanel.ts`,
`ui/InventoryPanel.ts`, `ui/CollectionsPanel.ts`, `ui/MapPanel.ts`

- **One component instead of five copies.** Every window had its own overlay,
  header, close button and Escape handling. `Sheet` and `Modal` now hold that
  once; each panel just fills a body. When the look changed (bottom sheets
  instead of centered windows), it changed in one place.
- **Design around the content.** Sheets cover the bottom of the screen, not
  all of it, and tapping the map closes them. Top-bar stats double as
  buttons, so the most-used windows need no extra buttons.
- **Rendering to an image.** The build menu's thumbnails come from a second,
  offscreen three.js renderer: render once, `toDataURL`, cache. Models load
  asynchronously, so each object carries a `ready` promise to wait for.
- **Check everything, then change anything.** Finishing and upgrading touch
  City, Inventory and Player. `projects.ts` checks all of them before changing
  any, and returns *why* when it can't (`{ ok: false, reason: 'materials',
  missing }`), which the UI turns into a message and a Buy button. A typed
  result like this beats throwing errors for expected situations.
- **Keeping identity.** Storing a building keeps the same object and id, so
  everything keyed by that id (its tax record) survives the trip.
- **Stats as the source of truth.** Quests and achievements both read lifetime
  counters built from events. A quest remembers the counters' values when it
  started, so "collect rent 3 times" counts from then.
- **Injectable randomness.** Collections take a `random` function; the game
  passes `Math.random`, the tests pass a list of numbers, so "a drop happens"
  can be tested exactly.
- **Real tax rules for new systems.** Materials and upgrades are capitalized
  (added to basis), depreciation starts when a building is placed in service,
  stored buildings pay no property tax, and quest and collection rewards are
  taxable prizes.
- **Bugs worth remembering:**
  - Switching modes while a building waited for ✓ crashed: the old ghost was
    removed and *then* the pending placement redrawn. Order of cleanup matters.
  - Sheets looked faded in phone screenshots: the slide-in animation also
    faded them in, and the screenshot caught it halfway. Sliding without
    fading reads better anyway.

**Try it:**

1. Add a material (🧶 rope?) and give the Dock a need for it. Where do icons,
   prices and the build menu pick it up?
2. Add a quest: "Upgrade three buildings to ★★". Is it a `stat` task or a `have` task?
3. Make collection drops a little likelier for buildings near a Park.

---

## Stage 9.5: balancing

**Files:** `balance.ts`, `balance.test.ts`, `scripts/balance.gen.ts`,
`safetyNet.ts`, [BALANCE.md](BALANCE.md)

- **Principles before numbers.** "Early actions are quick", "nobody gets stuck",
  "one mechanic per level": written down first, they turn a vague "does it
  feel right?" into questions with answers.
- **A worksheet generated from the code.** A spreadsheet typed by hand drifts
  the day someone changes a price. `balance.ts` computes the worksheet from
  the same catalogs the game uses, and `npm run balance` writes it out as
  Markdown, JSON and CSV.
- **Principles as tests.** Each principle is a test over the worksheet:
  payback times, timer lengths, one new mechanic per level, bigger buildings
  paying more. A price change that breaks a principle now fails `npm test`.
- **Payback.** `initial cost ÷ coins per cycle` (with materials counted at
  their price, and a shop's goods at what they'd cost to ship in). It's the
  simplest way to compare investments, and the same idea as a real business's
  payback period.
- **Finding the dead end.** Listing every resource and how it recovers showed
  exactly one state with no way out: nothing that earns, and too little to
  build something that does. One small rule (the county grant) fixes it, and
  a test proves the stuck state can be escaped.
- **Writing tests that survive rebalancing.** The first tests had numbers
  like "15 energy" baked in, so changing the energy rules broke eleven of
  them. They now ask the game (`maxEnergy(1)`, `COUNTY_SUPPLY`) instead.
- **Running TypeScript tools with the test runner.** The generator imports
  game code that uses Vite features (`import.meta.env`), so it runs under
  Vitest with its own config rather than plain Node.

**Try it:**

1. Change the Cottage's rent to 25 and run `npm test`. Which principle fails, and why?
2. Add a "per tile per minute" column to the worksheet. Which building is
   the best use of land?
3. Write a principle of your own (e.g. "no crop is better than another at
   everything") and a test for it.

---

## Stage 9.6: the data model

**Files:** [DATA_MODEL.md](DATA_MODEL.md), `buildings.ts` (`footprint`),
`City.ts` (`rotation`, `lastCollectedAt`), `save.ts` (version 3),
`settings.ts`, `tutorial.ts`, `ui/Coach.ts`

- **Definitions vs. instances.** A definition is the *kind* of building (cost,
  size, income); an instance is *this one*, in your town (where, turned how,
  when last collected). Definitions are data in code; instances are state in
  the save. Adding a building touches only the data.
- **Timestamps instead of progress values.** A design might store
  `constructionProgress: 0.4` or `lastProducedAt`. Hearthvale stores *when*
  things end (`construction.endsAt`, `readyAt`) and computes progress from
  the clock. A stored progress value would need updating every frame, and
  would stop while the game is closed.
- **Derived data.** Level comes from XP and population from the buildings, so
  they're computed, not stored; the save keeps a copy only to be readable.
- **Rotation changes geometry, not just looks.** Turning a 3×2 building makes
  it 2×3. Everything that asked `type.size` now asks `sizeOf(building)`, and
  the compiler helped find all 25 places.
- **Moving hardcoded data into data.** The starting town was a list in
  `Game.ts`; it's now `STARTING_TOWN` in `land.ts`. Walkers lingered in "the
  park" by id; now any building with `attractsVisitors` does.
- **A save format people can read.** Version 3 groups the file by what it
  describes (player, resources, land, buildings, quests, inventory, settings,
  tutorial), and `upgradeSave` converts any older save, tested with a real
  version 1 and version 2 file.

**Try it:**

1. Add a Town Hall definition with `populationCapacity: 60` and nothing else.
   What does the build menu show, and which test tells you if it breaks balance?
2. Give the Cottage an explicit `xpReward: 8`. Where does it show up?
3. Open your browser's developer tools, look at `localStorage['hearthvale.save']`,
   and find your town's coins and your newest building.

---

## Stage 10: decorations and more buildings

**Files:** `buildings.ts` (the new entries), `communityRules.ts`
(`MAX_DECOR_BONUS`), `models.ts` (new shapes), `ui/BuildMenu.ts` (ordering)

- **The payoff of data-driven design.** Five homes, four shops, two community
  buildings and six decorations: almost all of it is new entries in
  `buildings.ts`. The build menu, thumbnails, details, placement, taxes, the
  balance worksheet and the balance tests picked them up without changes.
- **Checking new content against the principles.** The balance tests
  immediately check every new building: does each home cost more and pay more
  than the one before? Is the new level's mechanic count still one?
- **Caps inside caps.** Decorations are cheap, so their bonuses get their own
  +10% cap inside the overall +40%. Otherwise the best strategy would be
  "surround everything with trees", and parks and schools would stop mattering.
- **Seeing your assets.** A throwaway page rendered every model in the pack
  with the thumbnail renderer, to pick which houses to use. Tools you build
  for the game (like the thumbnail renderer) often pay off in places you
  didn't plan.
- **Sorting for the player.** Cards are ordered by unlock level, then cost, so
  each tab reads as a path from small to big, whatever order the catalog is in.

**Try it:**

1. Add a Gazebo: a decoration with `attractsVisitors`. Watch residents gather.
2. Give the Eco House a bonus for being near a Solar Farm. Where does that
   rule belong?
3. Use `building-type-l` (the dark modern house, in
   `assets-src/spare-models/suburban/`) for a new late-game home, and check
   the worksheet: does it fit between the Modern House and the Manor?

---

## Stage 11: neighbors

**Files:** `neighborData.ts`, `Neighbors.ts`, `Visit.ts`, `ui/NeighborsList.ts`,
`ui/MapPanel.ts` (tabs), `neighbors.test.ts`

- **Procedural generation with a seed.** `seededRandom(seed)` gives the same
  "random" numbers every time for the same seed, so a neighbor's town is
  generated, not stored, yet always the same. A second generator seeded with
  the day varies only what's ready to help with.
- **A second world.** Visiting builds a whole separate scene and City and
  reuses the same view classes. Because the views only talk to *a* City, they
  didn't need to change to draw someone else's town.
- **Shared resources and cleanup.** Model clones share geometry with the
  original. Freeing the visit's memory must skip that, or your own town's
  buildings would vanish. A `WeakSet` of shared geometries makes the rule
  explicit.
- **Days, not timers.** Daily limits reset by calendar date (`dayKey`), which
  is what a player means by "today".
- **The tax side.** Pay for help is income; gifts aren't income to the
  recipient (IRC §102) and aren't deductible to the giver.
- **Keeping the principles.** Neighbors are level 7's one new mechanic, so
  upgrades moved to level 10. The balance test caught the overlap the moment
  both were at 7.

**Try it:**

1. Add a sixth neighbor. What's the least code that takes?
2. Let a neighbor's request be goods instead of materials.
3. Make a Best friend tier unlock a rare collectible as a gift.

---

## Stage 11.5: the design spec

**Files:** [FEATURES.md](FEATURES.md), `production.ts`, `cityRating.ts`,
`sound.ts`, `src/data/quests.json`, `save.ts` (`readSave`, `importSave`)

- **Audit before you build.** Going through a spec line by line showed most
  of it was already there; the gaps were specific and small enough to list.
  FEATURES.md keeps that audit current.
- **One state function.** Several screens were each working out "is this
  ready?" in their own way. `productionState()` answers once, so they can't
  disagree.
- **Invariants that throw.** "Coins never go negative" is enforced where coins
  change: spending more than you have throws, so a bug shows up immediately.
  Bills that may exceed the balance go through `bill()`, which records debt.
- **Explainable scores.** The city rating is a sum of named parts with hints,
  not a mystery number. A score players can't understand feels arbitrary.
- **Data with checks.** Moving quests into JSON makes them editable without
  code; `data.test.ts` makes sure every id they mention exists.
- **Sound without assets.** Each sound is a few oscillator notes with an
  envelope: tiny, original, and offline.
- **Never lose a save.** An unreadable save is set aside, explained, and can
  be downloaded, instead of silently replaced.

## Refactor: one home per responsibility

**Files:** `GameState.ts`, `SaveSystem.ts`, `Economy.ts`, `ProductionSystem.ts`,
`PlacementSystem.ts`, `UnlockSystem.ts`, `events.ts`

- **Split by reason to change.** City held buildings, coins and every
  production action. Now `city.economy` changes when money rules change,
  `city.production` when timers do, and City itself only when the map does.
- **Mechanical renames, safety net of tests.** About 150 call sites moved from
  `city.collect(` to `city.production.collect(`. A search-and-replace plus the
  type checker plus 170 tests made that a ten-minute job, not a risky one.
- **One question, one answer.** The build menu, the builder and the ghost
  preview each had their own "can I place this?" logic. `PlacementSystem.check`
  returns every reason once; the screens just show `problems[0]`.
- **Quotes for the interface.** `upgradeQuote` and `landQuote` use the same
  checks as the actions, so a button can't be enabled when the action would
  refuse.
- **State without a screen.** `GameState` is the whole game with no three.js or
  DOM, so a test can build a town, save it, load it into a fresh one and check
  the two saves match exactly.

## The test plan

**Files:** [TESTING.md](TESTING.md), `src/tests/`, `scripts/offline-check.mjs`

- **Write the plan as tests, named after its lines.** Each item in the plan
  is a test with the same wording, so "is this covered?" is a search.
- **Compare the whole state.** "Invalid actions don't change anything" is one
  assertion: the full save before equals the full save after. It catches
  changes nobody thought to check.
- **Plans find bugs.** Two items failed when first written down: a "have 3
  homes" objective could un-complete if a home was removed before claiming,
  and a save with the right version but missing sections would crash on
  start. Both are fixed, and each test was checked to fail without its fix.
- **Prove offline by blocking the network**, not by reading the code: the
  browser check refuses every outside request and then goes fully offline
  while playing and saving.

---

## Stage 12: polish and deploy

**Files:** `scripts/serviceWorker.ts`, `scripts/sw-template.js`,
`src/serviceWorker.ts`, `public/manifest.webmanifest`, `src/game/quality.ts`,
`.github/workflows/deploy.yml`

- **A service worker is a tiny proxy in the browser.** It sees every request
  the page makes and can answer from its own cache. Ours downloads every file
  on install, answers from the cache, and so the game opens with no network.
- **Generate it at build time.** File names contain content hashes
  (`index-DxwPZerQ.js`), so the list of files to cache must come from the
  build. A 30-line Vite plugin writes it, plus a version made from the files'
  contents: change any file and the browser sees a new service worker.
- **Only download what changed.** The list carries a fingerprint (a hash) of
  each file. On an update, a file whose fingerprint matches the old cache's
  copy is copied across instead of downloaded, so changing one line of code
  doesn't make phones fetch 18 MB of models again.
- **Never update under the player's feet.** A new version installs and waits.
  The game saves, asks, and only then tells it to take over (`skipWaiting`)
  and reloads.
- **Relative paths make a build portable.** With `base: './'` the same files
  work at a domain's root or in a GitHub Pages project folder.
- **Measure, then adapt.** `QualityGovernor` watches the frame rate and lowers
  resolution, then shadows, a step at a time. It waits until the game has
  finished opening (loading is always slow, and says nothing about the
  phone), checks that each step actually helped (a phone in Low Power Mode
  shows 30 frames a second however little it draws, so dropping shadows there
  would only make the town uglier), and steps back up when there's room, but
  gives up on a level that was too slow twice, so the picture doesn't keep
  changing. Settings → Graphics can also hold it at Best looks or Battery
  saver. It's a pure class with tests. The top level, `best`, adds the live
  shade where things meet, and needs 50 frames a second to stay: it's the
  first thing to go on a busy phone.
- **Animate only what's new.** Buildings spring into place when built, but not
  while a saved town loads, and not with Reduce motion on.
- **Patches, not confetti.** Things sprinkled evenly at random look like noise;
  real countryside has woods and meadows. `patchNoise` (in `scenery.ts`) is
  "value noise": a random number at each corner of a coarse grid, blended
  smoothly in between, so it rises and dips gently over the land. Trees grow
  mostly where one such map is high, flowers where another is, and the ground
  is tinted to match.
- **Draw less when there's less room.** HTML labels stay the same size on
  screen however far you zoom out, so a zoomed-out town disappears under its
  bubbles. One class on the labels layer (`far`) lets the CSS shrink them.
- **Fake what's expensive.** Real soft shade where walls meet the ground
  ("ambient occlusion") is costly to work out. A dark, soft-edged square
  under each building, drawn just above the grass, looks almost the same for
  next to nothing (`contactShadows.ts`). The fade is worked out per pixel in
  tiles from the model's outline, so a stretched square doesn't stretch it.
- **Shape from a few rules.** A believable mountain isn't modeled point by
  point: rings from the summit down, pushed in and out by two sine waves
  (spurs and gullies), every point nudged at random, each face colored by
  how high and how steep it is (`mountainShape.ts`). Seeded random numbers
  make it come out the same every time.
- **Keyframes, not rules.** Day and night aren't worked out from physics:
  five complete looks are written down (night, dawn, day, golden hour,
  dusk), each pinned to an hour, and the game blends between the two either
  side of now (`timeOfDay.ts`). That's how animators work: draw the key
  poses, let the computer fill in between. It's easy to tune (change one
  color, look again) and easy to test (midday must be exactly the old lights).
- **Share the knob.** Every window material in town points at the same
  emissive `Color` object (`windowGlow.ts`). Change that one color and every
  window lights up at once. No list of materials to keep, so none to forget
  when a building is pulled down.
- **Paint the light on.** A few hundred real lights would make every pixel do
  the work of every lamp. A soft glowing circle added on top of the road
  (`lampGlow.ts`) looks like a pool of lamplight and costs one draw call for
  all of them.
- **Unlit things don't get darker.** Foam, rain and smoke are drawn without
  light (so they're always their full color), which means they'd glow white
  in the dark. Each takes a tint from the time of day instead.
- **Draw to a picture, then change the picture.** Post-processing draws the
  scene off screen, then runs a shader over every pixel of that picture
  before it reaches the screen (`tiltShift.ts`). A blur that's 9 samples
  wide shows as dots when they're spread far apart; blurring twice, gently,
  is smoother. It costs every pixel a few more steps each frame, so it's a
  choice in Settings, never the default.
- **Your own icons.** Emoji are drawn by the device, so the same 🪙 is gold on
  one phone and silver on another. `icons.ts` gives the game its own: sized in
  `em`, an icon is as big as the text around it, so the font sizes that sized
  the emoji size the icons too. `withIcons()` swaps every emoji in the game's
  words for its picture, so a pop-up, a price and the top bar all show the same
  coin, and the words themselves never had to change.
- **One picture holding many (a "sprite atlas").** 200 small files would mean
  200 downloads. Instead all the pictures sit in a grid inside one file, and
  each icon is a window onto one square of it (an SVG `viewBox`).
- **Ship through CI.** The deploy workflow runs the tests before building, so a
  failing test blocks a release.

## The harbor district

**Files:** `harbor.ts`, `harborModels.ts`, `HarborView.ts`, `kit.ts`
(`offshore`), `buildings.ts` (`facesSea`, `seaReach`), `City.ts`
(`canPlace`), `PlacementSystem.ts`, `ProductionSystem.ts`, `harbor.test.ts`

- **A rule as a list of tiles.** "Faces the sea" sounds like geometry, but
  the code turns it into tiles: `seaReach` lists the sea in front of a
  building (turned whichever way it's turned), and every rule is then a
  question about that list. Is it all water? Is any of it taken? Placing an
  oil rig asks the same list the other way round.
- **Say how to fix it.** When a pier doesn't fit, the game tries the other
  three turns before it answers: "Turn it (⟳)" is more useful than "doesn't
  fit", and it costs three more checks.
- **One table for two programs.** Where the fishing boat ties up is needed
  by the model (to leave room by the jetty) and by the animation (to put the
  boat there). Both read it from `harbor.ts`, so moving the berth moves both.
- **Motion as a list of legs.** A boat's trip is a list of pieces: back
  out, turn on the spot, sail along a curve, trawl round a circle. Each is a
  function from "how far through" (0 to 1) to a position and heading, and
  the trip finds the right piece for a given second. Because it's all a
  function of time, a boat is in the right place after a reload, with no
  state saved.
- **Curves that keep their speed.** `CatmullRomCurve3.getPointAt` goes by
  distance along the curve, not by the curve's own parameter, so a boat
  doesn't speed up on long stretches and crawl on short ones.
- **Reuse what's there.** Fish is just another farm product, so storage,
  the Farmers' Market's orders and the farm-income tax rules all took it
  without a change. The Boatyard's bonus is one function
  (`ProductionSystem.produceOf`).
- **Bugs worth remembering:** adding the fish shops turned up an older bug:
  a specialty shop took products off its shelves faster than it sold them
  (a Deli selling 3 preserves took 6, the goods they were made from, which
  only the tax books need). A test now checks the shelves with exact numbers.

**Try it:**

1. Give the fishing boat a crate of fish on deck once the catch is in.
   (Where's the boat's deck? Measure the model's height.)
2. Let a storm (Disasters) keep the boats in harbor: what would
   `HarborView` need to know?
3. Add a Lifeboat Station that faces the sea. Which fields does it need?

## Better looks, nearly free

**Files:** `occlusion.ts`, `occlusionMath.ts`, `occlusionWorker.ts`,
`ambientOcclusion.ts`, `postEffects.ts`, `groundShadows.ts`,
`vehicleLights.ts`, `roadSurface.ts`, `softTexture.ts`, `characters.ts`
(outfits), `modelLoading.ts` (`loadMergedModel`), `quality.ts` (`best`),
and their tests (`occlusion.test.ts`, `peopleAndTraffic.test.ts`,
`roadSurface.test.ts`)

- **Work out once what never changes.** How dark a model's corners are
  depends only on the model, so it's worked out when the model loads and
  kept in its vertex colors ("baked"). After that it costs nothing a frame.
- **A tree of boxes makes rays cheap.** Testing a ray against every one of
  a clock tower's 17,000 triangles, 12 rays for each of 50,000 points,
  would take minutes. Boxes round halves of the triangles, and halves of
  those, let a ray skip almost all of them. The test checks the fast way
  against the slow, sure way (every triangle) on random rays.
- **Move slow work off the main thread.** Even fast, shading the big kit
  models took 3 seconds in all: a frozen game. A Web Worker runs the same
  pure arithmetic on another core while the game carries on; the numbers
  go over as typed arrays, "transferred" rather than copied.
- **Measure before you believe.** The live shade looked like the costly
  part. Timing each step showed it wasn't: smoothing edges by multisampling
  a picture that keeps its depth cost 20 ms a frame on a laptop's graphics.
  Without it (and SMAA smoothing the edges afterwards) the whole effect
  costs under 2 ms.
- **A good fake beats an expensive truth.** A soft dark smudge under a
  person reads as "standing on the ground" as well as a real shadow, for a
  fraction of the cost. Car lights are painted on, like the street lamps.
- **Fewer draw calls.** Each Car Kit car was five meshes; merged into one,
  the whole town went from about 690 draw calls to about 460.
- **Bugs worth remembering:** people walked sunk to the hips into the
  sidewalk, and cars' wheels sank into the road, ever since roads got a
  thickness. One function now says how high the ground is
  (`groundHeight`), and everything stands on it.

**Try it:**

1. Give the fire engines and ambulances (`EmergencyView.ts`) smudges and
   lights. What does each need to know?
2. Change `STRENGTH` in `occlusionMath.ts` to 0.9 and look at a fountain.
   Why does a little go a long way?
3. Show only the live shade on screen: in `ambientOcclusion.ts`, make the
   last step draw the shade instead of the picture times the shade.

## The Design Studio

**Files:** `studio.html`, `src/studio/` (`main.ts`, `Editor.ts`,
`Viewport.ts`, `ui.ts`, `placement.ts`, `templates.ts`, `thumbnails.ts`,
`api.ts`), `src/game/designParts.ts`, `src/game/designs.ts`,
`scripts/studioServer.ts`, and their tests (`designParts.test.ts`,
`Editor.test.ts`)

- **A design is data, not a model file.** It's a list of parts ("a block 1.2
  wide here, a window on its front") saved as JSON. The game draws it with the
  same `Kit` as every other building, so it gets the same colors, glowing
  windows and baked shading, and weighs a few kilobytes instead of megabytes.
- **Keep the model apart from the view.** `Editor.ts` holds the design and
  every change to it and knows nothing about 3D; `Viewport.ts` draws it and
  turns the mouse into Editor calls. So the editing rules are tested without
  a browser.
- **Undo is snapshots.** Before each change the Editor keeps the design as
  text; Undo puts the last one back. A drag is many small changes but one
  step: `begin()` and `end()` wrap it.
- **Attach, don't recalculate.** A window remembers what it's on (`on`) and
  which face (`face`). Moving the wall moves its whole family; making the
  wall wider moves what's on its sides by half the difference. The rim
  around a flat roof sticks out past the walls, so following the measured
  outline pushed windows into the wall when the rim came off: attached parts
  follow the walls' own width and depth instead.
- **A ray picks and places.** A ray from the camera through the pointer finds
  the first part it hits. The surface's direction there (its normal) says
  whether it's a wall (a window goes flat on it, facing out) or a top (things
  stand on it).
- **The dev server is the Save button.** A web page can't write files, so a
  small Vite plugin adds `/__studio/designs` to the dev server. It checks the
  design, writes it to a temporary file and then renames it (a crash never
  leaves half a file), and tells an open game to reload.
- **Trust nothing read back in.** A design file could be edited by hand, so
  `designProblem()` checks it before the game uses it, `partValues()` clamps
  every setting, and unknown parts are skipped: a bad file can't break the game.

**Try it:**

1. Add a part to `designParts.ts`: a bird house (a box on a post with a cone
   roof). Which checks in `designParts.test.ts` does it get without you
   writing any?
2. Make roofs fit a round tower too (`roofFit` in `placement.ts`). What should
   a cone roof take from the tower?
3. Make a home in the Studio, save it as a new look for the Cottage, and open
   the game.

## Motion that means something

**Files:** `src/game/chimneys.ts`, `src/game/motion.ts`,
`src/ui/rollingNumber.ts`, `src/game/liveParts.ts`, `src/game/liveState.ts`,
`CityView.ts` (sprouting, leaving), `AmbientView.ts` (smoke), `Hud.ts`, and
their tests (`chimneys.test.ts`, `motion.test.ts`, `rollingNumber.test.ts`,
`liveParts.test.ts`)

- **Ask what a movement is for.** Each new one needed a reason: show that
  something is working (factory smoke), keep an effect after its cause (the
  counter waits for the coins), or bridge a sudden change (crops springing
  up, buildings shrinking away). "It looks cool" wasn't a reason, which is
  why the bubbles you scan all day got no extra bounce.
- **Mark places in a model instead of working them out.** A chimney is an
  empty object at the top of the chimney. It turns, moves and resizes with
  the building for free, so `getWorldPosition()` is always right. The Kenney
  models are files we don't edit, so their chimneys were measured once
  (splitting each model into its connected pieces and keeping the small
  upright ones on the roof) and added as markers when each file loads.
- **Copies keep data, not code.** Every building is a `clone()` of its
  model. A clone copies names and plain `userData` (numbers, text), so the
  markers come along; a function in `userData` wouldn't.
- **Don't trust the order of events.** Collecting changes the coins and
  sends coins flying in the same instant, in an order that depends on the
  code. So the counter doesn't react at once: on the next frame it knows
  whether icons are on their way, and waits for them. A deadline (HOLD_MS)
  means a lost flight can never freeze it.
- **An easing curve is a tiny function.** In goes `t`, from 0 at the start
  to 1 at the end; out comes how far along the movement is. `easeOutBack`
  overshoots like a spring (things arriving), `easeIn` speeds up (things
  leaving: gone in a blink), `easeOut` glides to a stop (numbers). Being
  plain functions, they're tested without a browser.
- **Leaving is two things.** A removed building is out of the town at once
  (no taps, no shade, no smoke); only its look lingers on the scene for
  200 ms. Keeping those apart means nobody can tap a building that's gone.
- **Every puff is a draw call.** The particles are separate meshes, so
  working smoke only comes from the six stacks nearest the middle of the
  view: a whole town costs a couple of dozen extra draw calls at most.
- **What can't be copied is made fresh.** The clock's hands, the ducks and
  the fountain's water need code to move, and copies lose code. So
  `liveParts.ts` makes them for each building as it's created, sharing the
  shapes and materials (made once) and owning only what's truly its own: a
  position, a turn, a list of hand places.
- **Many copies, one draw call.** The eight clock hands are one
  `InstancedMesh`: a shape drawn many times in one go, each copy with its
  own matrix (place, turn and size together). Instead of eight draw calls,
  one.
- **Move the picture, not the water.** The falling water never moves at
  all: its texture slides along it (`texture.offset`). A texture that
  repeats can slide forever. And the texture is made from numbers (a
  `DataTexture`), so it works in tests, where there's no page to draw on.
- **Check angles with math, not eyes.** Seen from an angle, a clock face is
  squashed sideways, and a minute hand lying sideways looked shorter than
  the hour hand, as if the time were mirrored. A test that works out which
  way each hand should point (clockwise, as you face it) showed the math was
  right; the fix was making the hands' lengths more different.
- **Don't make what nobody sees.** The lighthouse's beam is only made the
  first time it's dark. So the build menu's picture and the ghost you place
  (which never move) never have one, and a town that's always in daylight
  never pays for it.

**Try it:**

1. Make the Recycling Center smoke while it runs. Its model is
   `industrial/building-t`, with two chimney tops at (−0.598, 0.918, 0.474)
   and (−0.273, 0.774, −0.283), each 0.089 wide. Which test should get a new
   line?
2. Make the counters roll for 600 ms instead of 300. Which tests still pass,
   and does the game feel better or worse?
3. Give a harvested crop a quick shrink, like a removed building. Where in
   `CityView.update` does a crop vanish today?
4. Give the lighthouse a second beam, opposite the first (real ones often
   have two). How many draw calls does it add, and could it be none?
5. Make the ducks swim the other way round. Which test tells you if they'd
   swim backward (tail first)?

## Assets and download size

**Files:** `assets-src/spare-models/`, `src/game/farmModels.ts`, `src/game/TractorView.ts`,
`scripts/compress-models.mjs`, `src/game/modelLoading.ts`, `src/font.css`,
`src/game/shopFronts.ts`, `src/game/soldiers.ts`, `src/game/ArmyView.ts`,
`src/game/LeisureView.ts`, `src/game/wildlifeModels.ts`, `src/game/WildlifeView.ts`,
`src/game/modelPaints.ts`, `src/game/palette.ts`, `src/ui/thumbnails.ts`, `src/ui/sound.ts`, `src/ui/icons.ts`,
`public/manifest.webmanifest`, `index.html`

- **What's in `public/` is what players download.** The offline cache keeps
  every file there on a first visit, so a model nobody sees still costs every
  player its size. Spares belong outside `public/`, a copy away from use.
- **A file format can cost frames, not just bytes.** The farm animals came
  as `.fbx`. Three.js's FBX loader cut each into a piece for every run of
  faces of one color (106 for a cow), and every piece is a draw call, twice
  with its shadow. As `.glb` (made by `assets-src/blender/animals.py`), each
  animal is one piece per color: a farm went from about 1,400 draw calls to
  330, and the game dropped the FBX loader (52 kB) and 2.3 MB of files.
- **Load what's needed, when it's needed.** AnimalView asks for an animal's
  file only once a pen in the town needs it (`packAnimalsFor`), so a town
  without a pig pen never loads the pig.
- **Measure, don't remember.** Which way a wheel turns depends on how its
  model was built (the kit's axles run along x, the stand-in's along z), so
  `tractorWheel` works it out from the shape and from which way rolls the
  tractor forward. The test checks the meaning (the bit touching the ground
  moves backward), not the numbers.
- **Pack for the trip, unpack on arrival.** A model is mostly lists of
  numbers, each a 4-byte decimal. `npm run compress-models` rounds them to
  small whole numbers (*quantization*: 2 bytes for a corner instead of 4,
  1 for a color) and squeezes the lists (*meshopt*), so every model went from
  17.8 MB to 4.9 MB. But some of the game's code moves corners in place, and
  a rounded corner can only be from −1 to 1: move it 1.5 and it wraps round
  like an odometer. So the loader turns each list back into plain decimals
  as it arrives (`unpackVertices`). Small to download, the same once loaded.
- **"Should still work" is a guess; a test is an answer.** Before packing,
  the plan was "corner shading, chimneys, fitting and merging only read the
  numbers, so they'll be fine". The tests in `packedModels.test.ts` run each
  of them on the real packed files, and one showed the guess was wrong:
  merging failed until the models were unpacked.
- **When a tool can't do it, make its output easy to fix.** Blender's `.glb`
  export can't link to a picture file, so each of our 48 models carried its
  own copy of the palette. But it copies a picture file byte for byte. So
  `hv.py` saves the palette as a file first, and the packing step that runs
  after Blender (`compress-models.mjs`) can tell, by fingerprint, that each
  copy is that file, and swap it for a link: 0.54 MB less.
- **A package's defaults ship everything.** `import '@fontsource-variable/gabarito'`
  would declare all three of the font's files, and the build would ship
  them all. Declaring the one file the game needs (`src/font.css`) is a few
  lines, and a test that reads every character of the game's text keeps it
  honest. The same test found a quiet gap: Vitest hands tests empty text for
  `.css` files unless told otherwise, so an older test that "checked the
  styles" had been checking nothing.
- **Check which way a model faces before you dress it.** Kenney built the
  shops with their doors and shop windows on the far side, so in town every
  shop showed the camera its back. Half a turn in `fitToFootprint` fixes all
  ten for free: a half turn keeps width and depth, so each still fits its lot.
- **A picture, not words.** The shop signs show what each shop sells (a
  croissant from five squashed balls, a cup on a saucer, a cart) instead of
  its name: no font to load, any language, readable when it's tiny. And the
  product is on both faces, because a shop can be built facing any way and
  the camera turns.
- **Many shapes, one draw.** A shop front is 24 to 50 boxes, balls and
  cylinders. Drawn one by one, each would be a draw call (two with its
  shadow). The Kit merges them all into one mesh colored per corner, so the
  whole front costs one call. Where nobody looks closely (a product on a
  roof), fewer slices round each ball (`ROUND`) roughly halve the triangles.
- **Numbers measured on a model need a test that measures again.** Each
  awning starts at a different depth on each building (ledges, bands, a
  canopy of the model's own). The numbers in `SHOP_FRONTS` came from casting
  rays at the real model files, and `shopFronts.test.ts` casts the same rays:
  if a model or a number changes, the test says which awning came away from
  its wall.
- **Reuse a model by changing what it points at.** A soldier is a townsperson
  whose corners point at different squares of the color picture (new "UVs"):
  the clothes at olive, the shoes at black boots. The shape, the bones and
  the animations are all shared, so soldiers walk, run and stand like
  everyone else for the cost of one list of numbers per kind. The olives
  themselves are painted into a copy of the picture, so the townspeople keep
  their colors.
- **One color per triangle.** The graphics card blends a triangle's color
  between its three corners. If one corner pointed at olive and another at
  skin, the triangle would be painted with every square between them. So
  `soldiers.ts` moves whole squares (every corner that was in a square goes
  to the same new square), and a test checks every triangle.
- **Toys aren't built like people.** Kenney's characters have big heads and
  short arms: hands can't reach a helmet's brim, and seen from above, raised
  arms hide under the head. A push-up tips the body over its feet, which
  pushes the boots' toes into the ground, so the body is lifted until the toes
  rest on it. These numbers were measured on the real models, and the tests
  measure them again for all twelve.
- **Bigger can read better.** At the camera's distance, soldiers the
  townspeople's size were olive blobs on a dark parade ground. A third taller,
  with their files spaced for the helmets' width, the drill reads.
- **Load it only for the towns that need it.** The uniforms' code is its own
  small file, fetched when a town has an army base (`import('./soldiers')`):
  most towns never download it.
- **When a download fails, build it.** The plan was Quaternius's deer (the
  same artist as the farm animals), but Google Drive, where he keeps them,
  refused every file ("quota exceeded"), and no artist's own page had goats,
  rabbits or eagles in the town's style. The Kit that builds the shops'
  awnings built all four instead, in the town's own colors and bevels. A
  rule like "only from the artist's own page" saves you from a copy someone
  changed or relicensed, even when it costs a plan.
- **One shape, many places, one draw call.** Every deer body in the
  countryside is the same shape, so the game sends it to the graphics card
  once, with a list of where each copy goes (an `InstancedMesh`), and draws
  them all in one call. The stand-ins were up to fourteen meshes each, every
  one a draw call (twice, with its shadow): forty animals cost about 380
  calls; now all of them cost 11, and 9 more for their shadows.
- **Moving parts are separate pieces.** One merged shape can't bend, so an
  animal is a body, a head and one leg shape used four times. Each piece is
  built round the joint it turns about (the head round the neck, a leg from
  its hip down), so posing is just turning: a leg swings about its hip, a
  head dips about its neck. Opposite corners step together, like a real
  walk.
- **Work numbers out from the shape.** How far must a deer's head dip to
  reach the grass? Rather than guess an angle, `grazeAngle` turns the head
  down a little at a time until its lowest corner touches the grass. Change
  the neck, and the angle follows; the test checks the nose lands in the
  grass, not under it.
- **Fix it once, where it loads.** The rocks came from three kits in three
  colors. Instead of repainting them in the scenery, the wilds and the
  buildings separately, `paintModel` repaints each file once as it loads;
  everything made from it shows the fix, the build menu's pictures included.
- **"Doesn't say" isn't "zero".** The Nature Kit's files don't say how
  metallic a material is, and glTF's rule is that unsaid means fully metal.
  The same grey drew darker on that rock until it was made matte.
- **Same kit maker, different palette.** Kenney's industrial kit lists its
  swatches in another order. Code that assumed the other kits' order looked
  for a black row that isn't there, and lit the water tower's yellow band at
  night instead of the windows. Measuring the swatches found both.
- **Color tells them apart, a sign says which is which.** Three gray sheds
  became blue, green and wood; a roof sign then names each one.
- **Reuse the real drawing code with a pretend world.** A road's look
  depends on its neighbors, so alone it was a gray square. Rather than draw
  roads a second way for the menu, the picture hands RoadView a pretend
  town of three road tiles: the menu shows exactly what you'll build.
- **Noise is a sound too.** A poof or a pat isn't a note: it's random
  samples (a hiss) through a filter that keeps a slice of it. Slide the
  filter from high to low and the hiss sounds like dust settling.
- **Keep the decision apart from the speaker.** `ambienceMix` only decides
  how loud the sea, wind, birds and crickets should be; Sound only plays.
  So the rule "no crickets in a snowy winter" is a one-line test, no
  speakers needed.
- **An emoji is a request, not a picture.** The device draws it, from its
  own font. A phone older than the emoji gets a box. Swapping the newest
  ones for drawings of your own (or older emoji) means everyone sees the
  same thing.
- **A share card is read by other sites.** `og:image` must be a full
  address, because the app showing your link fetches it, not your page. And
  since the game never shows it, it stays out of the offline download.

**Try it:**

1. Give the farm a second tractor: download Kenney's Car Kit (kenney.nl,
   CC0), copy its plain `tractor.glb` into `public/models/cars/`, and pick
   one of the two tractors by the shed's id. Do its wheels need any new code?
2. Count the pieces yourself: in the browser console of the dev build, run
   `hearthvale.renderer.info.render.calls` with a farm on screen, then hide
   the animals (`hearthvale.animalView.setVisible(false)`) and run it again.
   How many draw calls does each animal cost?
3. Add an animal: download Quaternius's Farm Animals pack (CC0, the link is
   in `public/models/animals/License.txt`). If it has one the game doesn't
   use yet, convert it with `animals.py` and add it to `PACK` in
   `AnimalView.ts`. Which test tells you whether its animations came through?
4. See the wrap-round yourself: in `unpackVertices` (modelLoading.ts), add
   `return` as its first line, run `npx vitest run src/game/packedModels.test.ts`,
   and read which tests fail and why. Then take the line out again.
5. Pack a file by hand. Find the commit that added the packing script with
   `git log --oneline --diff-filter=A -- scripts/compress-models.mjs`; the
   `^` after its hash means "the commit before". Get the sedan as it was then
   into a folder of your own: `mkdir ~/pack-test` and
   `git show <hash>^:public/models/cars/sedan.glb > ~/pack-test/sedan.glb`.
   Run `npm run compress-models -- ~/pack-test` and compare the sizes. Run it
   a second time: why does it say "already packed"?
6. Break the font test on purpose: put `Łódź` in a quest's text in
   `src/data/quests.json` and run `npx vitest run src/tests/font.test.ts`.
   Which letters does it name, and why not the ó? (Look up U+00F3 in the
   latin range in `font.css`.) Then undo it.
7. Retint the town: in `assets-src/blender/hv.py`, change `'roofred'` in
   `COLORS` to another color, run `npm run models -- school` (it needs
   Blender) and start the game. The school's roof changes; what else does,
   though only the school was rebuilt? (Search `assets-src/blender/models/`
   for `roofred`.) Undo it with
   `git checkout assets-src/blender/hv.py public/models/hearthvale/`.
8. Repaint a shop: in `shopFronts.ts`, give the bakery
   `stripes: ['sunny', 'white']` and `frame: 'sunny'`, and open the game.
   (`Paint` takes a name from the Kit's `PALETTE` or a `'#rrggbb'` color.)
   Why does the bakery's model itself keep its colors?
9. Pull an awning off its wall: change the deli's `wall` from `0.61` to
   `0.7` and run `npx vitest run src/game/shopFronts.test.ts`. What does the
   message say, and what would the awning look like in the game? Undo it.
10. Draw a product of your own: add `'cake'` to `Product` and to `PRODUCTS`
    (a few `kit.cyl` layers and a `kit.ball` cherry on top) and give it to
    the café. Which test makes sure it fits on the board?
11. See the half turn: in `fitToFootprint` (models.ts), put `//` before the
    line that sets `wrapper.rotation.y = Math.PI`, then run the shop front
    tests and look at the shops in the game. Which tests fail, and why
    those? Take the `//` out again.
12. Change the uniform: in `soldiers.ts`, set `UNIFORM.shirt.color` to a
    desert tan (`'#c2a46e'`) and open a town with an Army Base. Why do the
    townspeople in the streets keep their own shirts?
13. Take off the helmet: in `dressHead`, return `dressed` instead of joining
    the helmet, and run `npx vitest run src/game/soldiers.test.ts`. Which test
    fails? Then put the helmet back and see what the head looks like without
    its hair in the game.
14. Drop a push-up on the ground: in `ArmyView.ts`, change `PUSH_UP.lift` to
    `[0.05, 0.07]` and run `npx vitest run src/game/armyAndLeisure.test.ts`.
    How far into the ground do the boots go? Undo it.
15. Give the swimmers caps: in `LeisureView.planBeach`, make a small half
    ball (`new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)`)
    in a bright color and put it on each swimmer with
    `person.hold('head', cap)`. How big must it be in the character's own
    units (`HEIGHT` tall), and how high above the head bone (at the neck)?
16. Count the copies: in the browser console of the dev build, open the
    countryside and run
    `[...hearthvale.wildlifeView.parts.values()].map((m) => m.count)`. Which
    number is the deer legs, and why is it four times another?
17. Raise a neck: in `wildlifeModels.ts`, move the deer's neck joint up from
    `DEER.neck`'s `0.22` to `0.27` and run
    `npx vitest run src/game/wildlife.test.ts`. Why does the grazing test
    fail, though `grazeAngle` tries every angle? (Compare how far the nose
    is from the joint with how high the joint is.) Undo it.
18. Make a black sheep of the goats: give one goat in each herd its own
    head and body colors, the way a stag gets its own head (`stag` in
    WildlifeView, `deerHead(k, true)`). How many more draw calls does it
    cost, and why that many?
19. Turn the eagles round: give `EAGLE_FLIGHT.speed` a minus sign and watch
    them in the game: they fly backward round their circles. Which line in
    `circling` assumes they go the other way? No test notices: write one in
    `wildlife.test.ts` that would (hint: run the view for a moment and see
    which way an eagle moved).
20. Pick your own stone: set `STONE_GREY` in `modelPaints.ts` to a sandy
    `'#c8b48a'` and open the game. Which buildings change besides the
    Boulders and the Stone Pile, and why do the Kit-built models' rocks
    change too?
21. Find a swatch: in `modelPaints.test.ts`, print `await paintedAreas(...)`
    for `'/public/models/suburban/fence-1x2.glb'`. Which swatch is the fence,
    and what share of it? Paint the Picket Fence red instead of white.
22. Break the upside-down check: in `repaintPixels` (palette.ts), look at
    `x = 4` instead of the row's last swatch and run the tests. Which fail,
    and what would the sheds have looked like in the game?
23. Paint a fourth shed: the Textile Mill or another factory on an
    `industrial/` model is still gray. Add it to `MODEL_PAINTS` with
    `shed(...)` in colors of your own. Which test should you extend so it
    can't share a color with the other three?
24. Bend the road in its picture: in `thumbnails.ts`, make the third of
    `ROAD_PICTURE_TILES` `{ x: 6, z: 7 }` and open the build menu. Why does
    the road now turn a corner (see `roadMask`), and which test fails?
25. Give the Railway Track a picture like the roads': it's drawn by
    `RailView`. What does its pretend town need that the roads' doesn't?
26. In `SOUNDS`, change the poof's first note's wave from `'noise'` to
    `'sine'` and remove a bench. Which test fails, and why does the sine
    sound more like a slide whistle than dust?
27. Make spring nights have frogs: add a `frogs` level to `AmbienceMix`
    and a `frogCroak` (low notes, about 200 Hz, gliding down). Which
    tests need a new line?
28. Add `'🪓'` (an axe, also from 2019) to a material's icon. Which test
    fails, and what are your two ways to fix it?
29. Paste the live game's link into a chat app (or an Open Graph preview
    site). Where do the title, the line under it and the picture come from
    in `index.html`?

---

## The audit

**Files:** `src/tests/simulation.test.ts`, `src/tests/audit.test.ts`, `scripts/leak-check.mjs`, `src/data/credits.test.ts`

- **Random play finds what examples miss.** Thousands of seeded random actions
  with invariants checked after each found a save-order bug no hand-written
  test would have looked for. Seeding makes every failure replayable.
- **Check the shape of state, not just values.** "Every tile points back at
  its building" catches a whole class of map bugs in one line.
- **Read the code for rules, not just crashes.** A free building claiming
  depreciation, a damaged park still lifting its neighbors: both ran without
  errors, and both were wrong.
- **Leaks are measured, not guessed.** Watching renderer.info's geometry count
  while repeating actions showed exactly which effects leaked: a count that
  climbs while the game sits idle is the giveaway.
- **Credits are part of the license.** A CC0 model can be used with no
  strings attached; a CC BY one only if its maker is named. A README rewrite
  once dropped four of those names and nobody noticed for six weeks, so
  `credits.test.ts` now reads every pack's `License.txt` and fails if a CC BY
  model isn't credited in the README and in Settings. A rule nobody remembers
  belongs in a test.

## Playing it like a newcomer

**Files:** `src/game/grid.ts` (`middleOfLots`), `src/game/Visit.ts`, `src/game/Game.ts`, `src/game/tutorial.ts`, `src/game/land.ts`, `src/game/save.ts` (`SaveHealth`), `src/style.css` (`.coach-skip`, `.reduce-motion .toast`)

Every test passed, yet playing the game from a fresh start and from a big
town turned up bugs no test was looking for.

- **A fixed point goes stale when the world changes.** A visit pointed the
  camera at (0, 0, 0), the middle of the world. That was the middle of a
  neighbor's town until the world grew from 6 to 8 lots a side (Stage 13):
  the new land went east and south, so the starting lots' middle moved to
  (−10, 0, −10) and every visit opened with their town pushed up under the
  top bar, its 🤝 bubbles off the screen. Nothing crashed, so nothing failed.
  The fix works the middle out from the land (`middleOfLots`), the same way 🏠
  already did, and a test checks every neighbor's town sits there.
- **A button should do what its label says.** During a visit, 🏠 "Back to my
  town" only slid the view over the neighbor's town. Now it goes home.
- **Timers and instructions have to agree.** The tutorial's second step says
  "Tap the 🪙 over your Cottage", but a new Cottage's first rent took 30
  seconds, while the starting strawberries ripened in 20. So a new player
  was asked for a coin that wasn't there, and saw a 🍓 instead. The fix was
  in the data, not the tutorial: the starting Cottage's first rent is ready
  at once (`rentReady` in `land.ts`).
- **Let people do things in their own order.** Tapping 🍓 first left the
  coach asking for a harvest that had already happened. A step only listened
  for its event while it was the current one; now the tutorial also notes
  later steps done early (`early`) and skips them when it gets there. The
  list is saved, so it's a change to the save, made safely: the field is
  optional, older saves without it load (a test proves it), and a damaged
  value is ignored rather than trusted.
- **Make the tap area bigger than the words.** "Skip tutorial" was 17 px
  tall, hard to hit with a finger. Padding grows the area you can tap, and a
  negative margin of nearly the same size gives the space back, so nothing
  else on the card moves.
- **An error nobody sees is a silent data loss.** When the browser refused
  to store the save (a full device, blocked site data), the game wrote a
  `console.warn` and carried on, so the player built a town that wouldn't
  be there next time. Catching an error isn't the end of handling it: the
  person it affects has to hear about it, once, in words that say what to do
  (`SaveHealth` warns, reminds every few minutes, and says when it's fixed).
- **Test your accessibility setting with real messages.** Reduce motion cuts
  every animation to 0.01 ms. A toast fades in and then out, and its
  animation keeps the last frame (`forwards`), which is transparent, so with
  Reduce motion every toast was invisible. A setting meant to make the game
  easier to use was hiding its messages. Things that carry information
  should never depend on an animation to be seen.

**Try it:**

1. Search the code for other `0, 0, 0` points. Which of them mean "the middle
   of the town" and which really mean "the middle of the world"?
2. Make the starting strawberries ripen 40 seconds in instead of 20. Which
   test tells you the coach's promise ("almost ripe") is still kept?
3. Make the game warn about a failed save only after two failures in a row
   (one could be a hiccup). Which `SaveHealth` test needs a new line, and
   is it worth the risk?

---

## Phone screens: the whole town at a glance

**Files:** `src/game/viewFit.ts`, `src/game/CameraController.ts`, `src/style.css`, `scripts/topbar-check.mjs`

- **Fit the thing, not the screen.** "Zoom out until the town fits" is a
  small sum: put the town's corners through the camera's right and up
  directions, see how wide and tall it comes out, and divide the free space
  by that. With an orthographic camera there's no perspective, so it's exact.
- **The free area isn't the whole screen.** The top bar on a phone can be
  twice as tall as the bar at the bottom, so the town's middle goes in the
  middle of what's left, not the middle of the screen. Measuring the bars
  (rather than guessing their size) keeps it right at any interface size.
- **A limit made for one shape of screen.** The farthest zoom was chosen on
  a wide screen; on a phone held upright the same zoom showed less than half
  as much across. Scaling the limit by the screen's shape gives every screen
  the same view all the way out.
- **Who moved the view?** The tutorial waits for the player to look around.
  The game's own zooms (🏠, arriving at a neighbor's) go round the `onMove`
  signal, so they can't tick that step off for the player.
- **When the docs and the code disagree, look at the screen.** FEATURES said
  "one-row top bar" and a comment in `style.css` said "two rows", both
  written the same day. On a real 360px phone it was three rows, and five at
  320px: buttons had been added to the right side over the weeks, and each
  one squeezed the counters. Putting the buttons in two rows of three keeps
  the bar at two, and a script now measures it, so the next button added
  can't quietly undo that.

**Try it:**

1. Turn the view (Q) and press 🏠. Which part of `fitView` makes the turned
   view fit as well as the usual one?
2. Lower `TOWN_HEIGHT` to 0 and press 🏠 in a town with a tall building near
   the back. What gets cut off, and which test would you add to catch it?
3. Add a seventh round button to the top bar and run
   `scripts/topbar-check.mjs`. At which width does it fail first, and what
   would you change in `style.css`?

---

## Photo mode: a picture of your town

**Files:** `src/game/photo.ts`, `src/ui/PhotoBar.ts`, `src/game/Game.ts` (`enterPhotoMode`, `takePhoto`), `src/style.css` (`.photo-mode`)

- **A canvas forgets its picture.** To be fast, WebGL empties what it drew as
  soon as the browser has shown it, so reading the canvas a moment later
  gives you a blank picture. The fix isn't to keep every frame (that costs
  speed all the time) but to draw once more and read it straight away, in
  the same step.
- **Hide with one switch.** Photo mode adds one class, `photo-mode`, to the
  game's container, and a few CSS rules hide the bars and the coach. Taking
  the class away brings everything back exactly as it was, with no list of
  hidden things to remember.
- **Block the action, keep the camera.** Taps are swallowed before they can
  collect or select (`interceptClick`), and the "drag a building" hook is put
  aside while panning, zooming and turning still work. Turning off only what
  could go wrong beats turning off input altogether.
- **Some things only work right after a tap.** Browsers open the share sheet
  only while a tap is fresh, so the photo can't wait for anything slow
  first. That's why it's turned into a file at once (`dataUrlToBlob`)
  instead of with `canvas.toBlob`, which hands it back later.
- **Choose by the device, not just by what the browser can do.** Some
  computers can share files too, but people expect a photo to land in their
  Downloads there, and a share sheet on a phone. `photoDelivery` decides
  from the pointer (a finger or a mouse) as well as from what's possible.
- **Don't take the browser's keys.** Ctrl+P (Cmd+P on a Mac) is Print, so P
  with a modifier is left alone. And a held-down key repeats: without
  checking `e.repeat`, holding P would switch photo mode on and off again
  and again.

**Try it:**

1. Take a photo with the miniature look switched on (Settings). Is it in the
   photo? Find the line in `takePhoto` that decides that.
2. Put the town's name in a corner of every photo: draw the picture onto a
   2D canvas, add the text with `fillText`, and save that canvas instead.
   Why can't you simply put an HTML label on screen and have it show up?
3. Let Space take the photo while photo mode is on. What stops a held-down
   Space from taking thirty photos in a row?

---

## Safer saves: two copies and backups

**Files:** `src/game/saveVault.ts`, `src/game/save.ts` (`readSave`, `replaceTown`, `AutoSaver`), `src/ui/SettingsPanel.ts` (Backups), `src/main.ts`

- **Two places beat one.** localStorage is quick and *synchronous* (the save
  is written before the next line runs, so even a closing page gets it), but
  it's small. IndexedDB is roomy but *asynchronous*: it answers later,
  through a Promise. Saving to both, and counting a save as safe if either
  one took it, gets you the strengths of each.
- **"Later" can mean "never".** On a few phones IndexedDB doesn't answer at
  all. So every call races a timer (`withinTime`): whichever finishes first
  wins, and the game never waits more than 3 seconds. Anything that can hang
  needs a way out.
- **Listen before you wait.** `main.ts` now waits a moment for IndexedDB
  before starting the game. The service worker (offline play) registers on
  the page's `load` event, and an event that has already happened doesn't
  fire again for a listener added later. Set up after the wait, it could
  miss `load` and never register, so it's set up first.
- **When order matters, take turns.** Two saves sent at once could reach
  IndexedDB in the wrong order, the older one landing last. `inTurn` chains
  each change onto the one before it (a queue made of Promises), so they
  land in the order they were made.
- **Choose by time, never throw anything away.** At startup `readSave`
  compares the two saves' `savedAt` and opens the newer. A damaged one never
  wins, and it isn't deleted either: it's moved aside for Settings to
  download.
- **Look before you overwrite.** This rule is what makes "no save is ever
  lost" true. Before the copy is first written over, the vault checks what
  it holds, and anything that isn't this town's own older save is kept in
  Backups first. When it can't check (IndexedDB out of reach), a small note
  in localStorage makes the next visit check instead.
- **Test the promise, not just the parts.** `saferSaves.test.ts` plays 200
  random games where storage fails at random, and after every restart checks
  that every town ever saved can still be found. To see whether a test is
  worth having, break the code on purpose: each safety rule here, broken,
  makes at least one test fail.
- **Ask without nagging.** `navigator.storage.persist()` asks the browser to
  keep the site's data when space runs short. Chrome and Safari decide by
  themselves; Firefox asks the player. So the game asks by itself only where
  no question can pop up, and elsewhere only when the player presses 🔒.

**Try it:**

1. Open the game, then your browser's developer tools → Application (Storage
   in Safari) → IndexedDB → hearthvale → saves. Watch `latest` change as you
   play. Now delete `hearthvale.save` from Local Storage and reload: which
   town opens, and which line of `readSave` decided it?
2. Change `BACKUP_DAYS` to 7 in `saveVault.ts` and run `npm test`. Which test
   fails, and what does its message tell you?
3. In `lookAfterWhatWasThere`, comment out the line that calls `putKept`,
   and run `npx vitest run src/tests/saferSaves.test.ts`. Read the first
   failure: which town was lost, at which seed and step? Put the line back.

---

## The tutorial's second chapter: lessons

**Files:** `src/game/tutorial.ts` (`LESSONS`, `Tutorial`), `src/game/GameState.ts` (`follow`), `src/game/Taxes.ts` (`hasPaid`), `src/ui/Coach.ts`, `src/ui/TipCard.ts`, `src/game/Game.ts` (`openTaxes`, the daily gift)

- **Data, not code paths.** Each lesson is an object: an `id`, an `opened`
  test, and a list of steps written like the first chapter's. Adding a
  lesson about, say, the airport means adding an object to `LESSONS`; the
  coach, the saves and the skip button already work for it.
- **Read the numbers from one place.** The harbor's lesson starts at
  `HARBOR_LEVEL`, which is worked out from the buildings marked `harbor`.
  Typing `9` instead would work today, and break quietly the day someone
  moves the Fishing Pier to level 10: the coach would ask for a building
  you can't build yet. A test checks the two agree.
- **One question, one answer.** Everything that waits for the coach asks
  `tutorial.current`. Making `current` return a lesson's step (once the
  first chapter is over) made the tip card wait for lessons too, without
  touching it. The daily gift asks a different question on purpose
  (`inFirstChapter`), and the comment says why.
- **Telling "nothing yet" from "too old to say".** A new save writes
  `lessons: { done: [] }` even when it's empty. Leaving it out would make
  it look like a save from before lessons, which is read differently (a
  part already open counts as learned). An empty list and a missing one
  mean different things.
- **Check what's true, don't remember what happened.** The first chapter
  remembers steps done early (`early`). Lessons instead look at the town
  each time they get to a step (`alreadyDone`: is there a Fishing Pier?).
  That still works after a reload, with an admin-tool level jump, or with a
  pier brought back from storage: nothing to keep in step.
- **A test that can't fail isn't testing anything.** Each rule was broken
  on purpose to see a test fail. Two didn't at first. Starting a lesson
  behind the first chapter changed nothing on screen, only the save. And
  the replay test used the harbor, where a restarted lesson lands on the
  same step anyway (the pier was built). Both tests now check what really
  differs.

**Try it:**

1. In a new town, turn on Settings → Admin tools, then in 🛠️ type 9 by
   the level and press Set. Which card shows: the first chapter's or the
   harbor's? Skip the tutorial and watch the card change. Which method put
   the lesson on it?
2. Add a fourth lesson to `LESSONS` for the airport (`opened` when the
   level reaches the Airport's `unlockLevel`, with one "Got it" step). Run
   `npx vitest run src/game/tutorialLessons.test.ts`. Does the "every step
   has its own id" test still pass? What else would you test?
3. In `Tutorial.load`, delete the line that marks open lessons done for
   saves from before lessons, and run the same tests. Which test fails, and
   what would an old town's player see if this shipped? Put the line back.

## Seasons: the real calendar, crops and weather

**Files:** `src/game/seasons.ts` (`seasonAt`, `SEASON_WEATHER`, `yearPosition`, `leafTurn`), `src/game/crops.ts` (`inSeason`, `growSecondsOf`), `src/game/ProductionSystem.ts` (`plant`, `harvest`), `src/game/settings.ts` (`season`, the Snow mode change), `src/game/WeatherView.ts` (`setSeason`), `src/game/scenery.ts` (`setFall`), `src/game/Game.ts` (`applySeason`), `src/ui/Hud.ts` (`setSeason`)

- **Decide once, and write it down.** A crop planted in its season gets
  `inSeason: true` at that moment. The alternative, asking "is it in season
  now?" whenever it ripens or is sold, sounds the same but isn't: switch
  Settings to the crop's season just before harvesting and every crop
  would get the bonus; a crop planted on the last evening of spring would
  lose it overnight. Settling it at planting keeps the crop picker's
  promise ("ready in 48 s, +25% harvest"), and is why the bonus is saved.
- **Take the time you're given.** `seasonAt(choice, now)` reads the season
  from the planting's own timestamp, never from today's date. The game
  passes the real time; the tests pass fixed times in January 1970, which
  is always winter. A test that read today's date would pass in December
  and fail in April. To be sure none does, the whole suite was run four
  times with the calendar forced to each season.
- **Old saves, new meaning.** The `snowMode` switch became a choice:
  Settings → Season. `SettingsStore.load` turns `snowMode: true` into a held
  winter, so a player who liked snow keeps it, and stops writing the old
  key. A season that isn't one of the five (a damaged save) follows the
  calendar, so the weather never looks up a season that doesn't exist.
- **Cheap looks: values, not things.** The grass tint is a material color,
  the turning leaves are one shader value shared by every tree model, and
  the round trees' crowns are repainted only when the season changes. No
  new meshes means no new draw calls. Game checks the season every half
  minute, not every frame: the calendar's season only turns at midnight.
- **Bounds make random things testable.** Showers start at random times,
  but always within the season's range. So the weather test runs the clock
  a second at a time and checks the bounds: a spring dry spell is between
  100 and 200 seconds, and summer's never are, so a mistake that kept
  summer's schedule can't pass.
- **Watch what a mutation can't see.** Two rules survived being broken at
  first. The summary after a break counted a withered crop the same with
  either grow time, until the test left at a moment between the two. And
  the schedule test's bounds held for summer as well as spring, until it
  checked both ends of spring's range.
- **Measure the change, not the noise.** To show the seasons add no draw
  calls, the first browser check read the count a few seconds apart, one
  season after another, and got different numbers each time: boats sail in
  and out of view. Drawing every season in turn within one moment, with no
  frames in between, gave the same count for summer, fall and spring, every
  run. Frame time had the same trap: winter once came out 50% slower,
  because another program started at that moment. Showing and hiding the
  falling snow in turn, four times each, put any slowdown on both sides
  alike, and the snow's own cost turned out to be nothing measurable.

**Try it:**

1. In Settings, set Season to Always spring, then tap an empty plot (🌱).
   What does the crop picker say about Strawberries, and about Wheat? Plant
   Strawberries and time it. Then try Always fall.
2. In `SEASON_WEATHER`, give summer the same dry spells as spring and run
   `npx vitest run src/game/seasons.test.ts`. Which test fails, and why
   does that test exist? Put it back.
3. In `ProductionSystem.harvest`, move the line that reads
   `plot.crop?.inSeason` below `plot.crop = null`, and run the same tests.
   What goes wrong for the player? Why does the comment on that line say
   "read before the plot is cleared"?

## Ideas for later

- More model packs (a commercial district)
- State taxes alongside federal ones, or a second country's tax rules
