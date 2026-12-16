# Game balance and progression

How Hearthvale is balanced: the principles it follows, the numbers behind
every building and crop, and the tests that keep them honest.

- The **principles** below are design rules, each with what the game does to
  meet it and the test in `src/game/balance.test.ts` that checks it.
- The **worksheet** further down is generated from the game's catalogs by
  `npm run balance` (code in `src/game/balance.ts`), so it always matches the
  game. The same data is in [`balance.json`](balance.json), and as CSV for a
  spreadsheet: [`balance-buildings.csv`](balance-buildings.csv) and
  [`balance-crops.csv`](balance-crops.csv).

After changing any price, timer or unlock level: run `npm test` (the balance
tests may fail and tell you which principle broke) and `npm run balance`
(to refresh the worksheet).

## Principles

### 1. Early actions are quick and rewarding

- Level 1 buildings and crops produce within a minute (Cottage 30 s,
  Strawberries 1 min) and pay back within a few minutes.
- The first levels come fast: level 2 at 10 XP, a cottage gives 5 XP to build
  and 1 per collection, and the first quest is three collections and a harvest.
- Level-ups refill energy, and they're frequent early on.
- **Tested:** level-1 cycles ≤ 1 minute; early earners pay back within 15
  minutes; the first quest's tasks can be done with the starting town.

### 2. Nobody gets stuck for good

Every shortage in the game recovers on its own or has a way out:

| Shortage | Way out |
|---|---|
| Energy | Refills 1 a minute, in real time, and on every level-up |
| Coins | Homes keep paying rent; nothing costs coins to keep (except plants you chose to build) |
| Tax debt | Income pays it down; the penalty is 0.5% a month |
| Utilities | A shortage lowers income but never to zero: the county always supplies some |
| Materials | Always for sale for coins (Inventory, or from the building's details) |
| Goods | Harvests (seeds cost coins), or a shipment at a dock |
| **Nothing that earns and too few coins to build one** | **The county grant** (`safetyNet.ts`): if nothing on the map or in storage earns, and you can't afford a Cottage, the county offers 150 coins, at most once an hour. It's taxable, like any grant to a business. |

- **Tested:** every material has a price; the county supplies every utility;
  a town with no earners and no coins can claim the grant, and a working town
  can't.

### 3. One new mechanic per level

Each level from 2 up introduces at most one new mechanic, with a quest that
introduces it:

| Level | Mechanic | Introduced by |
|---|---|---|
| 1 | Homes, farming, roads, decorations (the starting kit) | Welcome to Hearthvale, A Growing Town, Paving the Way |
| 2 | Shops and goods | Open for Business |
| 3 | Construction and materials | Master Builder |
| 4 | Utilities | Keep the Taps Running |
| 5 | Storage | Room for the Harvest |
| 6 | Community bonuses | Community Spirit |
| 7 | Neighbors (visiting, helping, gifts) | Good Neighbors |
| 8 | Land expansion | Room to Grow |
| 9 | Shipping | Harbor Town |
| 10 | Upgrades | Renovator |
| 12 | Factories and products | Made in Hearthvale |

New crops and bigger versions of things you already know (a Family House, a
School) aren't new mechanics; they arrive at the levels in between and after.

- **Tested:** `mechanicsByLevel()` has at most one entry per level from 2 up.

### 4. Bigger buildings are meaningful goals

Within each kind, a later building costs more, takes longer to pay back, and
pays more per collection (more coins for the same energy):

| Home | Level | Cost | Per collection |
|---|---|---|---|
| Cottage | 1 | 100 | 15 |
| Townhouse | 3 | 250 + materials | 35 |
| Family House | 6 | 400 + materials | 50 |
| Modern House | 11 | 600 + materials | 80 |

Stage 10 filled in the gaps: homes now run Cottage (1), Bungalow (2),
Townhouse (3), Duplex (5), Family House (6), Eco House (8), Villa (9), Modern
House (11), Manor (12); shops run Bakery (2), Café (4), Flower Shop (6),
General Store (8), Restaurant (10), Supermarket (12). Each step costs more and
pays more per collection than the one before.

- **Tested:** within homes and within shops, coins per collection rise with
  unlock level, and so does the total cost.

**Decorations** give homes and shops right around them a small bonus (+1% to
+8%), but all decorations together count for at most **+10%**, on top of
community buildings and roads, within the overall +40% cap. Without that
separate cap a ring of 20-coin trees would beat a 900-coin school.
**Tested** in `communityRules.test.ts`.

### 5. Timers fit the play session

| Stage | Timers | Built for |
|---|---|---|
| Early (levels 1–3) | 30 s – 5 min | A first session: something to tap every few seconds |
| Middle (4–7) | 1 – 20 min, constructions 1–3 min | Short sessions, a few times a day |
| Late (8+) | 1 h – 8 h crops, 5-min shipments | Coming back later: plant before you leave |

- Every crop stays fresh at least as long as it took to grow, so a crop
  planted before a break survives a break of the same length.
- **Tested:** early cycles ≤ 5 minutes; fresh windows ≥ grow times; nothing
  takes longer than 8 hours.

### 6. Idle progress never needs the game open

Every timer is a timestamp (income, crops, construction, shipments, energy),
so the town is up to date the moment it loads, with nothing simulated. The
calendar (taxes, running costs) runs on play time, so being away never costs
anything. See [ARCHITECTURE.md](ARCHITECTURE.md#two-kinds-of-time).

### 7. No pay-to-win

There's no real money anywhere. Everything that can be bought (materials,
shipments, land, buildings) is bought with coins earned in the game, and
nothing can skip a timer.

### 8. Pacing: something to aim for, and less busywork as the town grows

The unlocks and quests end around level 17. Late buildings earn XP quickly,
so with the first curve (10 XP more per level, all the way up) a keen player
reached 17 in a few days and then had nothing left to aim for. Now:

- **The curve steepens from level 10.** Levels 1–10 are unchanged (450 XP to
  reach 10). After that, each level needs 10·L·(1 + 0.4·(L − 9)) XP: 140 at
  10, 510 at 15, 970 at 20. Reaching 17 takes about twice the XP it did.
  Saves from before keep their level and their progress through it.
- **Goals that never run out** (`goals.ts`, the Goals tab in Quests):
  - *Mastery*: three stars for every building that earns and every crop, for
    collecting or harvesting it 10/40/120 times (fewer for slower ones). Each
    star pays coins and XP.
  - *Milestones*: population and lifetime earnings on an endless 1-2-3-5
    ladder (10, 20, 30, 50, 100 people, …). Population also names the town,
    from Hamlet through Village, Town, City, up to Metropolis.
- **Collecting nearby** (from level 10): collecting from one building also
  collects everything ready within 2 tiles of it, one energy each. The reach
  grows by a tile every 3 levels, up to 6. The energy cost is the same; only
  the taps are fewer.
- **A bigger world.** It grew from 6×6 to 8×8 lots, east and south of the
  old one (so older towns stay put). The east is the Highlands: mountain
  peaks you can't build on, with valleys between them you can. After the
  first ten lots, each new lot needs one more level every two lots.
- **Tested:** levels 1–10 need the same XP as before and every later level
  needs more than the one before; old XP converts to the same level; mastery
  stars pay at their counts; loading a save never pays milestones twice.

### 9. Seasons help, never hurt

The season comes from the player's calendar, or Settings holds one
(`seasons.ts`). A crop planted in its best season is ready **20% sooner**
and its harvest is **25% bigger** (goods and market price; the seeds cost
the same). Together that's about 60% more profit per minute: Strawberries
30 → 50, Wheat 21 → 33.8, Potatoes 6.1 → 9.6 (the worksheet's *In season*
columns). Out of season a crop grows exactly as it always did.

- It's settled when the crop goes in. A change of season can't take it
  away, and a crop planted out of season doesn't gain it later.
- **Every season has a crop by level 5**: 🌸 Strawberries (1), ☀️ Wheat
  (2), ❄️ Carrots (4), 🍂 Pumpkins (5). So from the first week, some crop
  is always in season.
- Quick crops still pay the most per minute *within* a season. Across the
  seasons, the bonus is what makes a different crop the best buy in each
  one, which is the point.
- Holding a season in Settings keeps that season's crops (two or three of
  the nine) in season all year. Switching the held season before every
  planting would put any crop in season. That's slow busywork for a bonus
  in a game with nothing to compete for, so it isn't blocked.
