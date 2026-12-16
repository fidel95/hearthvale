# Data model

Hearthvale keeps two kinds of data apart:

- **Definitions** describe a *kind* of thing: what a Cottage costs, how big
  it is, what it earns. They're plain data in the catalogs (`buildings.ts`,
  `crops.ts`, `items.ts`, `collections.ts`, `quests.ts`) and are never saved.
- **Instances** are the things in *your* town: this cottage, here, turned this
  way, last collected at 3:02. They live in the game state (`City`, `Player`,
  `Inventory`, …) and are what the save file holds.

An instance points at its definition by id. That's why adding a building is
only data: the build menu, placement, income, taxes, the worksheet and the
save file all work from the definition. Nothing in the interface names an
individual building.

## Building definitions (`BuildingType`, buildings.ts)

| Field | Meaning | Example (Bakery) |
|---|---|---|
| `id` | Unique key, used by saves and quests | `'bakery'` |
| `name` | Shown to the player | `'Bakery'` |
| `category` | `home`, `business`, `farm`, `decoration`, `utility`, `community`, `road`, `storage`, `port`, `landmark`, `rail`, `air`, `industry`, `attraction`: decides the tab, the rules that apply, and how it's taxed | `'business'` |
| `size` | Footprint in tiles, `{ x, z }` (width × depth) | `{ x: 2, z: 2 }` |
| `cost` | Purchase cost in coins | `300` |
| `unlockLevel` | Player level that unlocks it | `2` |
| `income` | `{ coins, seconds }`: what one production cycle pays and how long it takes | `{ coins: 40, seconds: 45 }` |
| `goodsPerSale` | Goods a shop uses per sale | `4` |
| `stockCapacity` | Goods its shelves hold | `40` |
| `xpReward` | XP for building it (optional; otherwise 1 per 20 coins) | — |
| `build` | Construction time and materials (optional: without it, it's ready at once) | — |
| `residents` | People living there (homes) | — |
| `needs` | Water, power and trash it uses | `{ water: 2, power: 3, trash: 2 }` |
| `supplies`, `upkeep` | Utility it provides; coins a month to run | — |
| `amenity` | Income bonus for homes and shops nearby, and its radius | — |
| `populationCapacity` | Room for more residents in town | — |
| `attractsVisitors` | Walkers visit and linger | — |
| `storage` | Goods it adds to town storage | — |
| `factory` | A batch: goods (`input`) or a farm workshop's `recipe` of products in, `output` of a `product` out, every `seconds` | — |
| `produce` | Pens, orchards and Fishing Piers: farm products each collection puts in storage, `{ product, units }` | — |
| `onShore` | Must be built by the sea | — |
| `onWater` | Must be built out at sea, in the ocean | — |
| `facesSea` | Harbor buildings: must stand on the shore with the front facing open sea, and its pier or pontoons reach this many rows out over the water (0: it only faces the sea). `seaReach` lists those tiles; nothing else may be built on them | — |
| `harbor` | Listed in Build → ⚓ Harbor as well as its own tab | — |
| `fishingBonus` | The Boatyard: each Fishing Pier lands this many more fish per catch | — |
| `recoveryYears` | Depreciation period, if not its category's | — |
| `model`, `placeholder` | How to draw it | — |

Crops (`CropType`, crops.ts) follow the same idea: `seedCost`, `growSeconds`,
`sellPrice`, `goods`, `freshSeconds`, `xp`, `unlockLevel`, and a `look`;
wheat and grapes also have `produce` (farm products the harvest gives).
Products (products.ts) are factory products and farm products, with a
Farmers' Market `price` for farm ones. Fish (🐟) is a farm product: the
Fishing Piers land it, the Fish Market and Seafood Restaurant sell it
(`sells: 'fish'`), and the Farmers' Market buys it like the rest.

## Placed buildings (`PlacedBuilding`, City.ts)

| Field | Meaning | Why it's stored this way |
|---|---|---|
| `id` | Instance id, unique in the town | A number from a counter (`nextId`); simple and cheap to compare |
| `type` | The definition (saved as `typeId`) | Saves store the id, so changing a definition updates every saved town |
| `tile` | Lowest corner of its footprint, `{ x, z }` | |
| `rotation` | Quarter turns, 0–3 | Turned 1 or 3, the footprint's width and depth swap (`footprint()`) |
| `construction` | `{ endsAt }` while being built, else `null` | A **timestamp**, not a progress number: progress = time passed ÷ build time, so building continues while the game is closed and there's nothing to update every frame |
| `readyAt` | When the next income is ready | Also a timestamp, for the same reason. The cycle started at `readyAt − income.seconds` |
| `lastCollectedAt` | When income was last collected, or `null` | For display and stats |
| `stock` | Goods on a shop's shelves | |
| `level` | 1–3, from upgrades | |
| `crop` | Farm plots: `{ cropId, plantedAt, inSeason? }` or `null` | The crop's stage is worked out from `plantedAt`; `inSeason: true` when it was planted in its season (ready sooner, a bigger harvest; see below) |
| *stored* | (save only) the building is in the inventory, not on the map | Same object and id when it comes back, so its tax record survives |

Other instance data follows the same rules: owned land is `{ x, z, price }`
per lot; a shipment is `{ dockId, units, cost, orderedAt, arrivesAt }`;
inventory items are `{ count, cost }` stacks.

## The save file (version 3)

One JSON document in `localStorage` under `hearthvale.save`
(`SaveData` in save.ts), with the same text copied to IndexedDB
([below](#the-copy-and-backups-indexeddb)):

```jsonc
{
  "version": 3,
  "savedAt": 1793284644137,                 // the most recent save
  "player": { "xp": 52, "level": 3, "energy": 9, "energyAt": 1793284600000 },
  "resources": { "coins": 1505, "goods": 40, "products": { "eggs": 6, "bread": 2, … } },
  "population": { "current": 12, "capacity": 40 },  // worked out on load; here for readability
  "land": { "parcels": [{ "x": 2, "z": 2, "price": 250 }, …] },
  "buildings": {
    "nextId": 7,
    "list": [
      { "id": 6, "typeId": "cottage", "tile": { "x": 23, "z": 29 }, "rotation": 1,
        "readyAt": 1793284675484, "lastCollectedAt": null, "crop": null,
        "level": 1, "stock": 0, "construction": null },
      { "id": 2, "typeId": "farm-plot", …, "crop": { "cropId": "pumpkins", "plantedAt": 1793284000000, "inSeason": true } }, // planted in fall (optional: added with seasons)
      { "id": 4, "typeId": "barn", …, "stored": true }
    ]
  },
  "quests": {                                // completed quests and active quest progress
    "claimed": ["welcome"],
    "active": [["growing", { "plantings": 2 }]],   // each quest's stats when it started
    "stats": { "rent": 14, "harvests": 3, … },
    "tiers": [["landlord", 1]]               // achievements
  },
  "inventory": {                             // materials and collected items
    "items": [["bricks", { "count": 6, "cost": 90 }], ["teddy-bear", { "count": 1, "cost": 0 }]],
    "collections": [["home", 1]]             // times each set was completed
  },
  "shipments": [],
  "taxes": { "ledger": { … }, "inventory": { … }, "assets": [ … ], … },
  "calendar": { "playedMs": 812345 },
  "settings": { "showGrid": true, "showPeople": true, "confirmPurchases": true, "reduceMotion": false, "season": "calendar" }, // season: "calendar" or a held one (added with seasons; see below)
  "tutorial": { "step": 2, "skipped": false, "early": ["harvest"], // early: steps done before the coach asked (optional: added with it)
    "lessons": { "done": ["taxes"], "current": { "id": "harbor", "step": 1 } } }, // the second chapter (optional: added with it; see below)
  "safetyNet": { "lastGrantAt": null },
  "neighbors": [["rosa", { "friendship": 12, "day": "2026-10-29", "helped": ["25,25"], "giftClaimed": true, "requestDone": false,
    "franchise": { "typeId": "deli", "openedDay": "2026-10-28", "collectedDay": "2026-10-29" } }]], // franchise: optional, added with franchises
  "cargo": {                                 // cargo planes (optional: added with them)
    "flights": [{ "airportId": 1, "routeId": "coast", "units": 80, "cost": 400, "sentAt": 1793284000000, "returnsAt": 1793284090000 }],
    "trips": [["coast", 4]],                 // finished trips per route, for the mastery stars
    "rewarded": []                           // routes whose third-star reward was paid
  },
  "civic": [["storehouse", 2], ["port", 1]], // the Town Hall's civic upgrades: steps bought (optional: added with them)
  "market": {                                // the Farmers' Market (optional: added with the market)
    "orders": [{ "items": { "eggs": 8, "milk": 3 }, "coins": 144, "xp": 12 }, null, …],
    "nextAt": [0, 1793284700000, 0]          // when each empty slot gets a new order
  },
  "wilds": {                                 // trees and rocks on the town's land (optional: added with them)
    "list": [[34, 27, "tree"], [41, 22, "rock"]], // x, z, kind (tree, pine, rock, bush or stump)
    "nextGrowAt": 1793286500000              // when the next one springs up
  }
}
```

### What's derived, and why it's still saved

`player.level` comes from XP, and `population` from the buildings. The game
recalculates both on load; they're saved only so the file makes sense on its
own (and to tools reading it). Keeping one source of truth means a save edited
by hand can't disagree with itself.

### Versions

`upgradeSave` brings older saves up to date one step at a time:

| From | To | What changes |
|---|---|---|
| 1 (Stages 0–5) | 2 | Buildings move to the middle of the bigger world; starting land added |
| 2 (Stages 5.5–9.5) | 3 | Regrouped into the sections above; settings and tutorial added (returning players skip the tutorial); towns without an inventory get the starting materials |

Fields added since without changing the version (`rotation`,
`lastCollectedAt`, `neighbors`, …) get defaults when missing.

### The tutorial's lessons (`tutorial.lessons`)

The second chapter's lessons (taxes, the harbor, factories): `done` lists
the ones finished, skipped or not needed, and `current` is the one under way
(its id, and the index of the step on the card), when one is. It's written
in every save, even as `{ "done": [] }`, because a save **without** it is
from before lessons, and is read differently: any lesson whose part of the
game is already open (taxes paid, level 9 for the harbor, level 12 for
factories) goes into `done`, since that player found it without one, while
parts that open later still get theirs. A lesson that's open but not yet
started (the first chapter had the card) isn't written: it's worked out
again on loading. Unknown names are dropped and an impossible step is
ignored; anything else in place of `lessons` counts as missing.

### Seasons (`settings.season`, `crop.inSeason`)

`settings.season` is `"calendar"` (follow the player's calendar, the
default) or the season Settings holds: `"spring"`, `"summer"`, `"fall"` or
`"winter"`. It replaced the `snowMode` switch: a save with `snowMode: true`
and no `season` loads holding `"winter"`, so its snow stays, and the
`snowMode` key isn't written again. A `season` that isn't one of the five
loads as `"calendar"`.

A farm plot's crop gets `"inSeason": true` when it was planted in its best
season. It's settled at planting, so it's saved rather than worked out
again: the season then may not be the season now. Only `true` counts:
anything else (or nothing, as in every crop planted before seasons) loads
as an ordinary crop, and the field is dropped.

Neighbors' towns aren't saved at all: they're generated from each neighbor's
seed and level whenever you visit.

## The copy and backups (IndexedDB)

Every save is copied to IndexedDB (`saveVault.ts`): the database
`hearthvale` (version 1) has one object store, `saves`, whose records are
looked up by these keys:

| Key | What it holds |
|---|---|
| `latest` | A copy of the newest save; every save writes it |
| `day:2026-12-15` | That day's backup: the first save of the day, by the device's calendar. The 3 newest days are kept |
| `kept:1797336000000` | A town replaced (by Restore, Import or Start a new town) or set aside (a copy the game found when it opened but didn't load), under the time that happened. The 3 most recent are kept |

Each record is the save's text exactly as localStorage holds it, with its
time beside it, so a damaged text still has a date:

```jsonc
{
  "savedAt": 1797336000000, // the save's savedAt
  "text": "{\"version\":3,\"savedAt\":1797336000000,…}", // the save file
  "why": "import"           // kept records only: "new-town", "import", "restore" or "set-aside"
}
```

Also in localStorage, beside the save:

| Key | What it holds |
|---|---|
| `hearthvale.save.unreadable` | A save that couldn't be read, kept for Settings to download |
| `hearthvale.save.unchecked` | A number, only while a visit couldn't reach IndexedDB: copies in `latest` saved after it aren't this town's, so they're kept aside before being written over. `-1` after a replacement IndexedDB missed: the copy there is the old town and won't open. Cleared once `latest` is written |

The save file's own fields didn't change, so no new version.

## Adding a building

1. Add an entry to `BUILDING_TYPES` with at least `id`, `name`, `category`,
   `size`, `cost`, `unlockLevel` and a `placeholder` (or a `model`).
2. Give it the fields for what it does (`income`, `residents`, `amenity`, …).
3. Run `npm test` (the balance tests check it against the principles in
   [BALANCE.md](BALANCE.md)) and `npm run balance` to see it in the worksheet.

No interface code changes: the build menu card, its picture, the details
sheet, placement, the map, taxes and saving all follow from the definition.
