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
Run again later, it found residents' skeletons (their bone textures), hot-air
balloons, the UFO and sleigh, and planes not being freed. Some early growth is
normal (each outfit's shape is sent to the card the first time it's worn), so
give it a dozen or so rounds before judging.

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
| One font file, the latin one | `font.css` has a single `@font-face`: Gabarito's latin file, with the very characters the package lists for it; no code imports the package's own CSS (which declares all three files); the game and the Studio import `font.css` |
| It has every character the game shows | Every character in the game's code, data, styles and page that Gabarito has at all is in the latin file, except → ● ○ π, which the phone's own font draws (over 1.6 million characters read). A Polish place name added to `buildings.ts` fails it (Ł and ź); the latin-ext ő is caught, and × · − … é ↑ are in |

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

## Model paints — `src/game/modelPaints.test.ts`

The tests measure the real model files: how much of each one's surface
samples each palette swatch (by area, from each triangle's middle) or each
plain-colored material.

| Plan item | How it's checked |
|---|---|
| One stone grey | Every model file named for rocks or stones (four of them) is repainted `STONE_GREY` over all its surface but the Nature Kit rock's grassy top; the Boulders, Stone Pile and Stone Path use them; the Kit's `stonedark` is the same grey |
| White pickets | All of the Picket Fence's surface is repainted `PICKET_WHITE` |
| Sheds told apart | Each shed's repainted grays cover over 94% of it, and no two of the three share a color |
| Industrial windows light | The warehouse's glass samples only swatch (9, 3), its palette is `'industrial'`, and that palette's night mask lights (9, 3), not the Kenney kits' (11, 1) |
| Painted once, on load | A stand-in rock gets the grey and turns matte, its grass untouched; a shed's picture is repainted once though two materials share it; other models are left alone |
| Repainting a palette | On a small made-up palette: one swatch changes, flat or keeping its shading (top and bottom in proportion); an upside-down picture counts rows from the bottom; a top row with colors at its start (the industrial kit's) isn't taken for upside down |

The shed signs are in the shop front tests (`shopFronts.test.ts`): three
sheds, none turned, each sign one mesh on its lot, its product on both sides,
standing on the roof's edge (rays down onto its feet).

Each test was also run against a deliberate mistake (the wrong swatch for the
stones or the pickets, the Stone Path left out, the rock left metal, two
sheds sharing a color, the picture repainted twice, the upside-down check
back at the first swatch, the shading dropped, the industrial glass swatch
wrong, a sign off its roof, the saw swapped for a shop's armchair): 11 of 11
failed it.

**In the game:** the asset town at 1280 × 800 and 390 × 844, with no console
errors, in summer, fall and winter (the land's rocks take the snow, and the
Nature Kit rock's grassy top turns with the leaves in fall, as before) and at
night, when the sheds' windows and skylights now light up (before, the water
tower's yellow band glowed instead). The paint is a new copy of a palette
picture per repainted file, made once: no new draw calls; each shed's sign
is one more (two with its shadow).

## Build menu pictures — `src/ui/thumbnails.test.ts`

Tests can't draw, so they check what each picture's scene holds (models
can't be fetched in tests: stand-in shapes, and no avenue lamps).

| Plan item | How it's checked |
|---|---|
| Roads have real pictures | Each of the 5 roads is three tiles along x and one across, in more than two colors, and no two roads' colors are the same |
| The lamps show | The middle tile is where RoadView puts a street lamp, a lantern and a highway gantry; the road's lamp, the cobbled street's lantern and the highway's green signs are in their pictures |
| The Stone Path is a path | Three tiles at x −1, 0 and 1 |
| The Dock is a harbor | The crane's yellow, seven containers all showing, and the sea beyond the quay's seaward edge |
| Everything else as before | A bench's picture is the bench |

Each test was also run against a deliberate mistake (roads back to squares,
the tiles not in a row, the lamps' tile moved, one stone tile, the sea on top
of the quay, the containers hidden as in an empty dock, the Dock's scene left
out): 7 of 7 failed it.

**In the game:** the Transport tab at 1280 × 800, and the town at 1280 × 800
and 390 × 844, with no console errors. The pictures are drawn once, when
the menu first opens; a road's scene is freed once drawn.

## Sounds and town sounds — `src/ui/sound.test.ts`

Tests run in Node, which has no Web Audio: the sounds' notes and the town
sounds' mix are plain data and math, tested directly, and the Sound class
plays into a pretend audio context that records each sound source started.

| Plan item | How it's checked |
|---|---|
| New sounds | poof, pat, fanfare, gift, civic and ufo each exist, are short and audible, and no two sounds share notes; poof and pat are noise, the UFO's notes glide |
| Chime | Quarter chime then the hour struck 1 to 12 times (1 pm once, midnight and noon 12); it strikes only as the hour passes in a small step, not on the first frame or in a time-lapse |
| Day and night | Birds by day (some at golden hour, none at late dusk), crickets at night, the sea always |
| Winter | Snowy winter (or snow lying in spring): no birds or crickets, wind on; fall fewer birds, spring nights fewer crickets |
| Rain | Hushes birds and crickets |
| Settings | `townSounds` on by default, with its row label |
| Sound class | Plays each note (noise as noise); a burst of the same sound plays once; muted plays nothing; the chime is off with town sounds off |

Each test was also run against a deliberate mistake (snow cover ignored, rain
not hushing, no wind, midnight striking 0, time-lapse chiming, burst played
over, chime ignoring the switch, noise played as a tone, poof not noise,
birds at dusk, switch off by default): 11 of 11 failed it.

**In the browser:** each sound rendered through the real Sound class into
Chromium's offline audio and measured (peak on the master output): the old
effects 0.07–0.09, poof 0.12, pat 0.10, fanfare 0.11, gift 0.10, civic 0.11,
UFO 0.09; the chime 0.04, a bird 0.01, a cricket 0.006, the sea 0.015 (town
sounds stay well under the effects); muted and switched off, 0. The Settings
row switched off and on in the game at 1280 × 800 and 390 × 844, with the
audio running, no console errors.

## Icons and sharing — `src/tests/sharing.test.ts`

The files are read through Vite (`?inline` for pictures, `?raw` for text),
so the test needs no Node file access; a JPEG's size comes from its
start-of-frame block, an icon file's sizes from its directory.

| Plan item | How it's checked |
|---|---|
| Newer emoji | None of the 11 (🪙 🫙 🪵 🪨 🪑 🪴 🪣 🪧 🧊 🪂 🪸) appears in the game's code, data or page unless `withIcons` swaps it for a picture |
| Every emoji has a picture | No emoji in the game's code, data or page lacks a picture (the few left plain are listed with why), and every picture lies in its own square of the atlas (`icons.test.ts`) |
| Favicon fallback | `favicon.ico` is linked before `icon.svg` and holds 16, 32 and 48 px pictures |
| Manifest | `id` is `./` (the same as `start_url`, so installed copies stay the same app); a wide and a narrow screenshot whose `sizes` match the files, long side at most 2.3 × the short |
| Share card | `og:title`, `og:description`, `og:url`, `og:image` (the live game's full address) with width, height and alt, `twitter:card` large; the picture really is 1200 × 630 |
| Download size | `keepOffline` leaves `share/` out of the offline copy and keeps the game's own files |

The offline test's "nothing from another site" check skips the `og:` meta
tags (the page never loads them). Each test was also run against a
deliberate mistake (❄️ back to 🧊, 🌿 back to 🪴, coral's emoji not swapped,
the coral drawing broken, no favicon link, no manifest id, a screenshot's
size wrong, a relative og:image, a small card, share/ precached): 10 of 10
failed it.

**In the browser:** the Build menu's every tab, Inventory, Collections and
Help at 1280 × 800 and 390 × 844 had none of the 11 emoji in any text or
tooltip, and showed the coin, log, rock, jar, bucket and coral icons, with no
console errors. On the production build (preview), `favicon.ico`, the share
picture and both screenshots load, and the offline list has 209 files,
none from `share/`.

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

## Photo mode — `src/game/photo.test.ts`

| Plan item | How it's checked |
|---|---|
| Photos sort in the order they were taken | `photoFileName`: `hearthvale-2026-12-14-2105.png`; months, days, hours and minutes padded to two digits |
| The canvas's picture becomes a real PNG file | `dataUrlToBlob` keeps the type (`image/png`), every byte, and the eight bytes every PNG file starts with |
| Phones share, computers download | `photoDelivery`: the share sheet only for a coarse pointer that can share files; an older phone, and a computer even if it could share, download |
| The share sheet is handed the photo | `deliverPhoto` on a stand-in phone: `navigator.share` gets one file with the photo's name and type, and nothing downloads |
| Closing the share sheet isn't a failure | An `AbortError` comes back as "cancelled": no download and no message |
| Sharing refused: download instead | Any other error from the share sheet downloads the file |
| A computer never asks to share | It downloads without calling `navigator.share` |

Showing and hiding the interface is CSS and wiring in `Game`, with no logic
for Vitest, so it's checked in a real browser.

**In the game** (`vite preview`, Chromium and WebKit, a new town): on a
1280 × 800 desktop, P started photo mode and hid the top bar, the toolbar,
the labels and the coach's card; Ctrl+P, Cmd+P and a held-down P left it
alone. 📷 Take photo downloaded `hearthvale-2026-12-15-0803.png`, a real
1280 × 800 PNG of the town (1.3–1.5 MB, over 4,000 colors sampled, not a
blank canvas), and a toast said where it went. Done and Esc put everything
back, and the Map's 📷 button closed the Map and started photo mode. On a
390 × 844 touch phone, the Map's 📷 button started it, the photo bar fit at
390 and 320 px wide (about 248 px), and Take photo handed a stand-in share
sheet one PNG of the town at twice the screen's size (780 × 1688), with no
"Saved" toast; Done brought the bars back. No console errors.

## Safer saves — `src/game/saveVault.test.ts`, `src/tests/saferSaves.test.ts`, `src/game/save.test.ts`

IndexedDB and localStorage are played by stand-ins (`memoryCopyStore`,
`fakeLocalStorage` in `src/tests/helpers.ts`) that can refuse, fill up or
never answer.

| Plan item | How it's checked |
|---|---|
| Every save goes to both places; either is enough | Both take it; localStorage full: IndexedDB has it and the save counts; IndexedDB refusing: localStorage has it; both refusing: the save fails, so the player is warned (`SaveHealth`) |
| Daily backups | Five days of play, three saves a day, the game reopened each day: the 3 newest days are kept, each holding that day's first save, and nothing is set aside |
| Saves land in order | A slow first write can't land on top of a quicker second one |
| The newest save opens | `readSave` for localStorage missing, damaged, older, same time or newer, against no copy, a damaged copy or a good one: the newest readable opens (a tie goes to localStorage). A damaged localStorage save is moved aside, and the message says whether the copy opened |
| Blocked localStorage | The copy opens, with nothing to warn about |
| Older saves still open | A version 1 save opens from IndexedDB, and from localStorage over an older version 3 copy |
| Nothing written over unseen | The town that opened (or anything older) is written over; a newer copy IndexedDB didn't show in time, any copy when a new town started, and a copy from before a visit that never reached IndexedDB (the note) are kept in Backups first |
| Replacing the town | Import (even a file older than the town), Restore (and restoring the town it replaced), Start a new town: the new town opens next time, and the old one is in Backups. With localStorage full, IndexedDB alone takes the new town and localStorage's old save is taken out |
| A replacement IndexedDB missed | IndexedDB never answering during an import or a new town: the old town doesn't come back after the reload, and it's kept in Backups on the first save |
| A failed replacement changes nothing | Neither place takes the new town: the old one still opens. IndexedDB's copy is never deleted when it can't take the new town, because it may be the only copy of the newest save |
| No save is ever lost | 200 seeded runs of 40 random steps: saves with either place refusing; restarts, with IndexedDB sometimes not answering in time, or out of reach for a whole visit; and replacements (an old file, or a new town) with either place refusing, the player sometimes declining to go on without a backup. After every restart, every saved town is still the town that opened, an ancestor of it, or an ancestor of something stored; when IndexedDB answered, the newest save (or the town that replaced it) opened, never the town replaced. Counters check the rare paths ran hundreds of times |
| IndexedDB never holds the game up | Missing, refusing, and never answering (fake timers: each call gives up after 3 s), for reading, saving and listing backups |
| Persistent storage without a prompt | Asked in Chromium and WebKit (by `navigator.vendor`), not in Firefox; not asked again once kept; nothing asked without the API |

To check that these tests would catch a mistake, each safety rule was broken
on purpose, one at a time: loading a replaced town's copy, setting nothing
aside, no note when IndexedDB doesn't answer, ignoring the note, no note
after a replacement, and deleting the copy when a replacement fails. Each
made at least one test fail. All but the last also made the random runs
fail; the last needs IndexedDB to refuse to store while still deleting,
which only its own test sets up.

**In the game** (`vite preview`, a new browser profile each time, service
workers blocked so storage can be changed from a page where the game isn't
running), in Chromium and WebKit, at 1280×800 and on a 390×844 touch phone:

- A save lands in both places with the same `savedAt`, and the day's first
  save is that day's backup; later saves move `latest` on and leave the
  backup alone.
- localStorage older than the copy, or missing: the copy opens without a
  word. Unreadable: the copy opens, the player is told, and the bad save is
  kept for download. Newer: localStorage's town opens.
- localStorage full: the save goes to IndexedDB alone, with no "isn't
  letting Hearthvale save" warning, and the next visit opens that copy with
  nothing set aside.
- Restore, Import and Start a new town each ask first (saying the town now
  will be kept in Backups), reload into the new town, and keep the old one
  in Backups. A new town stays new after another reload. A file the game
  can't open gets a warning straight away, with no question.
- Persistent storage is asked for once, with no prompt (vendor
  "Google Inc." and "Apple Computer, Inc.").
- On the phone the backup rows fit the panel, and a backup this version
  can't open offers ⬇️ Download instead of Restore.
- IndexedDB never answering: the game starts once the 3-second wait is up
  (4–7 s in all, on a busy machine), saves to localStorage without a
  warning, and Settings says the backups couldn't be read just now.
- Offline play (service workers allowed for this one) still registers,
  with IndexedDB answering or not. Set up after the wait, as at first, it
  didn't register at all: the page's `load` event had come and gone.
- No console errors.


## The tutorial's second chapter — `src/game/tutorialLessons.test.ts`

The lessons are tested on a whole `GameState`, so a level-up or a tax
payment reaches the tutorial the way it does in the game (`follow`).

| Plan item | How it's checked |
|---|---|
| Each lesson starts the first time its part opens | The harbor's at `HARBOR_LEVEL` (not a level before), the factories' at `FACTORY_LEVEL`, the taxes' with the first quarter's sales tax or, for a town whose shops have sold nothing, the first Tax Day bill. Both levels match the Build menu (the lowest harbor building's, and the Fishing Pier's and the Cannery's), so what a lesson asks for can be built |
| Steps | A build step is done by building (a Coal Mine is industry but not a factory); the tax books step by the game reporting the books opening, not another screen; "Got it" ends a lesson. Every step id is different, in either chapter |
| Taking turns | No lesson behind the first chapter (not on the card, and not started in the save); it comes straight after, whether the first chapter is finished or skipped. One at a time; Skip skips only the lesson on the card, and it stays skipped through more level-ups and taxes |
| A step already done | A pier built before the lesson came, or a Cannery put up while another lesson had the card, is passed over; so is a step done in a saved town, on loading |
| Saves | A lesson under way carries on at its step; a finished one stays finished; one that came due while the first chapter had the card still comes after a reload |
| Saves from before lessons | Parts already open get no lesson (even with the first chapter still going), parts that open later do, and from then on it's written down. A damaged `lessons` isn't trusted: unknown names and impossible steps are dropped, a step past the end finishes the lesson |
| Help → Replay | The first chapter again; a half-done lesson carries on where it was afterwards, and a skipped one stays skipped |
| Tips | A lesson puts away the tip of the same name; the taxes lesson (no tip) adds no name to the tips read; no tip while a lesson has the card; a town from before lessons still gets the harbor tip |

Two older tests changed with it. The tutorial's save now always has
`lessons`, so `tutorial.test.ts` expects it. The Tips tests in
`stage5.test.ts` now set level 3 with `setLevel`: their `grantXp(400)` was
meant as level 3, but since the steeper XP curve it's level 9, where the
harbor's lesson now has the card and tips wait for it.

Each rule was also broken on purpose, one at a time (nine in all: lessons
not waiting for the first chapter, old saves taught
anyway, Skip skipping every lesson, `lessons` left out when empty, no
check of the town on loading, the tip not put away, a Tax Day bill not
counting, damaged steps trusted, Replay clearing the lessons). Each made a
test fail. Two didn't at first, and their tests were made sharper: a lesson
started behind the first chapter changed nothing on screen, only the save,
and Replay was tested with the harbor, where a restarted lesson lands on
the same step anyway (the pier was built).

**In the game** (`vite preview`, a new browser for each case, saves put
in from a page where the game isn't running), in Chromium and WebKit, at
1280×800 and on a 390×844 touch phone. Before each click, the page's own
hit test (`elementFromPoint`) checked that the button itself was under its
centre, with nothing covering it. Chromium then got a real mouse click
there. WebKit took no pointer input on this machine that afternoon:
Playwright couldn't click anything, not even a new town's toolbar, while
the page ran at 60 frames a second. So its clicks were sent straight to
the button. (A browser of its own per case, because WebKit, after several
fresh profiles in one browser, sometimes couldn't make a WebGL context and
the game couldn't start.)

- A new town has the first chapter's card with "Skip tutorial", and its save
  has `"lessons": { "done": [] }`.
- Level 8 → 9 with the admin tools' +1: after "Level 9!", the harbor's
  lesson is on the card, with "Skip" and no "Got it". Skip takes it away,
  it's saved as done, and it doesn't come back after a reload.
- Taxes paid: the taxes lesson asks for the tax books; the 📅 date opens
  them and moves the lesson on to its "Got it" card, which ends it.
- A town from before lessons at level 12 with taxes paid gets no card, and
  its next save lists all three as done.
- Level 12 with the other two done: the factories lesson.
- A tip that's ready while a lesson has the card stays out of the way, and
  comes the moment the lesson is skipped, in the same spot (the tip card
  now follows the tutorial, instead of waiting for its 2-second check).
- On the phone, the harbor card and the longest card (the taxes
  explanation, with "Skip" and "Got it") fit the screen, above the toolbar;
  with Reduce motion the card doesn't slide in.
- No console errors.

## Seasons — `src/game/seasons.test.ts`

The seasons are tested with fixed dates in local time (`new Date(2026,
month, day)`, the way the game reads the player's calendar), and on whole
`GameState`s with the season held in Settings, so a crop's season never
depends on the day the tests run.

| Plan item | How it's checked |
|---|---|
| The calendar | Northern seasons turning on the first of March, June, September and December (the minute before and the minute after each); the same season as the festival in every month; a held season is the same on every date; only the five choices are accepted |
| The grass and the leaves | `yearPosition`: 0 on New Year's Day, 11 + 14.5/31 on 15 December at noon, always forward through a month, and a held season at its tint's key (fall's is the golden one). `leafTurn`: green in spring, summer and winter, fully turned in a held fall and through November, rising day by day through September |
| Crops in season | Planted in season: marked `inSeason`, ripe at 48 s instead of 60, the harvest 25% bigger; out of season exactly as before. Settled at planting: changing the season afterwards changes neither way. With the calendar, April's planting is in season and October's isn't; the tractor's sowing counts too; the picker shows the times to the second (48 s up to 6 h 24 min) |
| Saves | The mark survives a reload; `"yes"`, `false`, `1` or no mark at all load as an ordinary crop. Settings: the calendar by default; a held season survives a reload; `snowMode: true` becomes a held winter (and isn't written again); a season saved since wins over it; an unknown season follows the calendar |
| After a break | A crop in season withers 12 s sooner, and the summary after a break counts it only if it withered after you left |
| Weather | Only winter snows; spring has the most showers and summer the fewest; every range makes sense. Opening in winter, the ground is white at once; leaving winter, the snow melts over five seconds. A summer dry spell is cut short when spring comes (the next shower within spring's longest, 200 s), then spring's own shower and dry spell follow. Winter's flurries only with showers on (the snow on the ground stays), and no flakes with Reduce motion |
| Balance | Every season has a crop by level 5; in season every crop is quicker and pays more per minute, by the game's own rule (`growSecondsOf`) |

One older test changed: the season test in `stage1.test.ts` set the month
(`production.month`), which is gone. It now holds the season in Settings,
then plants and harvests as before.

To be sure no test depends on the day it runs, the whole suite was run
four times with the calendar forced to each season (a temporary change,
then removed). Six tests changed result, all of them planting at fixed
times in January 1970, which with the real code is always winter. So none
depends on today's date.

Each rule was also broken on purpose, one at a time (13 in all: in season
no faster; planting never marking a crop; the harvest reading the mark
after clearing the plot; the season from today instead of the planting
time; winter running into March; Snow mode forgotten; any text taken as a
season; a save keeping odd marks; the summary after a break using the usual
grow time; winter opening without snow; a new season keeping the old dry
spell; flurries with showers off; showers ignoring the season). Each made a
test fail. Two didn't at first, and their tests were made sharper: the
summary test now leaves between the two wither times, and the schedule test
checks both ends of spring's dry spell. Three more for the trees' leaves
and the grass (leaves still turned in December, leaves turning all at once,
a held season following the calendar anyway) each made a test fail too.

**In the game** (`vite preview`, a new browser for each case, saves put
in from a page where the game isn't running), in Chromium and WebKit, at
1280×800 and on a 390×844 touch phone. Clicks as in the tutorial's second
chapter: the page's own hit test first, then the click sent straight to
the button.

- A new town follows the calendar: the date chip shows the month, a thin
  line, then today's season (emoji and name), with "from your calendar" in
  its tooltip; the save has `"season": "calendar"` and no `snowMode`.
- Settings → 🍂 Season has the five choices, each with its note; the Snow
  mode switch is gone and "Rain showers" reads "Rain and snow showers".
  Holding each season changes the chip at once ("held in Settings"), and
  the choice survives a reload.
- The crop picker in a held spring: strawberries say "🌸 In season now:
  ready in 48 s, +25% harvest", wheat "☀️ Best in summer: ready sooner,
  +25% harvest"; strawberries planted then are saved with `inSeason: true`.
- A town from before seasons with Snow mode on opens in a held winter,
  saved again as `"season": "winter"` without `snowMode`.
- Winter with Reduce motion: snow on the ground and the trees, nothing
  falling.
- On the phone, the season's emoji is a small badge on the calendar,
  inside the chip, which stays as wide as before (37px), and the top bar
  still fits at every common width (`scripts/topbar-check.mjs`). This was
  found here: at first the emoji sat beside the calendar, and in WebKit,
  whose emoji are a little wider, a new town's top bar on a 320px phone
  went three rows deep (two allowed); in the narrow phones' grid the Help
  button under the date also grew as wide as the date chip.
- Screenshots of each season: spring's fresh grass, summer's warm grass,
  fall's golden grass and orange trees, winter's snow.
- No console errors.

**Draw calls and frame time** (the `vite` dev server, which writes the draw
calls and what's falling on `<body>`). The town was kept still: Battery
saver (no post-processing, whose passes three.js counts separately), no
walkers, animals or traffic, always day and Reduce motion. Boats still
wander in and out of view, moving the frame-by-frame count by up to
fifteen, so each season was drawn once in turn within one moment, with no
frames in between:

| | Summer | Fall | Spring | Winter | Summer again |
|---|---|---|---|---|---|
| Chromium | 68 | 68 | 68 | 51 | 68 |
| WebKit | 76 | 76 | 76 | 59 | 76 |

(Each run makes a new town, with its own random countryside, so the two
browsers' towns differ.) The grass tints and the turning leaves add
nothing: they're colors and one number in a shader. Winter has 17 fewer:
its snow sheet is one more, but the flowers under the snow aren't drawn.

Frame time was the same in every season: in WebKit 16.6 ms a frame (60
frames a second) in each, with the snow falling too; in Chromium, which
draws in software on this machine (about 4 frames a second), 214 to 222
ms. The falling snow was also shown and hidden in turn, four times each,
in the same winter scene: 232 ms a frame with it and 233 ms without, so it
costs nothing measurable. (A first try compared winter with summer
instead, and winter came out 50% slower; another program had started
using the processor at that moment, and comparing in turn rules that out.)
With Reduce motion nothing falls in winter; without it, the snow does.