- **Tested** in `seasons.test.ts`: the bonus at planting and at harvest,
  settled at planting; every season has a crop by level 5; in season every
  crop is quicker and pays more per minute, and the worksheet's numbers
  come from the game's own rule (`growSecondsOf`).

## What changed in the balance pass

The first version of this worksheet showed several problems:

| Problem | Fix |
|---|---|
| Level 2 unlocked shops, utilities and storage at once, and the Bakery needed construction too | The unlock schedule above; the Bakery is built instantly |
| Utility shortages started around level 2–3, before plants were affordable | The county supplies more (water 20, power 16, trash 16), so shortages start around level 4, when plants unlock |
| Three cottages used energy 12× faster than it refilled | Energy refills 1 a minute (was 1 per 2), and the bar starts at 20 (was 15) |
| A town with no earners and no coins was stuck forever | The county grant |
| Upgrades came at level 3, crowded in with construction | Upgrades start at level 7 (★★) and 10 (★★★) |
| Land could be bought at level 2 | The first lot needs level 8; the starting land holds a town until then |

## Worksheet

<!-- generated:start -->

_Generated by `npm run balance` from the game's catalogs. Assumptions: income collected as soon as it's ready, full utilities, no location bonus, before tax; a shop's goods valued at 5 coins each (the cheapest shipment); shops get 10 per good._

### Levels and what each one introduces

