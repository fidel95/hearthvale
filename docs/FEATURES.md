# Design pillars and feature inventory

Every item in the design spec, with its status and where it lives.
✅ done · 🟡 partly, or done differently (see note) · ⏳ planned

## Design pillars

| Pillar | How Hearthvale meets it |
|---|---|
| 1. Readable city | Bubbles for every ready or blocked state, a context menu and details for any building, placement shown in words as well as color, 🚧 for cut-off shops, the city rating explained part by part |
| 2. Meaningful progression | One new mechanic per level, quests that introduce each one, achievements, unlock previews (Quests → Progress), landmarks as long goals ([BALANCE.md](BALANCE.md)) |
| 3. Resource trade-offs | Coins vs. materials vs. energy vs. land; quick vs. slow crops; power plant vs. solar; stocking shops vs. selling at market; decorations vs. community buildings |
| 4. Low-friction offline play | No server or account; a service worker keeps every file, so after the first visit the game opens and plays with no connection, and it installs like an app |
| 5. Recoverable progress | Autosave on every change and when the page is hidden, with a warning if the browser won't store it; a second copy in IndexedDB, with a backup from each of the last 3 days played that Settings can restore; versioned saves with upgrades; unreadable saves kept as a backup; export and import |
| 6. Modular implementation | One home per responsibility: Grid, PlacementSystem, Economy, ProductionSystem, quests, progression, UnlockSystem, SaveSystem, typed events, and UI panels that only show and ask ([ARCHITECTURE.md](ARCHITECTURE.md#systems-and-who-owns-what)); 742 tests, including the full test plan ([TESTING.md](TESTING.md)) |

## 4.1 City map and camera

| Feature | | Where |
|---|---|---|
| Isometric view | ✅ | Orthographic camera at 45° (`CameraController.ts`) |
| Grid-based placement | ✅ | `grid.ts`, `City.canPlace` |
| Pan, zoom | ✅ | Drag, wheel, pinch; arrow keys / WASD, + / − |
| Select buildings and empty tiles | ✅ | Buildings select with a context menu; tapping an empty tile of your land offers 🔨 Build here (the building you pick goes on that spot); tapping land you could buy opens it |
| Placement preview, valid / invalid | ✅ | Ghost model, green / red outline, and words: "✓ Fits here", "✗ Doesn't fit", "⚠ needs a road" |
| Highlight the selected building | ✅ | Yellow outline (`Builder.selection`) |
| Starting plot and expansions | ✅ | 4 starting lots of 10×10; buy more (`land.ts`) |
| Recenter the camera | ✅ | 🏠 in the top bar, or the Home key: zooms out (never in past the normal view) until the whole town shows between the bars, phones included (`viewFit.ts`) |
| Photo mode | ✅ | Map → 📷 Photo mode, or the P key: only the town stays on screen (no bars, bubbles, labels or coach). The view still pans, zooms and turns; taps can't collect, select or move anything. 📷 Take photo saves a PNG named by the date and time on a computer, or opens the share sheet on a phone, with a camera flash (none with Reduce motion). Done, Esc or P ends it; Ctrl/Cmd+P (Print) and a held-down P are left alone (`photo.ts`, `PhotoBar.ts`, `Game.enterPhotoMode`) |
| Readable UI at any size | ✅ | Phone layout (a two-row top bar: the counters on the left, the round buttons in two rows of three on the right; bottom sheets) and desktop (one-row top bar, side sheets); browser zoom scales everything |
| Consistent tile coordinates | ✅ | Tile (x, z), 0–79; world = tile − 40 + 0.5 (`grid.ts`); the view's "middle of a town" is worked out from its buildings (`townBox`) or land (`middleOfLots`), never a fixed point |
| World vs. screen coordinates | ✅ | Screen → ray → ground point → tile (`groundPointAt`, `worldToTile`) |
| Grid-based collision regardless of artwork | ✅ | The occupancy grid, never the models' shapes |
| Draw order | ✅ | 3D: the depth buffer. Labels: sorted by distance each frame, in a layer under the HUD and windows ([ARCHITECTURE.md](ARCHITECTURE.md#layers-on-screen)) |

## 4.2 Building categories

| Feature | | Where |
|---|---|---|
| Homes: population, rent, cooldowns | ✅ | 9 homes (`buildings.ts`: `residents`, `income`) |
| Homes: road access | ✅ | Decided: not required (a new town can never be stuck without roads); homes beside a road earn +5%, and the city rating's Roads part rewards it |
| Homes: show rent ready | ✅ | 🪙 bubble |
| Businesses: sales cycle, stock, state | ✅ | 6 shops; shelves, Restock, timers, 📦 when out of stock |
| Businesses: road access | ✅ | `requiresRoad`; 🚧 when cut off |
| Businesses: nearby population | ✅ | Each shop needs residents within 8 tiles for full sales; fewer still sells, down to 60% (`demand.ts`); shown when placing and in details |
| Businesses: shop fronts | ✅ | The 10 shops face the camera (Kenney built their doors on the far side), with striped awnings in their own color and a roof sign showing what they sell on both faces: a croissant, a coffee cup, a jar of jam, a flower, a T-shirt, a crate of apples, a plate, an armchair, a cart, shopping bags. Kit shapes, one mesh per shop, so one draw call more (two with its shadow) (`shopFronts.ts`) |
| One stone grey, white pickets, sheds you can tell apart | ✅ | Every rock is one warm stone grey (the Boulders, Stone Pile and Stone Path, the rocks in the countryside and the wilds, and the Kit's rocks); the Picket Fence is painted white; the Warehouse (blue, a sign of boxes), the Recycling Center (green, the recycling arrows) and the Furniture Workshop (wood, a saw) each have their own colors and roof sign. Repainted once as each file loads, no new draw calls for the paint (`modelPaints.ts`, `palette.ts`, tested) |
| Farms: crop choice, cost, time, reward, states | ✅ | 6 crops; empty → growing → ripe → withered (`crops.ts`) |
| Harvest grants goods, coins, XP, quests | ✅ | |
| Crop seasons | ✅ | Each crop has a best season: planted then, it's ready 20% sooner and gives 25% more, settled at planting; never blocked or slowed otherwise (`seasons.ts`, `ProductionSystem.plant`) |
| Seasons | ✅ | Follow the player's calendar (northern seasons, like the festivals), or Settings holds one; shown next to the date. The grass turns through the year, the leaves turn in fall, winter brings snow, and each season has its own showers (`seasons.ts`, `WeatherView.ts`, `scenery.ts`); no new draw calls, and nothing falls with Reduce motion |
| Civic buildings: capacity, happiness, services | ✅ | Population capacity, location bonuses, the city rating; utilities |
| Civic: construction and materials | ✅ | `build` data |
| Decorations: appearance, small bonus | ✅ | 9 decorations, +1–8% nearby (capped at +10%) |
| Landmarks | ✅ | Clock Tower, Lighthouse, Botanical Garden: one each, a minimum rating, town-wide bonus |
| Attractions: ticket sales, nearby bonus, visitor room | ✅ | 9 animated rides and venues (L8–17) in their own tab: no goods needed, `requiresRoad`, `amenity`, `visitors`; the Magic Castle is one of a kind with a town-wide bonus (`buildings.ts`, `attractionModels.ts`) |
| Offshore industry | ✅ | Oil Refinery (L15): `onWater` keeps its whole footprint and edge in the ocean; no road, and floods, tsunamis and fires pass it by (`City.ts`, `quarryModels.ts`) |

## 4.3 Construction and placement

| Feature | | Where |
|---|---|---|
| Catalog by category with cost, unlock, footprint, effect | ✅ | `BuildMenu.ts`, cards with 3D thumbnails and a preview; the 5 roads show a short straight stretch drawn by the town's own RoadView (markings, sidewalks, lamps, the highway's gantry), the Stone Path three tiles in a row, the Dock its crane, containers, office and the sea (`thumbnails.ts`, tested) |
| Preview before placing | ✅ | |
| Validate coins, materials, free and owned footprint | ✅ | `PlacementSystem.check`; materials at construction (`projects.ts`) |
| Deduct only on success; cancel costs nothing | ✅ | Paid on ✓ only (`confirmPlacement`) |
| Several at once | ✅ | Tap a spot for each, then one ✓ buys them all; `PlacementSystem.checkMany` checks fit, overlaps, total cost and room together |
| Move mode | ✅ | Press and hold a building (or drag the selected one) and drop it; or context menu → Move. Dragging to the screen's edge scrolls; a drop that doesn't fit puts it back |
| Rotate | ✅ | ⟳ / R; footprint swaps |
| Sell / remove with a stated refund | ✅ | Remove: no refund (and why, under US tax law) |
| No moving into locked land or onto buildings | ✅ | Same `canPlace` |

## 4.4 Roads and access

| Feature | | Where |
|---|---|---|
| Place and remove road tiles | ✅ | Drag to draw; remove one or many (tap or drag to pick, then Remove) |
| Roads occupy cells | ✅ | They're 1×1 buildings |
| Buildings declare road needs | ✅ | `requiresRoad` |
| Show disconnected buildings | ✅ | 🚧 bubble, info card, details |
| Consistent adjacency rule | ✅ | A road on any tile touching one side (`City.hasRoadAccess`) |
| Warn before a removal breaks access | ✅ | The Remove window lists what it cuts off |
| Connectivity visualization | ✅ | Each road network tinted its own color, cut-off buildings in red; shown while drawing or removing roads, or always (Settings) (`RoadNetworkView.ts`) |
| Parks, beach, ski resort | ✅ | Playground, Sports Field, Central Park, Public Beach (on the shore), Ski Resort; the townspeople at play: sunbathers lying on the beach's towels, swimmers treading water (still with Reduce motion), skiers on skis and riders sitting on the chairlift (`LeisureView.ts`, tested) |
| Miniature look | ✅ | Optional (Settings, off by default): the top and bottom of the screen softly blurred, like a tilt-shift photo of a model village (`tiltShift.ts`, `postEffects.ts`) |
| Time of day | ✅ | Follows the player's clock: dawn, day, golden hour, dusk and a moonlit night (`timeOfDay.ts`), with lit windows (`windowGlow.ts`; the industrial kit's windows too, whose glass is a swatch of its own) and glowing street lamps (`lampGlow.ts`); or held at day, golden hour or night (Settings) |
| Mountains and weather | ✅ | Snowy mountains beyond the edge (`MountainView.ts`); rain showers with umbrellas and rain sound, more in spring and fewer in summer, snow in winter (`WeatherView.ts`), switchable in Settings |
| The world's edges, zoomed out | ✅ | The Highlands carry on past the east edge: a range of snowy peaks (`terrain.ts` `EAST_RANGE`, drawn by `MountainView.ts`) with pine woods and meadows up to their feet (`scenery.ts`), and the sea, beach and foam run on past both sides into the haze (`coast.ts`). A mountain turns see-through only when one of your buildings is behind it, never over empty grass. The tile grid fades as the view zooms far out, where its lines would draw stripes across the land (`LandView.ts` `gridOpacity`); while building it keeps at least half (`edgeOfTheWorld.test.ts`) |
| Feedback animations | ✅ | Collect icons fly to the HUD and the counter rolls up as they land, bounce, dust, sparkles, confetti, fireworks, cranes, smoke from real chimneys (factories only while they work), crops springing up, removed buildings shrinking away, a Clock Tower that shows the time, a Lighthouse beam at night, ducks swimming round the Duck Pond, the Fountain's water falling and rippling, birds, cloud shadows, swaying trees, camera glide (`EffectsView.ts`, `AmbientView.ts`, `chimneys.ts`, `liveParts.ts`, `flyToHud.ts`, `rollingNumber.ts`); off with Reduce motion |
| Farm animals | ✅ | Four pens with wandering, grazing animals (`AnimalView.ts`), earning farm income |
| Wild animals | ✅ | Deer (a stag with antlers in each herd) and rabbits in the meadows, mountain goats on the Highlands' slopes, eagles circling the tallest peaks; built from the Kit's parts, legs that walk, heads that dip to the grass, rabbits that hop, wings that flap; all of them 11 draw calls at most, and 9 for their shadows (`wildlifeModels.ts`, `WildlifeView.ts`, tested); still with Reduce motion |
| Winter snow, disasters | ✅ | Snow cover and snowfall in winter (`WeatherView.ts`; Settings → Season can hold winter, as the old Snow mode did); tornado, lightning, flood, tsunami (`DisasterView.ts`) that damage, never destroy; repairs (`Disasters.ts`, tested) |
| Army | ✅ | Daily drill by townspeople in olive uniforms and helmets (`soldiers.ts`, tested), posed for the salute, jumping jacks, push-ups and binoculars; waving flag, sentry, and the Oil Refinery's helicopter painted olive (`ArmyView.ts`, tested); 🎖️ Parade for a timed town-wide bonus (`Army.ts`, tested) |
| Traffic | ✅ | Cars on roads; buses between Bus Stops; trains on railway track from the Train Station; the Army Base's squad and jeep (`TrafficView.ts`, `routes.ts`); planes at the Airport (`FlightView.ts`); headlights, a pool of light ahead and red taillights after dark (`vehicleLights.ts`) |

## 4.5 Economy and resources

| Feature | | Where |
|---|---|---|
| Coins, goods, materials, XP | ✅ | Plus energy |
| Costs and rewards from data | ✅ | Catalogs and `quests.json` |
| No negative balances | ✅ | Coins never go below 0; unpaid bills are a separate debt paid from income first. Goods and items can't go below 0 |
| Show costs before confirming | ✅ | |
| Central economy, balancing tables | ✅ | `Economy.ts` applies every cost, income and reward; formulas live in rule modules (`taxRules`, `utilityRules`, `communityRules`, `progression`) and the balancing worksheet is generated from them ([BALANCE.md](BALANCE.md)) |
| Debug tools | ✅ | 🛠️ Admin tools: Settings → Admin tools (always on in development): gifts, finish timers, calendar speed, free building, unlimited energy, instant timers |

## 4.6 Production timers

| Feature | | Where |
|---|---|---|
| Defined durations, saved locally, ready on return | ✅ | Timestamps (`readyAt`, `plantedAt`, `endsAt`, `arrivesAt`) |
| No background process | ✅ | State is computed from the clock when needed |
| Time remaining or ready, shown clearly | ✅ | Info card, details progress bars, bubbles |
| States idle / producing / ready / blocked | ✅ | `production.ts` (plus "building" for construction) |
| Clock changes | ✅ | Documented: a local game uses the device clock; changing it changes timers. There's no pretend server time. Nothing breaks if the clock goes backward: timers just take longer |

## 4.7 Quests and objectives

| Feature | | Where |
|---|---|---|
| Quest panel, multiple objectives, auto-tracking | ✅ | `QuestsPanel.ts`, `quests.ts` |
| Rewards, feedback, manual claim | ✅ | Toast, red badge, Claim |
| Definitions in data files | ✅ | `src/data/quests.json`, checked by `data.test.ts` |
| Tutorial objectives | ✅ | First quests and the tutorial |

## 4.8 XP, levels, unlocks

| Feature | | Where |
|---|---|---|
| XP for actions, level, configurable formula | ✅ | `progression.ts` |
| Level-up notice, unlocks visible in the catalog | ✅ | Level-up window; 🔒 cards |
| Saved locally; never pay a level reward twice | ✅ | `rewardedLevel` |

## 4.9 Land expansion

| Feature | | Where |
|---|---|---|
| Parcels with a visible boundary | ✅ | Muted ground beyond your land, 🏷️ signs, the map |
| Price and requirements shown | ✅ | Coins, materials, level (`LandPanel.ts`) |
| Validated; grid grows only on success | ✅ | `buyLand` checks all first |
| Saved; nothing beyond the boundary | ✅ | |
| Quest prerequisites | ✅ | Lots 1, 3 and 6 also need a quest finished (`land.ts expansionQuest`); the land window says which |

## 4.10 Inventory and collections

All ✅: stored buildings, materials, goods, collectibles, five collection sets
with rewards; counts never go below 0; saved.

## 4.11 Happiness and city rating

| Feature | | Where |
|---|---|---|
| A simple rating | ✅ | 0–100, seven parts (`cityRating.ts`), including residents' needs |
| Resident needs and happiness | ✅ | Homes want shopping, green space (and family homes a school) nearby; happiness lifts rent up to +15%; the Town window lists wishes with Build one (`needs.ts`) |
| Visitors and tourism | ✅ | Transport brings visitors, attractions give them room; the smaller of the two visit each month and spend 🪙 2 each (taxable); tourists walk from stops to attractions (`Tourism.ts`) |
| Events | ✅ | A festival each real season with three goals and an exclusive prize decoration (into storage; taxed at its value as a prize), plus three weekly challenges each Monday, sized to your level; from level 3, in Quests → Events (`eventData.ts`, `TownEvents.ts`). Winter Lights gives a decoration with each goal too, and a Skating Rink with its prize; decorations added to a festival already running reach players who'd already claimed (`given`, `giveMissing`) |
| Walking around | ✅ | First person as a resident (tap one, zoomed in): a perspective camera at eye height; walls found by measuring each kind of model once, drawn from above by the graphics card and read back without waiting (a height map, `heightMap.ts`: above knee height is in the way, below is ground to stand on), plus water, the river, mountains, wild trees and the world's edge; sliding along walls; stick + drag on phones, WASD + Shift + drag on computers; glows, snow and shadows follow (`WalkMode.ts`, `walkRules.ts`, `ui/WalkControls.ts`, `view.ts`) |
| Holidays | ✅ | 1 December to 6 January (or all year, or off: Settings): lights along the roofs of homes and shops, found by poking down at each kind of model once (a height map) and drawn as three sets of points for the whole town, glowing and twinkling after dark; a reindeer sleigh instead of the UFO (`holiday.ts`, `HolidayLights.ts`, `SkyView.ts`) |
| Harbor district | ✅ | Build → ⚓ Harbor: Fishing Pier, Fish Market, Fisherman's Cottage, Boatyard, Ferry Terminal, Marina, Beach House, Seafood Restaurant and four decorations, standing on the shore facing the sea (`facesSea`, `seaReach`); 🐟 fish as a farm product; boats that follow the catch timers and timetables (`HarborView.ts`); six quests and the Angler achievement (`harbor.test.ts`) |
| Factories and products | ✅ | Three factories turn goods into products (preserves, clothes, furniture) in batches; three specialty shops sell them; products share storage; for taxes a product is the goods it was made from (`products.ts`, `ProductionSystem.ts`) |
| Financial report | ✅ | Tap the coins: income, running costs, profit and investment for this year or last, profit per month (tap a month), income by source, spending by kind, top earners; sales tax left out as pass-through (`Finances.ts`, `FinancePanel.ts`) |
| Stage 4 content | ✅ | Apartment Block (L14, 16 residents), High-Rise (L17, 28), Police Station (L12), Hospital (L13), Shopping Center (L15); crops: carrots (L4), tomatoes (L6), grapes (L11); decorations: lamp post, hedge, gazebo, duck pond; apartments want a hospital and police nearby; quests Safe Streets → A Healthy Town → Moving Up → Shop Till You Drop → A City Skyline |
| Stage 5 polish | ✅ | One-time tips for newer systems (`tips.ts`, `TipCard.ts`, setting to turn off); older-save tests; simple-shape buildings merged by color (986 → 369 draw calls in a big town) and freed on demolish |
| Polished look | ✅ | Natural grass (no checkerboard), grid only while building (or always, in Settings), soft shadows, tone mapping, distance haze; soft shade baked into every model's corners (`occlusion.ts`, on a worker thread) and, at Best quality, live shade where things meet (`ambientOcclusion.ts`); a soft smudge under every person and vehicle (`groundShadows.ts`); residents in seven outfits each; yards/paving and ground shadows under buildings in two instanced batches (`LotView.ts`); zebra crossings, curb edges and street lamps merged into the road batches |
| Civic buildings and decorations add to it | ✅ | Neighborhoods and Greenery parts |
| Minimum rating for some buildings | ✅ | Landmarks |
| Explained, no hidden penalties | ✅ | Town window: every part, its points and what raises it; nothing but landmarks depends on it |

## 4.12 Audio and feedback

| Feature | | Where |
|---|---|---|
| Original sounds and music | ✅ | Synthesized by the game (`sound.ts`), so nothing to license |
| Sounds for more moments | ✅ | A puff of dust when you remove or store a building, a pat of soil when you plant, a fanfare when a quest is complete, a music box for the daily gift, a chord for a civic upgrade, sci-fi whoops for the UFO's gift; a burst of the same sound plays once (`sound.ts`, tested) |
| Town sounds | ✅ | The sea always, songbirds by day, crickets at night, and the Clock Tower's chime on the hour when one is built; in a snowy winter no crickets or summer birds, a soft wind instead; rain hushes the birds and crickets. Quiet, under the volume slider and mute, with their own Settings switch (`sound.ts`, tested) |
| Click, place, collect, level-up, error | ✅ | Plus harvest and ship |
| Volume and mute | ✅ | Settings (0 mutes) |
| Reduced motion | ✅ | Settings → Reduce motion; messages (toasts) still show, without sliding or fading |
| Playable muted | ✅ | Sound never carries information that isn't also shown |

## 4.13 Tutorial and help

| Feature | | Where |
|---|---|---|
| Camera, selection, building, collecting, crops, quests, land | ✅ | `tutorial.ts` |
| Second chapter: a lesson as taxes, the harbor and factories open | ✅ | The first time the town pays a tax (a quarter's sales tax or a Tax Day bill), reaches level 9 (the harbor) or level 12 (factories), the coach gives a short lesson: open the tax books, put a Fishing Pier on the shore, or put up a Cannery, then a "Got it" card on how it works. Lessons wait for the first chapter, come one at a time, and each has its own Skip; a step already done is passed over. Towns that had those parts open before lessons existed don't get them, and the harbor and factories tips step aside for the lessons (`LESSONS` in `tutorial.ts`) |
| Review or dismiss | ✅ | Skip (the first chapter all at once, a lesson on its own); Help (❓) has every topic; replay the first chapter from Help (lessons keep their place) |
| Never blocks a different valid choice | ✅ | Steps already done another way, or before the coach asked (remembered through a save), are skipped; the first rent is waiting when the coach asks for it |

## 4.14 Offline save and resume

| Feature | | Where |
|---|---|---|
| Autosave after changes; manual save | ✅ | `AutoSaver`; Settings → Save now. If the browser won't store the save (out of space, site data blocked), a warning says so and points to Export, again every 5 minutes while it lasts, and a note says when saving works again (`SaveHealth`); Update now warns before reloading unsaved |
| A second copy, and daily backups | ✅ | Every save goes to localStorage and to IndexedDB (`saveVault.ts`); either one is enough, so a full localStorage doesn't lose progress or show a warning. The day's first save is kept as that day's backup (the 3 newest days), and a town replaced by Restore, Import or Start a new town is kept too (the 3 most recent). Settings → Backups lists them with the level, coins and people, and Restore goes back to one (the town you had is kept in turn) |
| Starting from the newest save | ✅ | The newer of localStorage's save and IndexedDB's copy opens, so a missing, unreadable or older save in localStorage is covered by the copy (`readSave`). IndexedDB gets 3 seconds to answer; then the game starts without it. A copy the game didn't open is never written over: it's kept in Backups first |
| The browser asked to keep the storage | ✅ | `navigator.storage.persist()` in Chromium and WebKit browsers, which decide without a prompt; in Firefox, which would ask the player, only from the 🔒 button in Settings → Backups (`keepStorageQuietly`) |
| New game with confirmation | ✅ | The old town stays in Backups for a while |
| Everything saved | ✅ | [DATA_MODEL.md](DATA_MODEL.md) |
| Schema version and migrations | ✅ | `upgradeSave` |
| Corrupt or incompatible saves | ✅ | Kept as a backup, explained, downloadable; if IndexedDB has a readable copy, that opens instead, and the message says so |
| Explain clearing site data | ✅ | Settings and Help |
| Export / import | ✅ | Settings; a file the game can't open is turned down before anything is asked, and the town an import replaces is kept in Backups |

## 4.15 Accessibility and usability

| Feature | | Where |
|---|---|---|
| Keyboard and mouse | ✅ | Camera keys, Esc, R, Home, P (photo mode); every control is a button |
| Focus indicators | ✅ | `:focus-visible` rings |
| Labels and tooltips for icons | ✅ | `aria-label` and `title` |
| No empty boxes on older devices | ✅ | The 11 emoji from 2019–2021 that older phones and computers draw as boxes: 🪙 🪵 🪨 🫙 🪣 🪸 are swapped for the game's own SVG icons wherever text is shown (coin, log, rock, jar, bucket, coral in `icons.ts`); houseplant 🌿, furniture 🛋️, Polar freight ❄️, the Studio's groups 🏷️ and 🚏, and the bungee 🎢 use long-supported emoji; the storage tooltip names products in words (`sharing.test.ts`) |
| Icon, install and share card | ✅ | `favicon.ico` (16, 32, 48 px) for browsers without SVG icons; the manifest's `id` and two screenshots (wide 1280 × 800, narrow 780 × 1688) for install sheets; a 1200 × 630 share picture with Open Graph and X tags, so a shared link shows the town. The share pictures (`public/share/`) stay out of the offline download (`scripts/offlineFiles.ts`) |
| Contrast | ✅ | Dark text on light panels; light text on dark hints |
| Scalable UI | ✅ | Settings → Interface size, 80–130% (bars, windows and the coach scale together) |
| Not color alone | ✅ | Placement in words; shortages say "short"; debt says "owe"; bubbles have icons |
| Mute | ✅ | |
| Confirm destructive actions | ✅ | Remove, new town, import |

## 4.16 Design Studio (a tool for making the game)

| Feature | | Where |
|---|---|---|
| Build models from the game's own parts | ✅ | `npm run studio`; `src/studio/`, `designParts.ts` |
| Lit and shaded like the game, day to night | ✅ | `TownLights`; Game look bakes the shading as the game does |
| Designs become decorations or new looks for buildings | ✅ | `designs.ts`, `src/data/designs/` |
| Undo, copy, mirror, attached parts, rows of copies | ✅ | `Editor.ts` |
| Roofs fit the building they're dropped on | ✅ | `placement.ts` (`roofFit`) |

## 4.17 Models and download size

| Feature | | Where |
|---|---|---|
| Only what's shown is downloaded | ✅ | Spare Kenney models live in `assets-src/spare-models/`, outside the game's files: 1.5 MB less on a first visit |
| A real farm tractor | ✅ | The Car Kit's tractor with a front loader; its wheels turn as it drives (`farmModels.ts`, `TractorView.ts`) |
| Farm animals as glTF, loaded when needed | ✅ | `.fbx` turned into `.glb` (`assets-src/blender/animals.py`): 3.1 MB to 0.8 MB, no FBX loader, a farm's draw calls about 1,400 to 330; each loads once a pen needs it (`AnimalView.ts`) |
| Only the font letters the game uses | ✅ | `src/font.css` declares Fredoka's latin file alone (30 kB), not the package's three (hebrew and latin-ext too, 43 kB); `font.test.ts` checks every character the game shows |
| Models packed small (meshopt) | ✅ | `npm run compress-models` (`scripts/compress-models.mjs`; `npm run models` runs it too): every `.glb` 17.8 MB to 4.9 MB, a first visit 19.4 MB to 6.6 MB; the game unpacks them as they load (`unpackVertices`, `modelLoading.ts`) |
| Our own models share one palette file | ✅ | `hv.py` saves `public/models/hearthvale/Textures/palette.png`, and the 48 models link to it instead of each carrying a 12 kB copy: a first visit 6.6 MB to 6.0 MB |
