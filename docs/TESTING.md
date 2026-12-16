# Testing

`npm test` runs every automated test (Vitest, in plain Node: the game rules
don't need a browser). The test plan below maps each item to the test that
checks it. The plan's suites live in `src/tests/`, one file per section, with
tests named after the plan's lines; the rest of the tests sit beside the code
they check (`src/game/*.test.ts`).

| Command | What it runs |
|---|---|
| `npm test` | All unit, data and test-plan tests |
| `npx vitest run src/tests` | Just the test plan |
| `npm run typecheck` | The TypeScript checker |
| `npm run balance` | Regenerates the balancing worksheet ([BALANCE.md](BALANCE.md)) |

## Placement — `src/tests/placement.test.ts`

| Plan item | Test |
|---|---|
| Reject placement outside unlocked land | rejects placement outside unlocked land |
| Reject overlapping footprints | rejects overlapping footprints |
| Reject placement when coins or materials are insufficient | rejects placement when coins are insufficient; rejects finishing construction or buying land when materials are short (materials are paid when construction finishes, not when placing) |
| Failed placement doesn't deduct resources | does not deduct anything when placement fails (the whole save is compared before and after) |
| Road-access requirements | enforces road access for shops |
| Moving updates the footprint | updates the footprint when a building moves or turns (and after reloading) |

## Economy — `src/tests/economy.test.ts`

| Plan item | Test |
|---|---|
| Collecting income increases the correct balance | adds collected income to the coin balance, and nothing else; pays debt from income before coins |
| Costs are deducted once | deducts each cost exactly once |
| Balances can't go below zero | never lets a balance go below zero (coins, goods, materials; bills become debt) |
| Rewards can't be collected twice | pays each reward only once (income, quests, level rewards after reload) |
| Invalid actions don't change the state | leaves the state untouched when an action is invalid (13 invalid actions, whole save compared) |

## Production — `src/tests/production.test.ts`

| Plan item | Test |
|---|---|
| Correct completion time | starts with the right completion time (income, crops, construction) |
| Not ready before completion | is not ready before its completion time |
| Ready after completion | is ready once its completion time comes, and stays ready |
| Reloading preserves the timestamp | keeps completion times through a save and reload |
| Collection returns the correct rewards | pays the right rewards when collected (coins and XP) |
| A collected cycle can't be collected again | cannot collect the same cycle twice |

## Quests and progression — `src/tests/questsProgression.test.ts`

| Plan item | Test |
|---|---|
| Relevant events increment the right objectives | count relevant events toward the right objectives |
| Unrelated events don't | ignore unrelated events |
| A completed objective stays completed | keep a completed objective completed (even if a "have 3 homes" drops to 2, and after reloading) |
| Quest rewards are awarded once | pay their reward once (also after reloading) |
| Level thresholds trigger the right unlocks | unlocks exactly the right content at each level threshold (levels 2–13, one XP short and exactly on) |
| Content stays unlocked after loading | keeps content unlocked after loading a save |

## Saves — `src/tests/saves.test.ts`, `src/game/save.test.ts`, `src/game/SaveSystem.test.ts`

| Plan item | Test |
|---|---|
| Resources and placed buildings | keeps resources and placed buildings (including debt, turned and stored buildings) |
| Active production | keeps production in progress (income timers, crops, construction, shop shelves) |
| Quests, level, inventory and land | keeps quests, level, inventory and land |
| Older versions migrated or rejected safely | upgrades older versions, and rejects newer ones safely; `save.test.ts` covers each version step |
| Invalid save data doesn't crash | starts a new town instead of crashing on invalid save data (bad JSON, `null`, numbers, arrays, a save with nothing in it, a save missing a section); refuses to import a damaged file |

Every save is tried on a throwaway game first (`SaveSystem.canLoad`), so one
that has the right version but missing parts is set aside as a backup instead
of half-loading or stopping the game.

## Updates and recovery (offline cache)

A blank screen on a phone after an update was traced to the service worker:
GitHub Pages lets browsers reuse the page for 10 minutes, so a new version
could cache the **old** page with the **new** code, and the old page asks for
a code file that no longer exists. Tested in a browser against a local copy
served from a subfolder:

- A "deploy" whose page is stale: the new version refuses to install (and
  deletes its half-filled cache); the old version keeps running normally.
- A real deploy: the new version takes over, the game offers "Update ready",
  and after reloading it runs the new code, offline too.
- Recovery from the broken state itself (the previous version's worker with a
  page naming a missing file): after the fix is published, the first reload
  installs it in the background and the second starts the game.

## Stage 5 polish — `src/tests/stage5.test.ts`

**Older saves:** saves written before each recent addition (tips, the
financial report, events and factories, neighbors and parades) are built by
removing those sections from a current save. Each loads, keeps its whole town
and coins, works with the new features from then on, and saves again with
every section, which loads back identically.

**Tips** wait for the tutorial, show one at a time and only once, can be
turned off, and remember what was read across a save.

**Phone performance** (browser, phone-sized window, a 125-building town with
walkers and traffic): the development build reports the last frame's draw
calls (`<body data-draw-calls>`). Simple-shape buildings were drawn as dozens
of separate parts each (an Apartment Block alone was over 50); merging each
building's parts by color took the frame from **986 to 369 draw calls**,
looking the same. Their shapes are now also freed when a building is
demolished. Headless browsers draw in software, so this counts work, not
frame rate; the automatic quality steps (quality.ts) still handle slow phones.

## Simulation and audit — `src/tests/simulation.test.ts`, `src/tests/audit.test.ts`

The audit added a **simulation**: 20 runs of 3,000 random actions each, the
way a curious player might try anything in any order (building, moving,
storing, collecting, farming, upgrading, buying land, disasters, repairs,
parades, ships, neighbors, admin powers, months of taxes, saving and loading).
After every step it checks what must always be true: coins, debt, goods and
materials never negative or NaN; every building's tiles on the map point back
at it, with no tile shared and nothing on land the town doesn't own; the tax
books hold only real numbers; and a save, loaded and saved again, comes out
exactly the same. A failure names the seed and step, so it replays exactly.

Bugs it and the code review found are pinned in `audit.test.ts`: Admin free
building allowed a second one-of-a-kind building; damage and repairs didn't
update neighborhood bonuses; damaged buildings could be upgraded; a free
(Admin) building claimed depreciation on money never spent; the tax books
saved their assets in a varying order.

**Leak check** (`scripts/leak-check.mjs`, in a browser against `npm run dev`):
a large town built and torn down repeatedly, every disaster, snow on and off,
then idle, reading the graphics card's geometry count. It found two leaks, now
fixed: farm animals rebuilt from new shapes on every town change, and each
flock of birds; and disasters not freeing their shapes. After the fixes the
count levels off (one-time setup the first time an effect runs) and stays
flat while idle, with no console errors.

**Not covered here:** real phones' performance. Headless browsers draw in
software, so frame rates there say nothing about a phone's GPU; the game's
automatic quality steps (quality.ts) handle slow devices.

## Design Studio — `src/game/designParts.test.ts`, `src/studio/Editor.test.ts`

| What | How it's checked |
|---|---|
| Every part builds | Each kind is built at its defaults, its smallest and its biggest settings; wall parts stand out of the wall, ground parts stand on the ground |
| Settings stay valid | `partValues` clamps numbers, refuses unknown colors and choices; every field has a default |
| Designs are checked before the game uses them | `designProblem` (ids, sizes, prices, part counts); decorations and looks come out as building types; the game's model and footprint tests build every design |
| Editing | Adding, moving and turning with attached parts, resizing (attached parts stay on their faces), undo and redo (a drag is one step), copy, mirror, delete with what's attached |
| The starting designs | Valid, every setting kept as the Studio keeps it, and inside their lots |
| Placement math | Snapping, which face was hit, arrow keys relative to the camera, lot fit, roofs fitting a building |

The Studio itself was checked in a browser: placing on the ground, on walls
and on tops, dragging, undo, saving and opening; then the saved designs in
the game (a decoration built from Build → 🌳 Decor, and every Cottage wearing
a new look).

## Motion — `src/game/motion.test.ts`, `src/game/chimneys.test.ts`, `src/ui/rollingNumber.test.ts`, `src/game/liveParts.test.ts`

| What | How it's checked |
|---|---|
| Easing curves | Each starts at 0 and ends at 1; ease-out-back overshoots by about 10%; ease-out never goes backward or past the end; a crop springs from its starting height to full; a removed building shrinks steadily to 30% |
| Chimneys | Every listed model is one a building uses; the homes, factories and Power Plant with chimneys have them; markers survive copying (every building is a copy); code-built chimneys sit above the roof, on the lot, and move with `within()`; a model without chimneys gets none |
| When buildings smoke | Homes and the Power Plant while they work (not while damaged); a factory only while it makes a batch, not idle or waiting to be collected; puffs grow with a stack's width, within limits |
| Rolling counters | A new number rolls in 300 ms and lands exactly, up or down; it waits while icons fly (whichever comes first, the change or the icons), for every flight, but never longer than HOLD_MS; a newer number mid-roll carries on from where it is; it bumps once, not twice; Reduce motion shows changes at once |
| Which buildings move | Only models buildings use have moving parts; other models and Design Studio looks get none; the parts come with the building (after its model loads) and stay on its lot; removing it frees the hands' own list and keeps the shared shapes |
| Clock Tower | The hands' angles for a time; on all four faces each hand points the way a clock's would, clockwise as you face it (checked at 10:10, 15:45, midnight, 6:30); one pair per face, on its hub, the minute hand the longer; a minute's tick eases over 300 ms; bigger changes, going backward and Reduce motion jump; a new minute mid-tick carries on from where the hands are; the hands follow the hour the game shows |
| Lighthouse | Shines from its lamp room (the model's glowing glass); no beam until it's dark (none in pictures or the ghost); fades in with the street lamps (half as bright at dusk) and goes by day; one turn every 8 s, clockwise; none with Reduce motion; can't be tapped, left out of the building's size |
| Duck Pond | Over a whole lap both ducks stay in the water and clear of every lily pad; the duckling never touches its mother; they face the way they swim; they move with time and hold still with Reduce motion |
| Fountain | The streaks slide down, the ripples out, the jet spurts; all hold still with Reduce motion; the falling water lands inside the basin, on its water, and casts no shadow; the basin's water shows (a ray straight down hits shiny water, not the stone that used to cover it) |

**In the game** (dev server, a test town with every kind of chimney): 18
chimney markers, each on its chimney (screenshots with a red ball on each), and
every smoke puff within a tile of one; the coin counter kept its number until
the coins landed (0.83 s), then rolled up; a crop planted while watching
sprang from 60% to 104% of its height and settled in 0.3 s; a removed house
shrank to 32% and was gone in 0.25 s with a puff of dust, and couldn't be
tapped from the start. With Reduce motion: numbers changed at once, removed
buildings vanished at once, no smoke. Draw calls (real GPU, 1280 × 800, every
render pass): zoomed in on the factories 469 → 476, the whole town 410 → 439
(the smoke puffs), frame time unchanged.

The moving landmarks, in the same town: close-ups showed the hands at 10:10
and 15:45, the ducks swimming one behind the other, and water falling from
both bowls with rings spreading in a basin that now shows its water; the beam
swept at night and was gone by day; the build menu's pictures had hands,
ducks and water but no beam. With Reduce motion nothing moved and there was
no beam. They add 8 draw calls by day and 9 at night (counted from the
parts: hands 1, beam 1, water 3, ducks 2 plus their 2 shadows), well inside
the run-to-run noise of a whole town (±10). In the production build they
download as their own 6 KB file with the kit models, with no console errors
(only the known missing favicon).

## Credits — `src/data/credits.test.ts`

| Plan item | How it's checked |
|---|---|
| Every model pack carries its license | Each folder under `public/models` that holds models has a `License.txt` (except `hearthvale/`, our own models) |
| Every CC BY model is credited | Each model a `License.txt` lists as CC BY is named with a link in the README's Credits, and by name in the credits at the bottom of Settings (`src/ui/credits.ts`) |
| The check can't pass by checking nothing | It must find the four CC BY models we know of (Jet, Chicken, Bulldozer, Dump truck); a pack that is CC BY as a whole, like Polyfork, must be listed in the test with the name its credit needs |

Tried by hand: renaming a credit, or moving a `License.txt` away, makes the
test fail and name what's missing.

## Found by playing — `src/game/neighbors.test.ts`, `src/game/tutorial.test.ts`, `src/game/save.test.ts`

Bugs found by playing the game in a browser (a fresh town and a big test
town, on a desktop and a 390 × 844 phone screen), each pinned by a test:

| Bug | Test |
|---|---|
| A neighbor's town opened off-center, pushed up under the top bar with its 🤝 bubbles off the screen (the camera looked at the world's middle, not the town's, since the world grew) | neighbor towns "are in the middle of the view when you arrive": every neighbor at levels 1, 7 and 20 has its town centered within 2 tiles of `middleOfLots` of its land, which is (−10, −10), not (0, 0) |
| The tutorial's second step, "Tap the 🪙 over your Cottage", came 28 s before there was a 🪙 (the strawberries ripened first, at 18 s) | "starts a new town with the first rent waiting": the Cottage is ready the moment the town starts; the strawberries ripen 20 s later |
| Tapping 🍓 before 🪙 left the coach saying "Your strawberries are almost ripe" over an empty plot until a whole new crop grew | "skips a step you did before the coach asked for it"; "also counts a screen opened early, but not a 'Got it' step"; "remembers steps done early through a save, and loads saves from before it did" (a save without the new `early` list, and a damaged one); "loads a whole save written before steps done early were remembered" (through `SaveSystem.canLoad` and `load`) |
| When the browser refused to store the save, autosaves failed with only a console message: the player kept building a town that wouldn't be there next time | "warns at the first failure, reminds every few minutes, and says when saving works again" (`SaveHealth`); "hears how every automatic save went, but not 'Save now', or saves turned off for a new town" (`AutoSaver` with a stand-in page, document and storage that fills up, on fake timers) |
| With Reduce motion on, toasts were invisible (opacity 0): the cut-short fade-out held its last, transparent frame | Checked in the browser (CSS): a toast's opacity half a second in was 0 with Reduce motion before the fix, 1 after |

**In the game:** visiting Rosa now opens with her crossroads in the middle of
the screen and every 🤝 bubble in view (before: the bubbles sat 26–81 px above
the top of the screen); 🏠 and the Home key during a visit go home, back to
where your view was.

A fresh town, played both ways round: the 🪙 shows as the game opens.
🍓 first, then 🪙: the coach moves straight on to "Tap the empty plot (🌱)",
and still does after a reload (the save holds `early: ["harvest"]`). 🪙 first,
then 🍓: the usual order, unchanged. "Skip tutorial" now takes taps 39 px tall
instead of 17 (85 × 39, was 77 × 17), with the card's layout identical to the
pixel on a desktop and a phone.

Saving refused (every `localStorage.setItem` made to throw a quota error), on
a desktop and on a phone with Reduce motion: the warning showed a second
after the next change, fully visible, and didn't repeat a moment later;
"Update now" said "⚠️ Not saved" and offered Update anyway (which applied)
or Later; once storage worked again the next autosave said "Saving works
again", and Update now applied straight away.

## Models and download size — `src/game/farm.test.ts`, `src/game/animals.test.ts`, `src/game/packedModels.test.ts`, `src/tests/font.test.ts`

| Plan item | How it's checked |
|---|---|
| The tractor's wheels roll the right way | For the kit's wheel (axle along x, model turned a quarter), the stand-in's four wheels (axles along z) and a parked tractor (turned too): turning each wheel its "forward" way moves the spot touching the ground backward, as a rolling wheel does. Flipping the rule fails all three tests |
| Each wheel's size is measured | The kit's back wheel comes out 0.438 × 0.24 across its middle; the stand-in's 0.13 and 0.07 × 1.3 |
| Farm animals are `.glb`, no `.fbx` left | The five files are there and no `.fbx` is; nothing in the game's code mentions the FBX loader |
| They keep what the game plays | Idle for all, WalkSlow for the cow and the horse, named plainly (read from each file's JSON) |
| At most 4 bones per point | Every part has one set of bones (`JOINTS_0`) and no second (`JOINTS_1`, `WEIGHTS_1`) |
| Solid, outsides only | Every material is opaque with full alpha and one-sided (Blender read the pack as see-through: the animals were invisible but for their shadows) |
| Loaded only when a pen needs them | `packAnimalsFor`: nothing for a town without pens or with only a coop; a pig pen wants the pig, a cow pasture the cow and the horse, a sheep meadow the sheep and the dog; two pig pens still want one pig |
| Every model file is packed | Each `.glb` under `public/models` says it needs meshopt and quantization; the kits' models (Kenney's and ours) link to a picture in their folder's `Textures/` that's there, rather than carrying a copy |
| Our own models share one palette | All 48 in `hearthvale/` link to `Textures/palette.png`, a 512 × 512 PNG. Putting back one model with its own copy fails two tests. Rebuilt with `npm run models`, every model measures exactly as before (box, corners, triangles), and the palette is byte for byte the copy the models carried |
| They all load and unpack | Every file loads with the game's loader (`createModelLoader`) and, after `unpackVertices`, has only plain decimals (bone numbers aside) and a real, finite size |
| Unpacking moves nothing | For a house, a car, our own school, a tree, a person, an animal and a Polyfork machine, every corner is where it was before unpacking, to 0.00001 |
| Why unpack at all | Moving a packed car body 1.5 along wraps most corners round (past 1 they come back from −1); unpacked, every corner lands where it should. Turning `unpackVertices` off fails 5 tests (merging and mesh parts among them) |
| People stand as tall as before packing | Bone numbers stay whole, and two townspeople in their idle pose are as tall as before (0.8277 and 0.7928), so `characters.ts` sizes them the same |
| Corner shading | The same model shaded from packed and from unpacked numbers: under 3% of corners differ by more than 0.01 (rays that graze an edge), under 0.002 on average; corners still darker than open walls |
| Chimneys | Every chimney top in `CHIMNEY_TOPS` is still the highest point of the model inside the chimney's width |
| Fitting to the lot | Four buildings and a car measure as they did before packing, to 0.001 |
| Merging | Every car merges into one mesh per material with the same triangles and size, and three.js reports no failed merge |
| Mesh parts | The avenue lamp's 3 parts come out in the lamp's own coordinates; a missing part gives nothing |
| The tractor's wheels | Found by name, the sizes measured before packing (0.875 and 0.539 across), and a turning wheel stays in place (packing moved each wheel's turning point to its middle, still on the axle) |
| One font file, the latin one | `font.css` has a single `@font-face`: Fredoka's latin file, with the very characters the package lists for it; no code imports the package's own CSS (which declares all three files); the game and the Studio import `font.css` |
| It has every character the game shows | Every character in the game's code, data, styles and page that Fredoka has at all is in the latin file (over 1.6 million characters read). A Polish place name added to `buildings.ts` fails it (Ł and ź); the latin-ext ő and the hebrew א are caught, and × · − … é ↑ are in |

**In the game:** the tractor drives out of its shed and across the fields as
the Car Kit's green tractor, wheels turning; the 26 spare suburban models are
no longer in the build (182 model files, not 208). The farm animals look as
before (colors, size, head first when they walk; cows and the horse walk,
the rest idle and graze), and a new town loads none of them until a pen is
placed (the Network tab shows no `animals/` file before). After packing, the
same 32 models built by the game's code, from the same camera, differ in
0.03% of pixels (single specks along shaded edges), and the town looks the
same from ten cameras; a first visit downloads 6.6 MB instead of 19.4 MB.
The page asks for one font file (the latin one), `document.fonts` shows it
loaded, and the buttons' words look exactly as before, pixel for pixel.

## Shop fronts — `src/game/shopFronts.test.ts`

| Plan item | How it's checked |
|---|---|
| Every shop has a front, and only shops | The businesses on Kenney's commercial models are exactly the 10 ids in `SHOP_FRONTS` |
| One mesh, on its lot | Each front builds as one mesh, on or above the ground and inside its lot (the footprint, measured from the middle) |
| Every product fits its square | The 10 products each stay inside x −0.5 to 0.5, y 0 to 1, z −0.01 to 0.4 (the sizes `drawSign` shrinks from). This caught a saucer, a jar, a pot, a fork and a cart handle poking out |
| Every sign fits on its building | The board's edges are inside the building's width, and it's wider than tall |
| The product shows on both sides | Something stands out more than 0.05 from the sign's middle, in front and behind, across the board. Taking out the back product fails it |
| Every awning hangs on its wall | On the real model file, turned and fitted as the game shows it: rays from the street just under each awning's top edge, at both ends and the middle, meet the wall within 0.03 of where the awning starts; and a quarter, half, three quarters and all the way out, the building stays behind the awning (it doesn't cut into a ledge, a lamp or the model's own canopy) |
| Every sign stands on its roof | Rays straight down onto each of its two feet meet the roof's edge within 0.03 of the sign's height |
| The shops are turned | Without the half turn in `fitToFootprint`, the awning and sign tests fail (the bakery's wall and the café's roof aren't where they should be) |

**In the game:** the ten shops show their doors and windows to the camera,
each under its awnings with its sign on the roof, in the asset town from
both the game's angle and head on, at 1280 × 800 and 390 × 844, with no
console errors. With the camera turned or a shop built facing sideways, the
sign's back shows the product too. The build menu's Businesses pictures show
the fronts. Measured in the asset town, Math.random fixed, the same views
back to back: the shop streets draw about 20 to 25 more calls (271–277 to
291–295, and 274–284 to 299–313; one mesh and its shadow per shop in view),
22,000 to 48,000 more triangles (shadows included), and the frame time stays
within the runs' noise (means of 22.4 to 22.5 ms, 22.9 to 22.8 ms and 21.8 to
22.3 ms). The main script grows by about 6 kB (2 kB gzipped); the Kit stays
in its own file.

## Soldiers, the beach and the ski slope — `src/game/soldiers.test.ts`, `src/game/armyAndLeisure.test.ts`

Both load the real character files (and the refinery's helicopter) the way
the game does.

| Plan item | How it's checked |
|---|---|
| The five soldiers can wear a uniform | Each one's skin is one swatch, on the face and both hands; every body swatch becomes skin, boots, trousers or the shirt, and each has a shirt and trousers |
| Every triangle stays one color | In each dressed body and head, for every skin tone, a triangle's three corners point at one swatch, and only the uniform's, the tone's and charcoal ones |
| The hands and face keep the tone | Skin the arms move is in the tone; skin the torso moves (a bare middle) is shirt; every skin triangle of the head is still there |
| The helmet fits | Its corners follow the head bone alone; rays from the middle of its bottom edge out to every corner of the head above it meet the helmet past the corner (nothing pokes through). Shrinking the helmet front to back or top to bottom fails it, and so does keeping the hair |
| Poses do what they say | A push-up's arms point straight down at any lean, as ArmyView leans them; jumping jacks open evenly; a salute moves only the right arm; the flag bearer's pole stands upright |
| Push-ups rest on the ground | On the real models, helmeted, at both ends of the push-up: the lowest point is within a few millimetres of the ground and is the boots; each rank's push-up ends before the next rank's heels, and the front rank's stays on the parade ground |
| The formation fits | Every spot is on the parade ground, the two files a soldier's width apart |
| The helicopter is painted where it's hazard and red | `HELICOPTER_PAINT`'s swatches match where hv.py's color list puts `hazard` and `roofred` (16 to a row); the model's tail is at −z |
| Sunbathers lie on their towels | Laid by `lieOnTowel` on each of the beach's towels (`BEACH`, which the model uses too): flat, face up, head at the pillow end, down the middle |
| Chairlift riders fit their chairs | For all twelve characters, sitting: the seat is where they sit, their feet are clear of the snow, and the hanger rises behind their heads and hair |
| Swimmers float | For all twelve, the shoulders are just above the sea's resting height and below the top of a wave |

**In the game:** the drill, the parade along the roads (flag and drum), the
helicopter on its pad and in the air, the sunbathers, swimmers, skiers and
chairlift riders, close up at 3× to 5× and in the asset town at 1280 × 800
and 390 × 844, with no console errors; again with the character files
blocked (the simple figures stand in, no other errors); and with Reduce
motion, the swimmers and the flag's cloth hold still. Measured in the asset
town, Math.random fixed, the same views back to back: about 130 fewer draws
round the army base and the ski resort (373–379 to 240–255, 353–367 to
217–230) and 25 fewer at the beach (292–306 to 265–279), as a character is
two meshes casting no sun shadow where a figure was four to seven casting
shadows; 4,000 to 18,000 more triangles; frame time within the runs' noise.
The uniforms are their own 5 kB file (2 kB gzipped), fetched only for a town
with an army base.

## Wild animals — `src/game/wildlife.test.ts`

The deer, stags, goats, rabbits and eagles are built from the Kit
(`wildlifeModels.ts`) and posed by turning their pieces; the tests build
them the same way and place every piece as the game does.

| Plan item | How it's checked |
|---|---|
| They stand on the ground | Standing, every animal's lowest point is at the ground, and each hoof is on the ground right under its hip |
| Legs and necks are joined on | Every hip and every neck joint is inside the body |
| Grazing reaches the grass | Head down (`graze`), the head's lowest point is in the grass (within 2 thousandths of `GRASS`), nothing is under the ground, and the head is down in front of the front legs; head up, it's clear of the grass. A stag has antlers (its head more than 0.08 taller) and they stay out of the ground |
| They walk | Opposite corners step together and the other pair the other way, all through the stride; at the top of it each leg is swung all the way; hooves stay out of the ground (a hoof's corner may dip under 2 thousandths, a fifth of the grass); standing, the legs hang straight down |
| They face where they're going | Turned as WildlifeView turns them to walk somewhere, the head is on that side |
| Nothing pops out at the screen's edge | Grazing or walking, mid-hop or mid-flap, every animal fits inside the ball the view checks against the camera (`REACH`) |
| Eagles fly | Both wings flap alike, tips up for a positive flap; along their circle they face the way they're going, and the wing on the inside of the turn is the lower one |
| Few draw calls | However many animals: 11 InstancedMeshes, one per shape; 21 deer with 7 stags, four legs each; nothing drawn outside the camera's view, and only the eagles when the town owns all the land |
| Reduce motion | With it on nothing moves (every copy's matrix stays the same) and no rabbit is left in the air; off again, they move |

Each test was also run against a deliberate mistake (legs too short, hips
outside the body, grazing short of the grass, a stag without antlers, all
legs swinging together, the animals turned the wrong way, a wing flapping the
wrong way, eagles leaning out of the turn, nothing left out of view, Reduce
motion ignored by the animals or the eagles, rabbits left in the air, room
for one stag, a ball too small for a stag's antlers or an eagle's wings),
and each mistake failed it.

**In the game:** a new town's countryside, close on a deer herd at
1280 × 800 and 390 × 844, with no console errors; with Reduce motion on,
nothing moved for 2.5 s, and off again, they did. Measured with Math.random
fixed, the same views back to back, before and after: a deer herd 393–397
draw calls to 138–143, the goats under the Highlands 350–357 to 119–141, the
countryside from afar 515–525 to 156–174. Hiding the animals showed what
they cost: about 266, 250 and 380 draws before; after, 20 at most (11
shapes and 9 shadows), too few to tell from the views' own ups and downs. Triangles
went up 5,000 to 13,000 (the new animals have more shape), frame time within
the runs' noise. The shapes' code is its own 5 kB file (2 kB gzipped),
fetched once the game has started.

## Offline — `src/tests/offlinePlay.test.ts` and `scripts/offline-check.mjs`

| Plan item | How it's checked |
|---|---|
| No gameplay feature calls a remote API | No `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` or `sendBeacon` anywhere in the game code (the Design Studio, a tool that saves through the dev server on your own computer, isn't game code) |
| The Design Studio stays out of the game | Nothing in the game imports `src/studio`; the build has no Studio page |
| All assets are packaged locally | No remote URLs in the code, styles or page; every model and each texture it references is a file under `public/` |
| Start and play with the network cut off | `scripts/offline-check.mjs`, in a browser against the production build: every request to another host is blocked and reported, then the browser goes fully offline and the player collects rent and saves |
| Save and load without a network | The same script saves while offline, reloads, and checks the town is unchanged |

To run the browser check:

```
npm run build
npx vite preview --port 4173
```

then run `scripts/offline-check.mjs` with a Playwright runner that calls its
`run(page)` export.

**Last run:** no requests to any other host, no console errors; rent collected
offline (🪙 600 → 616), saved offline, and the same town after reloading.

The built files mention three outside addresses, none of which is ever
requested: SVG namespace names (`w3.org`), a citation in a three.js comment,
and the license link in the model pack's `License.txt`.

**Fully offline (Stage 12):** the production build was served from a
subfolder (as GitHub Pages does), opened once, then the browser was taken
completely offline and reloaded: the service worker served all 50 files and the
town loaded, including with `?options` in the address. Publishing a changed
`sw.js` showed the "Update ready" prompt; Update now switched versions and the
old cache was deleted.

## Fitting the town on screen — `src/game/viewFit.test.ts`

| Plan item | How it's checked |
|---|---|
| 🏠 and visits show the whole town between the bars | A grown town on a 390 × 844 phone and a big one on a 1280 × 800 desktop, with the view turned each quarter and once by hand: every corner (ground and roof height) lands inside the free area, through a real three.js camera set up as the game sets it up, and the town reaches across the free area one way or the other (as big as it can be) |
| Never closer than the normal view | A small town stays at zoom 1, in the middle of the free area (which is lower than the screen's middle when the top bar is the taller) |
| Too big to fit | A world-sized town on a phone is shown at the farthest zoom, still in the middle |
| Phones held upright can zoom further out | `farthestZoom`: wide screens keep 0.4; an upright phone's width then shows 60 world units, as a wide screen's height does |
| Every neighbor fits on a phone | Each neighbor's town at levels 1, 7 and 20 fits on a 390 × 844 phone without reaching the zoom limit |
| The bars are measured right | `barInsets`: the top bar counts against the top, the toolbar and the coach's card against the bottom (the card is nearer the left edge, but wide), a sideways toolbar against its side, and hidden bars not at all |

**In the game** (a big test town, 36 × 36 tiles): 🏠 fits it at zoom 0.62 on
a desktop and 0.22 on a 390 × 844 phone, with all 1,040 corners checked on
screen between the bars; a brand-new town stays at zoom 1. A neighbor's town
fits at zoom 1 on a desktop and 0.39 on the phone. Coming home puts the view
back exactly where it was, zoom included.

## The phone top bar — `scripts/topbar-check.mjs`

Layout has no logic for Vitest to test, so this one is measured in a real
browser: run the script with a Playwright runner that calls `run(page)`,
against the dev server or `vite preview`.

| Plan item | How it's checked |
|---|---|
| Two rows on a phone, as designed | At 320, 360, 375, 390, 414 and 430 px wide, with a new town's numbers and a grown town's (9,876,543 coins, 12,345 goods, 4,321 people), with and without the Admin tools button: the chips sit on at most two rows (three on a 320px phone with millions of coins) and none pokes off the screen |

**Before the fix** the same check failed: three rows on 360–390px phones
once the numbers grew (or with Admin tools on), four or five on 320px, and
off the screen at 320px. **After:** two rows everywhere except that one
320px case (three).