| Level | Total XP | New mechanic | Unlocks | Quests needing this level |
|---|---|---|---|---|
| 1 | 0 | homes, farming, decorations, roads | Cottage, Farm Plot, Oak Tree, Pine Tree, Leafy Tree, Bush, Road, Dirt Road, 🍓 Strawberries | Welcome to Hearthvale, A Growing Town, Paving the Way, Treasure Hunter, Good Citizen |
| 2 | 10 | shops | Bungalow, Bakery, Tall Pine, Stone Pile, Round Tree, Log Pile, Flower Bed, Stone Path, 🌾 Wheat | Open for Business, Green Thumb |
| 3 | 30 | construction | Townhouse, Autumn Oak, Planter, Lamp Post, Hedge, Chicken Coop | Master Builder |
| 4 | 60 | utilities | Café, Boulders, Golden Birch, Picket Fence, Water Tower, Power Plant, Recycling Center, Apple Orchard, Farmers' Market, 🥕 Carrots | Keep the Taps Running |
| 5 | 100 | storage | Duplex, Palm Tree, Bench, Barn, Cobblestone Street, Pig Pen, 🎃 Pumpkins | Room for the Harvest, Down on the Farm |
| 6 | 150 | community | Family House, Flower Shop, Stone Column, Landfill, Park, Playground, Bakehouse, 🍅 Tomatoes | Community Spirit |
| 7 | 210 | neighbors | Gazebo, Fountain, Library, Bus Stop, Sheep Meadow, 🌽 Corn | Good Neighbors, All Aboard the Bus |
| 8 | 280 | land | Eco House, General Store, Duck Pond, Avenue, Sports Field, Cherry Orchard, Tractor Shed, Go Karts | Room to Grow, Tycoon |
| 9 | 360 | shipping | Villa, Obelisk, Dock, Fire Station, Public Beach, Cow Pasture, Dairy, Pirate Ship Ride, Fishing Pier, Anchor, Rowboat, 🌻 Sunflowers | Harbor Town, Fun in the Sun, Gone Fishing |
| 10 | 450 | upgrades | Restaurant, Statue, Warehouse, School, Driving Range, Fish Market, Fisherman's Cottage, Lobster Pots, Drying Nets, 🥔 Potatoes | Renovator, Catch of the Day |
| 11 | 590 | landmarks | Modern House, Solar Farm, Clock Tower, Central Park, Winery, Ferris Wheel, Boatyard, Ferry Terminal, 🍇 Grapes | A Town to Be Proud Of, All Aboard the Ferry |
| 12 | 788 | factories | Coal Mine, Cannery, Deli, Manor, Supermarket, Police Station, Town Hall, Lighthouse, Army Base, Orange Grove, Reverse Bungee, Marina | Made in Hearthvale, Safe Streets, Sails in the Harbor |

### Buildings that earn

