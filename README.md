# Hearthvale

A cozy isometric city-builder in the style of the 2010s social city games:
place homes and shops, collect rent and sales on timers, plant and harvest
crops, level up to unlock more, buy land to expand, keep the water, power
and trash services running, watch your residents walk around town, and deal
with taxes modeled on the real thing. It runs entirely in the browser.
There are no accounts or servers, and progress is saved on your device.

It's also a learning project. The code is written to be read: comments explain
the *why*, each system lives in its own file, and the docs walk through the
ideas behind them.

| Doc | What's in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code fits together: state vs. views, events, the frame loop, saving |
| [docs/TAXES.md](docs/TAXES.md) | The tax system: each tax, the real rule behind it, worked examples, simplifications |
| [docs/TESTING.md](docs/TESTING.md) | The test plan, and which test checks each item |
| [docs/FEATURES.md](docs/FEATURES.md) | The design pillars and every feature in the spec: status and where it lives |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Building definitions vs. placed buildings, and every field of the save file |
| [docs/BALANCE.md](docs/BALANCE.md) | Balance principles, the unlock schedule, and a worksheet of every building and crop (generated) |
| [docs/LEARNING.md](docs/LEARNING.md) | Stage-by-stage journal of the concepts each part teaches, with exercises |

## Running it