| Building | Role | Level | Size | Cost | Materials | Build | Cycle | Per cycle | Goods | Net | XP | Residents | Payback | Coins/min | Upgrades | Quests |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Go Karts | late | 8 | 3×2 | 700 | 🪵 2 🔩 2 (74) | 1.5 min | 2 min | 75 | — | 75 | 5 (+49 to build) | — | 10.3 cycles · 22.1 min | 37.5 | — | — |
| Pirate Ship Ride | late | 9 | 3×2 | 950 | 🪵 5 🔩 3 (135) | 2 min | 2.5 min | 95 | — | 95 | 6 (+66 to build) | — | 11.4 cycles · 30.6 min | 38 | — | — |
| Driving Range | late | 10 | 3×3 | 1,250 | 🪵 4 🪟 2 🔩 4 (188) | 2.5 min | 3 min | 120 | — | 120 | 8 (+87 to build) | — | 12.0 cycles · 38.5 min | 40 | — | — |
| Ferris Wheel | late | 11 | 3×3 | 1,600 | 🪟 3 🔩 6 (210) | 3 min | 3.3 min | 150 | — | 150 | 10 (+112 to build) | — | 12.1 cycles · 43.2 min | 45 | — | — |
| Reverse Bungee | late | 12 | 2×2 | 2,000 | 🧱 2 🔩 8 (230) | 3.3 min | 3.7 min | 180 | — | 180 | 12 (+140 to build) | — | 12.4 cycles · 48.8 min | 49.1 | — | — |
| Marina | late | 12 | 3×2 | 2,150 | 🪵 8 🔩 2 (146) | 3.5 min | 3.8 min | 198 | — | 198 | 13 (+150 to build) | — | 11.6 cycles · 48.0 min | 51.7 | — | Sails in the Harbor |
| Wave Pool | late | 13 | 4×3 | 2,500 | 🧱 6 🪟 4 🔩 4 (270) | 4 min | 4 min | 220 | — | 220 | 15 (+175 to build) | — | 12.6 cycles · 54.4 min | 55 | — | — |
| Sky Ride | late | 14 | 4×2 | 3,100 | 🪵 3 🪟 4 🔩 8 (316) | 4.3 min | 4.5 min | 260 | — | 260 | 17 (+217 to build) | — | 13.1 cycles · 63.5 min | 57.8 | — | — |
| Roller Coaster | late | 15 | 4×4 | 4,200 | 🪵 8 🔩 10 (346) | 5.3 min | 5 min | 350 | — | 350 | 23 (+294 to build) | — | 13.0 cycles · 70.3 min | 70 | — | — |
| Magic Castle | late | 17 | 4×4 | 5,500 | 🧱 12 🪟 8 🔩 6 (490) | 6.3 min | 6 min | 460 | — | 460 | 31 (+385 to build) | — | 13.0 cycles · 84.5 min | 76.7 | — | — |
| Bakery | early | 2 | 2×2 | 300 | — | instant | 0.8 min | 40 | 4 | 20 | 3 (+15 to build) | — | 15 cycles · 11.3 min | 26.7 | ★★ at level 10, ★★★ at 12 | Open for Business |
| Café | middle | 4 | 2×2 | 380 | 🧱 2 🪵 2 (54) | 1 min | 1 min | 52 | 5 | 27 | 3 (+26 to build) | — | 16.1 cycles · 17.1 min | 27 | ★★ at level 10, ★★★ at 12 | — |
| Flower Shop | middle | 6 | 2×2 | 450 | 🪵 3 🪟 2 (76) | 1.5 min | 1.3 min | 62 | 6 | 32 | 4 (+31 to build) | — | 16.4 cycles · 22.0 min | 25.6 | ★★ at level 10, ★★★ at 12 | — |
| General Store | late | 8 | 3×2 | 500 | 🪵 4 🪟 2 (88) | 2 min | 1.5 min | 75 | 7 | 40 | 5 (+35 to build) | — | 14.7 cycles · 24.1 min | 26.7 | ★★ at level 10, ★★★ at 12 | — |
| Restaurant | late | 10 | 3×2 | 700 | 🧱 6 🪟 3 🔩 1 (175) | 3 min | 2 min | 110 | 10 | 60 | 7 (+49 to build) | — | 14.6 cycles · 32.2 min | 30 | ★★ at level 12, ★★★ at 14 | — |
| Fish Market | late | 10 | 3×2 | 420 | 🪵 3 🪟 1 (56) | 1 min | 1 min | 64 | — | 28 | 4 (+29 to build) | — | 17 cycles · 18 min | 28 | ★★ at level 12, ★★★ at 14 | Catch of the Day |
| Deli | late | 12 | 2×2 | 520 | 🧱 2 🪟 2 (70) | 1 min | 1 min | 80 | 6 | 50 | 5 (+36 to build) | — | 11.8 cycles · 12.8 min | 50 | ★★ at level 14, ★★★ at 16 | Made in Hearthvale |
| Supermarket | late | 12 | 3×3 | 1,100 | 🧱 6 🪟 6 🔩 6 (360) | 5 min | 2.5 min | 160 | 14 | 90 | 11 (+77 to build) | — | 16.2 cycles · 45.6 min | 36 | ★★ at level 14, ★★★ at 16 | — |
| Clothing Store | late | 13 | 2×2 | 800 | 🧱 2 🪟 4 (110) | 2 min | 1.5 min | 135 | 9 | 90 | 9 (+56 to build) | — | 10.1 cycles · 17.2 min | 60 | ★★ at level 15, ★★★ at 17 | — |
| Ski Resort | late | 13 | 4×4 | 3,500 | 🪵 10 🔩 8 (320) | 5 min | 5 min | 260 | — | 260 | 17 (+245 to build) | — | 14.7 cycles · 78.5 min | 52 | ★★ at level 15, ★★★ at 17 | Hit the Slopes |
| Seafood Restaurant | late | 14 | 3×2 | 880 | 🧱 2 🪟 4 (110) | 2.5 min | 1.7 min | 150 | — | 102 | 10 (+61 to build) | — | 9.7 cycles · 18.7 min | 61.2 | ★★ at level 16, ★★★ at 18 | Fresh from the Sea |
| Shopping Center | late | 15 | 4×3 | 3,400 | 🧱 8 🪟 10 🔩 8 (520) | 7 min | 3 min | 290 | 18 | 200 | 19 (+238 to build) | — | 19.6 cycles · 65.8 min | 66.7 | ★★ at level 17, ★★★ at 19 | Shop Till You Drop |
| Furniture Store | late | 16 | 3×2 | 1,000 | 🪵 4 🪟 4 (128) | 2.5 min | 2 min | 165 | 8 | 125 | 11 (+70 to build) | — | 9.0 cycles · 20.5 min | 62.5 | ★★ at level 18, ★★★ at 20 | — |
| Cable Car | late | 16 | 2×2 | 3,800 | 🪟 3 🔩 6 (210) | 3 min | 4 min | 310 | — | 310 | 21 (+266 to build) | — | 12.9 cycles · 54.7 min | 77.5 | ★★ at level 18, ★★★ at 20 | Up and Away |
| Spaceport | late | 18 | 4×4 | 6,000 | 🧱 6 🪟 8 🔩 14 (600) | 7 min | 7 min | 520 | — | 520 | 35 (+420 to build) | — | 12.7 cycles · 95.8 min | 74.3 | ★★ at level 20, ★★★ at 22 | To the Stars |
| Chicken Coop | early | 3 | 2×2 | 220 | — | instant | 0.8 min | 22 | — | 22 | 1 (+11 to build) | — | 10 cycles · 7.5 min | 29.3 | — | Down on the Farm |
| Apple Orchard | middle | 4 | 2×2 | 300 | — | instant | 5 min | 20 | — | 20 | 1 (+15 to build) | — | 15 cycles · 75 min | 4 | — | — |
| Pig Pen | middle | 5 | 2×2 | 420 | — | instant | 1.2 min | 38 | — | 38 | 3 (+21 to build) | — | 11.1 cycles · 12.9 min | 32.6 | — | Down on the Farm |
| Sheep Meadow | middle | 7 | 3×2 | 650 | — | instant | 1.5 min | 58 | — | 58 | 4 (+32 to build) | — | 11.2 cycles · 16.8 min | 38.7 | — | — |
| Cherry Orchard | late | 8 | 2×2 | 550 | — | instant | 8 min | 30 | — | 30 | 2 (+27 to build) | — | 18.3 cycles · 146.7 min | 3.8 | — | — |
| Cow Pasture | late | 9 | 3×3 | 950 | — | instant | 2 min | 92 | — | 92 | 6 (+47 to build) | — | 10.3 cycles · 20.7 min | 46 | — | — |
| Fishing Pier | late | 9 | 2×2 | 600 | 🪵 6 (72) | 1.5 min | 1.5 min | 60 | — | 60 | 4 (+42 to build) | — | 11.2 cycles · 18.3 min | 40 | — | Gone Fishing |
| Orange Grove | late | 12 | 2×2 | 850 | — | instant | 12 min | 45 | — | 45 | 3 (+42 to build) | — | 18.9 cycles · 226.7 min | 3.8 | — | — |
| Cottage | early | 1 | 2×2 | 100 | — | instant | 0.5 min | 15 | — | 15 | 1 (+5 to build) | 2 | 6.7 cycles · 3.3 min | 30 | ★★ at level 10, ★★★ at 12 | — |
| Bungalow | early | 2 | 2×2 | 180 | — | instant | 0.8 min | 24 | — | 24 | 2 (+9 to build) | 2 | 7.5 cycles · 5.6 min | 32 | ★★ at level 10, ★★★ at 12 | — |
| Townhouse | early | 3 | 2×2 | 250 | 🪵 3 (36) | 1 min | 1 min | 35 | — | 35 | 2 (+17 to build) | 3 | 8.2 cycles · 9.2 min | 35 | ★★ at level 10, ★★★ at 12 | Master Builder |
| Duplex | middle | 5 | 2×2 | 330 | 🧱 3 🪵 3 (81) | 1.5 min | 1.3 min | 42 | — | 42 | 3 (+22 to build) | 4 | 9.8 cycles · 13.7 min | 33.6 | ★★ at level 10, ★★★ at 12 | — |
| Family House | middle | 6 | 2×2 | 400 | 🧱 4 🪵 4 (108) | 2 min | 1.5 min | 50 | — | 50 | 3 (+28 to build) | 4 | 10.2 cycles · 17.2 min | 33.3 | ★★ at level 10, ★★★ at 12 | — |
| Eco House | late | 8 | 2×2 | 480 | 🪟 4 🔩 2 (130) | 2 min | 1.7 min | 60 | — | 60 | 4 (+33 to build) | 4 | 10.2 cycles · 18.9 min | 36 | ★★ at level 10, ★★★ at 12 | — |
| Villa | late | 9 | 2×2 | 560 | 🧱 4 🪵 4 🪟 3 (168) | 2.5 min | 1.8 min | 70 | — | 70 | 5 (+39 to build) | 5 | 10.4 cycles · 21.6 min | 38.2 | ★★ at level 11, ★★★ at 13 | — |
| Fisherman's Cottage | late | 10 | 2×2 | 600 | 🧱 2 🪵 5 🪟 2 (130) | 2.5 min | 1.9 min | 75 | — | 75 | 5 (+42 to build) | 4 | 9.7 cycles · 21.2 min | 39.1 | ★★ at level 12, ★★★ at 14 | Sails in the Harbor |
| Modern House | late | 11 | 2×2 | 600 | 🧱 4 🪟 4 🔩 2 (190) | 3 min | 2 min | 80 | — | 80 | 5 (+42 to build) | 4 | 9.9 cycles · 22.8 min | 40 | ★★ at level 13, ★★★ at 15 | — |
| Manor | late | 12 | 2×2 | 900 | 🧱 8 🪟 6 🔩 2 (290) | 4 min | 3 min | 120 | — | 120 | 8 (+63 to build) | 6 | 9.9 cycles · 33.8 min | 40 | ★★ at level 14, ★★★ at 16 | — |
| Beach House | late | 13 | 2×2 | 1,150 | 🪵 6 🪟 6 (192) | 4 min | 3.2 min | 145 | — | 145 | 10 (+80 to build) | 6 | 9.3 cycles · 33.3 min | 45.8 | ★★ at level 15, ★★★ at 17 | Life by the Sea |
| Apartment Block | late | 14 | 2×2 | 1,300 | 🧱 10 🪟 8 🔩 4 (410) | 5 min | 3.5 min | 175 | — | 175 | 12 (+91 to build) | 16 | 9.8 cycles · 39.2 min | 50 | ★★ at level 16, ★★★ at 18 | Moving Up |
| Mountain Lodge | late | 16 | 2×2 | 1,800 | 🪵 8 🪟 4 (176) | 2.5 min | 3.3 min | 210 | — | 210 | 14 (+126 to build) | 8 | 9.4 cycles · 33.9 min | 63 | ★★ at level 18, ★★★ at 20 | Head for the Hills |
| High-Rise | late | 17 | 2×2 | 2,000 | 🧱 6 🪟 14 🔩 10 (620) | 8 min | 4 min | 250 | — | 250 | 17 (+140 to build) | 28 | 10.5 cycles · 49.9 min | 62.5 | ★★ at level 19, ★★★ at 21 | A City Skyline |
| Coal Mine | late | 12 | 4×4 | 1,200 | 🪵 2 🔩 3 (99) | 2.5 min | 5 min | 150 | — | 150 | 10 (+84 to build) | — | 8.7 cycles · 45.8 min | 30 | — | — |
| Oil Refinery | late | 15 | 4×4 | 2,600 | 🧱 4 🔩 10 (310) | 4 min | 5 min | 250 | — | 250 | 17 (+182 to build) | — | 11.6 cycles · 62.2 min | 50 | — | — |
| Tunnel Works | late | 16 | 3×3 | 2,800 | 🧱 4 🔩 8 (260) | 4 min | 5 min | 260 | — | 260 | 17 (+196 to build) | — | 11.8 cycles · 62.8 min | 52 | — | Deep Down |

Payback cycles = (coins + materials) ÷ net coins per cycle. Payback minutes adds the build time. No building needs a road; homes and shops beside one earn +5%.

### Buildings that support the town

| Building | Role | Level | Size | Cost | Materials | Build | Effect | Uses | Runs per month | XP to build | Quests |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Airport | late | 15 | 7×3 | 8,000 | 🧱 10 🪟 6 🔩 12 (570) | 6 min | brings 🧳 80 visitors a month | 💧3 🔌5 🗑️3 | 60 | 560 | Cleared for Takeoff |
| Cargo Hangar | late | 16 | 3×3 | 5,000 | 🧱 6 🔩 8 (290) | 4 min | — | 🔌2 | 30 | 350 | — |
| Park | middle | 6 | 2×2 | 200 | 🪵 3 (36) | 1 min | +10% within 4 tiles | 💧1 | 5 | 14 | Community Spirit |
| Playground | middle | 6 | 2×2 | 250 | — | instant | +6% within 3 tiles | — | 4 | 12 | Fun in the Sun |
| Library | middle | 7 | 2×2 | 500 | 🧱 6 🪵 4 (138) | 2 min | +5% within 8 tiles | 💧1 🔌2 🗑️1 | 10 | 35 | — |
| Bus Stop | middle | 7 | 1×1 | 150 | — | instant | +4% within 4 tiles; brings 🧳 3 visitors a month | — | 3 | 7 | All Aboard the Bus |
| Sports Field | late | 8 | 3×2 | 650 | 🪵 4 (48) | 1.5 min | +8% within 5 tiles | 💧2 | 10 | 45 | — |
| Fire Station | late | 9 | 2×2 | 600 | 🧱 8 🔩 2 (170) | 3 min | +10% within 6 tiles | 💧2 🔌2 🗑️1 | 20 | 42 | — |
| Public Beach | late | 9 | 3×2 | 400 | — | instant | +8% within 5 tiles | — | 8 | 20 | Fun in the Sun |
| School | late | 10 | 3×2 | 900 | 🧱 10 🪵 6 🪟 4 (302) | 4 min | +15% within 6 tiles | 💧3 🔌3 🗑️2 | 30 | 63 | — |
| Central Park | late | 11 | 4×4 | 1,800 | 🧱 4 🪵 8 (156) | 3 min | +12% within 7 tiles | 💧3 | 25 | 126 | — |
| Ferry Terminal | late | 11 | 3×2 | 1,600 | 🧱 4 🪵 6 🔩 4 (232) | 4 min | brings 🧳 25 visitors a month | 🔌2 🗑️1 | 10 | 112 | All Aboard the Ferry |
| Police Station | late | 12 | 2×2 | 700 | 🧱 6 🪟 2 🔩 2 (180) | 3 min | +6% within 6 tiles | 💧1 🔌3 🗑️1 | 25 | 49 | Safe Streets |
| Town Hall | late | 12 | 3×3 | 1,500 | 🧱 12 🪟 6 🔩 4 (400) | 5 min | +5% within 12 tiles | 💧3 🔌4 🗑️2 | 40 | 105 | — |
| Army Base | late | 12 | 3×3 | 2,500 | 🧱 8 🔩 6 (270) | 4 min | +5% within 6 tiles | 💧3 🔌3 🗑️2 | 40 | 175 | — |
| Hospital | late | 13 | 3×3 | 1,400 | 🧱 10 🪟 8 🔩 4 (410) | 6 min | +8% within 8 tiles | 💧6 🔌8 🗑️6 | 45 | 98 | A Healthy Town |
| Oak Tree | early | 1 | 1×1 | 20 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Pine Tree | early | 1 | 1×1 | 15 | — | instant | +1% within 1 tiles; looks nice | — | — | 0 | — |
| Leafy Tree | early | 1 | 1×1 | 20 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Bush | early | 1 | 1×1 | 10 | — | instant | +1% within 1 tiles; looks nice | — | — | 0 | — |
| Tall Pine | early | 2 | 1×1 | 25 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Stone Pile | early | 2 | 1×1 | 15 | — | instant | +1% within 1 tiles; looks nice | — | — | 0 | — |
| Round Tree | early | 2 | 1×1 | 20 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Log Pile | early | 2 | 1×1 | 15 | — | instant | +1% within 1 tiles; looks nice | — | — | 0 | — |
| Flower Bed | early | 2 | 1×1 | 25 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Stone Path | early | 2 | 1×1 | 15 | — | instant | +1% within 0 tiles; looks nice | — | — | 0 | — |
| Autumn Oak | early | 3 | 1×1 | 30 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Planter | early | 3 | 1×1 | 30 | — | instant | +3% within 1 tiles; looks nice | — | — | 1 | — |
| Lamp Post | early | 3 | 1×1 | 20 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Hedge | early | 3 | 1×1 | 15 | — | instant | +1% within 1 tiles; looks nice | — | — | 0 | — |
| Boulders | middle | 4 | 1×1 | 40 | — | instant | +3% within 1 tiles; looks nice | — | — | 2 | — |
| Golden Birch | middle | 4 | 1×1 | 30 | — | instant | +2% within 1 tiles; looks nice | — | — | 1 | — |
| Picket Fence | middle | 4 | 1×2 | 20 | — | instant | +1% within 1 tiles; looks nice | — | — | 1 | — |
| Palm Tree | middle | 5 | 1×1 | 35 | — | instant | +3% within 1 tiles; looks nice | — | — | 1 | — |
| Bench | middle | 5 | 1×1 | 40 | — | instant | +3% within 2 tiles; looks nice | — | — | 2 | — |
| Stone Column | middle | 6 | 1×1 | 120 | — | instant | +4% within 2 tiles; looks nice | — | — | 6 | — |
| Gazebo | middle | 7 | 2×2 | 140 | — | instant | +5% within 2 tiles; looks nice | — | — | 7 | — |
| Fountain | middle | 7 | 2×2 | 250 | — | instant | +6% within 3 tiles; looks nice | — | — | 12 | — |
| Duck Pond | late | 8 | 2×2 | 160 | — | instant | +5% within 3 tiles; looks nice | — | — | 8 | — |
| Obelisk | late | 9 | 1×1 | 300 | — | instant | +7.000000000000001% within 3 tiles; looks nice | — | — | 15 | — |
| Anchor | late | 9 | 1×1 | 120 | — | instant | +4% within 2 tiles; looks nice | — | — | 6 | — |
| Rowboat | late | 9 | 1×2 | 80 | — | instant | +3% within 2 tiles; looks nice | — | — | 4 | — |
| Statue | late | 10 | 1×1 | 400 | — | instant | +8% within 4 tiles; looks nice | — | — | 20 | — |
| Lobster Pots | late | 10 | 1×1 | 60 | — | instant | +3% within 2 tiles; looks nice | — | — | 3 | — |
| Drying Nets | late | 10 | 1×2 | 90 | — | instant | +4% within 2 tiles; looks nice | — | — | 4 | — |
| Farm Plot | early | 1 | 2×2 | 50 | — | instant | grows crops | 💧2 | — | 2 | — |
| Farmers' Market | middle | 4 | 3×2 | 600 | — | instant | — | — | — | 30 | — |
| Bakehouse | middle | 6 | 2×2 | 700 | 🧱 2 🪵 2 (54) | 1 min | — | 💧1 🔌2 | — | 49 | — |
| Tractor Shed | late | 8 | 2×2 | 1,600 | 🪵 4 🔩 2 (98) | 1.5 min | — | — | — | 112 | — |
| Dairy | late | 9 | 2×2 | 1,100 | 🧱 3 🔩 1 (70) | 1.5 min | — | 💧2 🔌2 | — | 77 | — |
| Winery | late | 11 | 3×2 | 1,500 | 🧱 3 🪵 4 (93) | 2 min | — | 💧2 🔌2 | — | 105 | — |
| Boatyard | late | 11 | 3×2 | 1,400 | 🪵 8 🔩 2 (146) | 2 min | +1 🐟 each catch at every Fishing Pier | 🔌2 | — | 98 | All Aboard the Ferry |
| Cannery | late | 12 | 3×2 | 600 | 🧱 4 🔩 1 (85) | 1.5 min | — | 💧4 🔌4 🗑️3 | — | 42 | Made in Hearthvale |
| Textile Mill | late | 13 | 3×3 | 900 | 🧱 6 🪟 2 🔩 2 (180) | 2.5 min | — | 💧5 🔌6 🗑️3 | — | 63 | — |
| Furniture Workshop | late | 16 | 3×2 | 1,100 | 🪵 8 🔩 2 (146) | 3 min | — | 💧2 🔌6 🗑️4 | — | 77 | — |
| Clock Tower | late | 11 | 2×2 | 3,000 | 🧱 15 🪟 4 🔩 6 (455) | 5 min | — | — | — | 210 | — |
| Lighthouse | late | 12 | 2×2 | 4,000 | 🧱 12 🪟 10 🔩 6 (530) | 6 min | — | — | — | 280 | — |
| Botanical Garden | late | 13 | 3×3 | 5,000 | 🪵 12 🪟 16 🔩 4 (564) | 7 min | — | — | — | 350 | — |
| Dock | late | 9 | 3×2 | 800 | 🪵 10 🔩 4 (220) | 3 min | stores 📦 100; brings 🧳 10 visitors a month | 🔌1 🗑️1 | 10 | 56 | Harbor Town |
| Railway Track | late | 14 | 1×1 | 20 | — | instant | — | — | — | 0 | The Railway Comes to Town |
| Train Station | late | 14 | 3×2 | 3,000 | 🧱 10 🪟 4 🔩 8 (430) | 5 min | brings 🧳 40 visitors a month | 💧2 🔌3 🗑️2 | 30 | 210 | The Railway Comes to Town |
| Road | early | 1 | 1×1 | 10 | — | instant | +5% for homes and shops beside it | — | — | 0 | — |
| Dirt Road | early | 1 | 1×1 | 3 | — | instant | +2% for homes and shops beside it | — | — | 0 | — |
| Cobblestone Street | middle | 5 | 1×1 | 20 | — | instant | +6% for homes and shops beside it | — | — | 1 | — |
| Avenue | late | 8 | 1×1 | 40 | — | instant | +8% for homes and shops beside it | — | — | 2 | — |
| Highway | late | 13 | 1×1 | 60 | — | instant | +3% for homes and shops beside it | — | — | 3 | — |
| Barn | middle | 5 | 2×2 | 150 | 🪵 6 (72) | 1 min | stores 📦 150 | — | — | 10 | Room for the Harvest |
| Warehouse | late | 10 | 3×2 | 500 | 🪵 4 🔩 6 (198) | 3 min | stores 📦 400 | 🔌1 | — | 35 | — |
| Water Tower | middle | 4 | 2×2 | 250 | 🔩 4 (100) | 1.5 min | supplies 💧 20 | — | 15 | 17 | Keep the Taps Running |
| Power Plant | middle | 4 | 3×2 | 500 | 🧱 4 🔩 6 (210) | 3 min | supplies 🔌 30 | — | 30 | 35 | — |
| Recycling Center | middle | 4 | 2×2 | 300 | 🧱 3 🔩 3 (120) | 2 min | supplies 🗑️ 20 | — | 20 | 21 | — |
| Landfill | middle | 6 | 3×3 | 200 | 🪵 2 (24) | 1.5 min | supplies 🗑️ 30 | — | 12 | 14 | — |
| Solar Farm | late | 11 | 3×3 | 1,200 | 🪟 8 🔩 4 (260) | 4 min | supplies 🔌 25 | — | 5 | 84 | — |