You need [Node.js](https://nodejs.org) (the version is pinned in `.nvmrc`).

```sh
nvm use          # or install the version in .nvmrc
npm install
npm run dev      # then open http://localhost:5173
```

| Command | Does |
|---|---|
| `npm run dev` | Development server with instant reload |
| `npm run studio` | The Design Studio: make buildings and decorations for the game (below) |
| `npm test` | Unit tests for the game rules (Vitest) |
| `npm run test:watch` | Re-run tests as you edit |
| `npm run typecheck` | TypeScript type check |
| `npm run balance` | Regenerate the balancing worksheet in docs/BALANCE.md (and its JSON and CSV) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |

### Installing and offline play

The production build is a Progressive Web App. A small Vite plugin
(`scripts/serviceWorker.ts`) writes `dist/sw.js` from `scripts/sw-template.js`,
listing every file in the build. After the first visit the service worker
keeps them all, so the game opens and plays with no connection, and it can be
installed (Add to Home Screen on iPhone and iPad, Install on Android and
desktop). A new version downloads in the background, fetching only the files that
changed, fresh (never the browser's own cache), copying the rest from the
version before, and checking the page belongs to the
same version before it takes over; the open game then offers to reload. If
the game ever fails to start, it shows what went wrong with Reload and
"Refresh the game's files" (the saved town is never touched). The service worker only runs in the production build, never in
`npm run dev`.

### Publishing

The build uses relative paths (`base: './'`), so `dist/` works from any
address. `.github/workflows/deploy.yml` tests, builds and publishes to GitHub
Pages on every push to `main` (turn it on in the repository's Settings → Pages →
Source: GitHub Actions).

**Development tip:** add `?speed=60` to the URL (`http://localhost:5173/?speed=60`)
to make each in-game month last one second, so you can watch a whole tax year in
12 seconds. It only works in development.

### The Design Studio

`npm run studio` opens a model maker for the game: build a house, a shop or a
decoration from the game's own parts, lit the way the game lights it, and save
it into the game. It runs on the development server only and isn't part of the
published game.

1. **Start** from one of the starting designs (a cottage, a café, a town house,
   a park, a reading nook) or an empty lot: 📂 New / Open.
2. **Add parts:** pick one on the left, then click on the lot. Windows, doors,
   awnings and signs go on walls, facing out; a roof dropped on a building
   fits it. Shift-click puts down more of the same.
3. **Change it:** click a part to select it and drag it to move it. Its size,
   colors and copies in a row (Repeat) are on the right. Whatever you put on a
   part is attached to it and moves, turns and copies with it.
4. **Check it:** ☀️ 🌇 🌙 change the light, 👁 Game look shows it exactly as
   the game draws it, and Next door stands a game building beside it for size.
5. **Use it:** click an empty spot, then under *In the game* choose *A new
   decoration to build* (its price, level and how much happier it makes homes
   nearby) or *A new look for a building*. 💾 Save writes
   `src/data/designs/<name>.json`, and an open game reloads with it. Commit the
   file to keep it; delete it (in New / Open) to take it out again.

Press **?** in the Studio for its keys (⌘Z undo, ⌘D copy, R turn, Delete,
arrows to nudge, G to grab, F to zoom to it, 1 / 3 / 7 / 0 for views).

## How to play

The screen is built around the city: a slim bar of stats along the top, a
toolbar along the bottom, and menus that slide up from the bottom (or in from
the right on a wide screen) so the town stays in view.

| | |
|---|---|
| **Top bar** | 🪙 coins (tap: Taxes) · 📦 goods (tap: Inventory) · 👥 population (tap: Town services) · ⚡ energy · ⭐ level (tap: Quests) · 📅 date (tap: Taxes) · ⚙️ settings |
| **Toolbar** | 🔨 Build · 📜 Quests · 🎒 Inventory · 🏆 Collections · 🗺️ Map |
| **Bubbles** | 🪙 rent or sales ready · 🧺 crop ripe · 🌱 plot empty · 📦 shop out of stock · 🔨 construction ready to finish · 🚢 ship waiting |

| Action | Mouse | Touch |
|---|---|---|
| Pan / zoom | Drag / scroll wheel | Drag / pinch |
| Turn the view | 🔄, or Q / E | 🔄, or twist two fingers |
| Collect, harvest, restock, finish, unload | Click the building or its bubble | Tap |
| Select a building (context menu) | Click it when it has nothing ready | Tap |
| Place a building | Drag it into place, then ✓ (or Enter); R turns it | Drag it into place, then ✓ |
| Draw roads | Drag with Road selected, then ✓ | Drag, then ✓ |
| Close a menu | Esc, ✕, or click the map | ✕ or tap the map |

### The screens

- **Build:** tabs for homes, businesses, attractions, community, farms, industry, transport, decor and landmarks. Each card shows a picture, price, size and what it earns; locked ones say which level unlocks them, and ones you can't afford say how much more you need. Pick a card to preview everything about it, press **Place**, and the building appears on the nearest free spot, standing on its tiles (green where they're free, red where something's in the way). Drag it or tap a spot to move it, ⟳ to turn it, then ✓ to buy; the next one waits beside it. Roads, track, paths, hedges and flower beds are drawn by dragging (drag back to rub out, tap a tile to add or remove it) and built together with ✓.
- **Context menu:** tap a building to select it: its name, what it's doing, and **Details**, **Move**, **Store** and **Remove**.
- **Building details:** status; a progress bar for production, a growing crop, construction or a ship; the shop's stock; location and utility effects; its value and property tax; and actions: Collect, Restock, Finish, Upgrade, Move, Store, Remove.
- **Quests:** active quests with task progress and rewards, what's coming next and why it's locked, your level and what the next levels unlock, achievements with three stars each, and finished quests. A red badge on Quests means a reward is waiting.
- **Inventory:** stored buildings (place them again, free), construction materials (with a Buy button), goods and shop shelves, and collectibles.
- **Collections:** five sets of five items. Items turn up while you collect rent, sell, harvest, unload ships and finish buildings. Hand in a full set for coins, XP and energy, as often as you complete it.
- **Map:** the whole world at the game's angle. Tap to jump there; tap a lot for sale to buy it. Its **Neighbors** tab lists your neighbors. **📷 Photo mode** (or the P key) hides the buttons so you can frame your town and take a picture of it: a PNG download on a computer, the share sheet on a phone.
- **Neighbors** (from level 7): five simulated neighbors with towns of their own that grow with yours. Visit one, tap 🤝 bubbles to help (collect their rent, harvest or clear crops: 5 helps per neighbor a day, each paying coins and XP), claim their daily gift, and give them the materials they ask for. Helping builds friendship, and better friends send bigger gifts. Once you're friends (10 ❤️), open a **franchise**: a branch of one of your shops in their town, for a one-time fee of 3× the shop's price. It stands on their Main Street with your name on it and pays takings once a day (taxable), more the better friends you are. Everything is local: no accounts, no network.
- **Town services and Taxes:** tap 👥 or 🪙 in the top bar.

### The systems

- **Construction:** bigger buildings start as a construction site with a timer, then need materials (🧱 bricks, 🪵 lumber, 🪟 glass, 🔩 steel) to finish. You start with a few; buy more in Inventory, or right from the building's details.
- **Shops and stock:** shops sell from their own shelves (the Bakery holds 40 goods, 4 per sale). Tap an out-of-stock shop, or press Restock, to fill its shelves from town storage.
- **Upgrades:** homes and shops go up to ★★★: +50% and then +100% income, residents and shelf space, for coins, materials and a player level.
- **Turning:** press ⟳ (or R) while placing or moving a building, or choose Turn on a placed one. A turned building's footprint swaps width and depth.
- **Population capacity:** a town has room for 40 residents; Parks, Fire Stations and Schools make room for more. New homes and upgrades need room. The top bar shows 👥 residents / room.
- **Settings:** ⚙️ for the tile grid, walking residents, the ✓ step before buying, reduced motion, graphics (Auto keeps a slow phone smooth; Best looks; Battery saver), an optional miniature look (a soft blur at the top and bottom, like a photo of a model village), the time of day (it follows your clock, with golden evenings and moonlit nights when windows and street lamps glow; or hold day, golden hour or night), the season (it follows your calendar: fresh spring showers, golden fall grass and turning leaves, winter snow; or hold one season), replaying the tutorial, and starting a new town.
- **Tutorial:** a new town is guided through the basics, one step at a time; skip it any time. Later, the first time the town pays a tax, opens the harbor (level 9) or opens factories (level 12), the coach gives a short lesson on it, which can be skipped too.
- **Storing:** put a building away in your Inventory and place it again later for free. While stored it pays no property tax and isn't depreciated.
- **Levels and XP:** building, collecting, harvesting, finishing and upgrading earn XP (⭐). Each level pays a reward, refills energy, raises its maximum and unlocks more.
- **Energy (⚡):** collecting, harvesting, planting, clearing and unloading use 1. It refills by 1 a minute in real time, even while the game is closed.
- **Farming:** tap an empty plot (🌱) to choose seeds. Crops sprout, grow and ripen; harvest before they wither (🥀). Quick crops earn the most per minute; slow ones can be left overnight. Each crop has a best season: planted then, it's ready 20% sooner and gives 25% more. Each crop earns up to three mastery stars, and each star makes its harvests 10% bigger.
- **The farm:** animal pens give 🥚 eggs, 🍄 truffles, 🧶 wool and 🥛 milk besides coins; orchards (apples, cherries, oranges) are planted once and picked again and again; wheat and grapes harvests give 🌾 and 🍇 too. A Bakehouse, Dairy and Winery turn them into 🍞 bread, 🧀 cheese and 🍷 wine. The Farmers' Market buys any of it and posts orders that pay extra coins and XP. A Tractor Shed's tractor drives out to harvest, clear and resow your fields by itself.
- **Clearing land:** new land comes with a few trees, boulders, bushes and stumps, and now and then one springs up on empty grass. Tap one to clear it (⚡ 1) for coins and XP, and sometimes 🪵 lumber or 🧱 bricks. Building on the spot clears it too, for nothing.
- **Goods and storage (📦):** once you have a shop, harvests go into storage as goods; what doesn't fit is sold at the market. A Barn, Warehouse or Dock adds space.
- **Land and the coast:** the world is 60×60 tiles in 10×10 lots, with the sea along the south. Tap a 🏷️ sign (or a lot on the Map) to buy the land next to yours.
- **Docks and shipping:** build a Dock on the shore, order a coastal freighter or a container ship, and unload it (🚢) when it arrives. You can watch it all: the dock's gantry crane loads the waiting export containers, the ship casts off and sails out to sea, and it comes back full just as the shipment arrives. Unloading, the crane lifts the containers onto the quay, and trucks drive them to a shop or warehouse in town and come back with more to export.
- **The harbor district** (Build → ⚓ Harbor, from level 9): buildings that stand on the shore facing the sea, their piers and pontoons reaching out over the water. A Fishing Pier earns coins and lands 🐟 fish with every catch: you can watch its boat back away from the jetty, sail out to the fishing grounds, trawl and come home just as the catch is in. A Boatyard adds a fish to every catch. The Fish Market and Seafood Restaurant sell the fish, and the Farmers' Market buys it too. The Ferry Terminal's ferry comes and goes on its timetable, bringing visitors; the Marina's yachts bob in their slips and go out for a sail now and then. There are Fisherman's Cottages and Beach Houses to live in, and an anchor, a rowboat, lobster pots and drying nets to decorate with. Six quests lead the way, and landing fish earns the 🎣 Angler achievement.
- **Utilities:** homes, shops and farms use 💧 water, 🔌 electricity and 🗑️ trash pickup. Beyond what the county supplies, build plants; they cost coins every month. Shortages cut income. A Landfill handles trash cheaply but takes room; a Recycling Center is compact but costs more to run.
- **Decorations:** trees, flower beds, stone paths, fences, benches, fountains and statues raise the income of homes and shops right around them (+1% to +8% each), up to +10% from decorations in all. Landscaping also raises a building's assessed value. Stone paths, hedges and flower beds are laid by dragging, like roads, and people stroll along stone paths.
- **The land through the year:** the grass turns with the calendar (fresh in spring, warm in summer, golden in fall, dull in winter), and your land's grass fades softly into the countryside at its edges.
- **Highways and semis** (from level 13): a Highway is four lanes with a median barrier, guardrails, tall lights and green sign gantries; nobody walks on it, and it's noisy, so homes and shops beside one earn only a little more. Once a town has one, semi trucks (tractors pulling container, tanker, log, steel-pipe or box trailers) come in from the end of the highway to its factories, warehouses, barns and docks, stop to unload, and head back out: one for every six highway tiles, up to four. The trucks and trailers are our own Blender models.
- **Roads and community:** shops need a road touching one side (🚧 means one is missing); homes and shops beside a road earn more, by kind of road (the best one beside them counts); near a Park, Fire Station or School, +10–15% (up to +40%), which also raises their assessed value.
- **People:** residents walk between homes, shops and parks on the sidewalks only, along the roads (never across grass or down the road); a building with no road beside it gets no foot traffic. Each wears one of several outfits, and after dark the cars turn on their lights.
- **Taxes:** see below and [docs/TAXES.md](docs/TAXES.md).
- **City rating (😊):** 0–100, from utilities, neighborhoods, roads, room to grow, finances and greenery. The Town window shows each part and what raises it. Landmarks need a minimum rating.
- **Landmarks:** the Clock Tower, Lighthouse and Botanical Garden: expensive, one of each, and they raise all rent and sales in town.
- **Sound and help:** sound effects and optional music (Settings), and ❓ for help on every topic. 🏠 or the Home key zooms out to show your whole town.
- **Your save:** saved automatically in this browser, twice over (localStorage and IndexedDB), with a backup from each of the last 3 days you played: Settings → Backups → Restore takes you back to one, and a town you replace is kept there too. Settings has Save now, Export (download a copy) and Import. Clearing site data deletes them all, so export a copy to keep it safe.
- **Admin tools:** Settings → Admin tools adds a 🛠️ button: give yourself coins, levels and materials, finish every timer, run the calendar 10× or 60× faster, or switch on powers (build anything free and instantly, unlimited energy, everything ready at once).
- **Parks, beaches and the slopes:** Playground, Sports Field and Central Park lift nearby homes and draw visitors; a Public Beach on the shore fills with sunbathers and swimmers; the Ski Resort (level 13) sells lift tickets while skiers zigzag down and ride the chairlift up. Snowy mountains rise behind the town.
- **Civic upgrades:** a finished Town Hall (level 12) sells three town-wide improvements, each in three steps paid in coins and materials: a 📦 town storehouse (up to +500 goods storage), a ⚓ port authority (ships and cargo planes back up to 30% sooner) and a 🤝 Chamber of Commerce (franchise takings up to +100%). They belong to the town, so moving or rebuilding the Town Hall keeps them.
- **Happy homes:** homes want a shop and green space nearby (family homes a school too, apartments a hospital and police station); each need met lifts their rent, up to +15%. The Town window lists what residents want, with a button to build it.
- **Cargo planes:** tap the Airport (level 15) to send a freighter on one of five routes, from a 90-second Coastal run to a 30-minute Polar freight (the last two open at levels 17 and 18). Farther routes bring more goods for less per good. When it lands, tap ✈️ to unload, for ⚡ 2 energy. Flying a route again and again earns up to three stars, and the third pays a reward of building materials. A Cargo Hangar (level 16) flies a second plane from the Airport's runway, so two routes can fly at once.
- **Tourism:** bus stops, the dock, the ferry terminal, the train station and the airport bring visitors; parks, the beach, the ski resort, attractions and landmarks give them room. Each visitor spends 🪙 2 a month, and you can spot them walking about in sun hats and backpacks.
- **The big city (Stage 4):** Apartment Blocks and High-Rises, a Police Station and Hospital, a Shopping Center that draws visitors, carrots, tomatoes and grapes, a lamp post, hedge, gazebo and duck pond, and a five-quest Big City chain.
- **Factories and products:** a Cannery, Textile Mill and Furniture Workshop turn goods into 🍯 preserves, 👕 clothes and 🛋️ furniture, which a Deli, Clothing Store and Furniture Store sell for more: farm → goods → factory → product → shop. A Coal Mine (an open pit where an excavator loads a haul truck) earns from the coal it sells.
- **Goals that never run out:** mastery stars for every building and crop, population and earnings milestones, and a town title that grows from Hamlet to Metropolis (Quests → Goals). From level 10, collecting from one building also collects everything ready around it.
- **Attractions:** nine animated rides and venues earn ticket sales without any goods, lift the income of what's around them and give visitors somewhere to go: Go Karts (level 8), Pirate Ship Ride, Driving Range, Ferris Wheel, Reverse Bungee, Wave Pool, Sky Ride, Roller Coaster (level 15) and the Magic Castle (level 17), a one-of-a-kind castle that also raises all rent and sales in town. Each needs a road beside it.
- **The Oil Refinery (level 15):** an offshore platform built out in the ocean, with a flare stack, pumping derrick, crane, helicopter and oil tanker.
- **The Highlands:** the world's east is mountain country. Buy land out there and build at the foot of the peaks: a Mountain Lodge, a Cable Car whose cabins ride up the mountainside, and the Tunnel Works, where a tunnel boring machine drills into the rock. Deer, mountain goats and rabbits roam the wild land, and eagles circle the peaks.
- **The Spaceport:** a rocket lifts off every few minutes, in fire and smoke.
- **In the sky:** hot air balloons drift over town, and now and then a UFO comes to hover over a building. Tap it before it leaves for a gift.
- **Walking around:** zoom in and tap a resident, then 👣 Walk around, to see the town from the sidewalk through their eyes. A stick in the corner walks (pushed all the way, runs) and dragging looks around; on a computer, WASD or the arrows walk and Shift runs. Buildings, trees, water and mountains are in the way; ✕ Stop walking (or Esc) comes back to the town view where you stopped.
- **The holidays** (1 December to 6 January): homes and shops wear strings of colored lights along their roofs that glow and twinkle after dark, and a reindeer sleigh visits instead of the UFO, with the same gift. The ❄️ Winter Lights festival gives a Snowman, a Pile of Presents and an Arch of Lights with its goals, and a Skating Rink (skaters going round) with its Festive Fir. Settings → Holiday lights: with the calendar, all year, or off.
- **A daily gift:** a 7-day calendar that grows to a big gift on day 7. Missing a day never loses your place.
- **A river through the Highlands**, from the mountains to the sea. Roads cross it as bridges, and construction trucks bring loads to every building site.
- **Emergencies:** now and then a fire breaks out. Your fire station sends an engine to hose it down, with the police and an ambulance, lights flashing; with no engine coming, tap the 🔥 yourself. Between fires, ambulances and police cars go out on calls.
- **Traffic lights** at every paved junction; cars stop on red and queue behind each other.
- **Road bridges over the railway:** draw a road across the track (or track across a road) and it becomes a bridge: the road climbs a ramp, crosses on a deck, and trains run underneath. Tearing down the bridge leaves the track.
- **Trains** run round a loop of track through the station (stopping there each lap), go out and round a loop at the end of a branch, or run end to end along a plain line.
- **People and traffic that make room:** residents are animated characters (Kenney's Mini Characters) who walk, stand about, and step aside or slow down rather than walk through each other. Cars, buses, trucks, emergency vehicles and the tractor wait for whatever's in front, take turns through junctions (one car at a time), and a car stuck too long turns back. A yellow submarine dives and surfaces out at sea.
- **Turn the view** to look from any side; mountains in the way turn see-through.

## Credits

3D models by [Kenney](https://kenney.nl) (CC0): City Kits, Car Kit, Train Kit, Watercraft Kit, Nature Kit, Mini Forest, Mini Characters and the street lamps of the [Modular Road Kit](https://poly.pizza/m/YClppstaHV), plus part of [Polyfork](https://polyfork.dev)'s Construction Site kit (CC BY 4.0). Also CC0: the [Farm Animals Pack](https://quaternius.com/packs/farmanimal.html) by Quaternius, and the [LowPoly House Construction Site](https://opengameart.org/content/3d-house-construction-site-lowpoly-cc0) by Majadroid (palette by Imphenzia).

Four models are [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), which means their makers must be named: [Jet](https://poly.pizza/m/bgUY8zN2Bq9) by Poly by Google (the planes; texture reduced to 512 px), [Chicken](https://poly.pizza/m/1YE8U35HXsI) by jeremy (the chickens), and [Bulldozer](https://poly.pizza/m/ddxtaegI3HQ) by Poly by Google and [Dump truck](https://poly.pizza/m/1BpGYg14QGD) by jeremy (construction sites, the Coal Mine and the Landfill).

The font is [Gabarito](https://fonts.google.com/specimen/Gabarito) (SIL Open Font License). Each model pack's license is in its folder under `public/models/`.

Hearthvale's own models (in `public/models/hearthvale/`) are made in Blender by the scripts in `assets-src/blender/`: `hv.py` is a small modelling kit in the Kenney style (one shared palette texture that starts with Kenney's City Kit colors, saved as `public/models/hearthvale/Textures/palette.png` for every model to link to; chunky shapes with soft bevels, dark trim, framed windows), and each file in `models/` builds one building with it. Rebuild them with `npm run models` (or `npm run models -- town-hall school`), which needs [Blender](https://www.blender.org) 4.x; `npm run models -- --preview out.png town-hall` also renders a picture of them. It then packs the new files small for the download, as `npm run compress-models` does for every model under `public/models/` (meshopt; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#model-files-and-download-size)). So far: Town Hall, Fire Station, Police Station, Hospital, School and Library, and the nine theme-park rides and the Oil Refinery. For buildings with moving parts the model is the fixed body, drawn at its true size (`modelLive`), and the moving parts (a wheel, a ship, cars, a tanker) are small models of their own (`ride.part.glb`) that the game's code moves, with simple shapes as a fallback.

Many more are built in code with `src/game/kit.ts`, the same kit in TypeScript (the same palette, bevelled boxes, trim, framed windows, overhanging roofs, plus puffy trees, flower beds, fences, benches and lamps), so they need no Blender: `src/game/kitModels.ts` has one builder per model, and a building uses one with `model: kit('name')`. Each is built the first time it's needed, merged into one mesh (and one for water and glass, one for lamps), and shared by every copy. So far: the Barn and the four animal pens, Clock Tower, Lighthouse, Botanical Garden, Gazebo, Duck Pond, Fountain, Statue, Bench, Lamp Post, Hedge, Flower Bed, Bus Stop, Park, Playground, Sports Field, Public Beach, Central Park, Train Station, Airport, Cargo Hangar, Army Base, Solar Farm, Ski Resort, Mountain Lodge, the Bakehouse, Dairy, Winery, Farmers' Market, Tractor Shed and three orchards, the festival prizes (and the Skating Rink's skaters), and the whole harbor district (`src/game/harborModels.ts`) with its ferry. A test builds every one and checks it stays on its tiles (a pier or pontoon may reach out over the water in front, as far as the building's `facesSea`).