### Crops

| Crop | Role | Level | Seeds | Grows | Fresh for | Market price | Or goods | Profit | Profit/min | Best season | In season: grows | In season: profit/min | XP | Coins/energy | Plot paid back in |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Strawberries | early | 1 | 10 | 1 min | 3 min | 40 | 📦 6 (worth 60 in shops) | 30 | 30 | 🌸 Spring | 0.8 min | 50 | 1 | 15 | 1.67 harvests |
| Wheat | early | 2 | 15 | 5 min | 15 min | 120 | 📦 18 (worth 180 in shops) | 105 | 21 | ☀️ Summer | 4 min | 33.8 | 2 | 52.5 | 0.48 harvests |
| Carrots | middle | 4 | 20 | 10 min | 30 min | 220 | 📦 33 (worth 330 in shops) | 200 | 20 | ❄️ Winter | 8 min | 31.9 | 3 | 100 | 0.25 harvests |
| Pumpkins | middle | 5 | 30 | 20 min | 1 h | 360 | 📦 54 (worth 540 in shops) | 330 | 16.5 | 🍂 Fall | 16 min | 26.3 | 4 | 165 | 0.15 harvests |
| Tomatoes | middle | 6 | 35 | 40 min | 2 h | 520 | 📦 78 (worth 780 in shops) | 485 | 12.1 | ☀️ Summer | 32 min | 19.2 | 5 | 242.5 | 0.10 harvests |
| Corn | middle | 7 | 40 | 1 h | 3 h | 750 | 📦 110 (worth 1,100 in shops) | 710 | 11.8 | ☀️ Summer | 48 min | 18.7 | 7 | 355 | 0.07 harvests |
| Grapes | late | 11 | 50 | 2 h | 6 h | 1,100 | 📦 165 (worth 1,650 in shops) | 1,050 | 8.8 | 🍂 Fall | 1.6 h | 13.8 | 9 | 525 | 0.05 harvests |
| Sunflowers | late | 9 | 60 | 4 h | 8 h | 2,000 | 📦 300 (worth 3,000 in shops) | 1,940 | 8.1 | 🌸 Spring | 3.2 h | 12.7 | 12 | 970 | 0.03 harvests |
| Potatoes | late | 10 | 80 | 8 h | 16 h | 3,000 | 📦 450 (worth 4,500 in shops) | 2,920 | 6.1 | ❄️ Winter | 6.4 h | 9.6 | 16 | 1,460 | 0.02 harvests |

### Energy

A full bar at level 1 is 20 ⚡ and refills 1 a minute. Collecting from three cottages and tending a strawberry plot uses about 7 a minute, so a full bar lasts about 3.3 minutes of nonstop tapping, and early level-ups refill it.

<!-- generated:end -->
