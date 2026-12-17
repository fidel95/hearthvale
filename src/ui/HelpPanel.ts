import { el } from './dom'
import { Sheet } from './Sheet'

// Help: short answers to "how do I…?", always available from ❓ in the top
// bar, so the tutorial's tips can be looked up again any time.

const TOPICS: [string, string][] = [
  ['🖱️ Moving around', 'Drag to pan, scroll or pinch to zoom. Arrow keys or WASD pan, + and − zoom. 🔄 turns the view (or Q and E, or twist two fingers). 🏠 shows your whole town. 📷 Photo mode, in the Map (or the P key), hides the buttons so you can take a picture of your town.'],
  ['🪙 Collecting', 'A bubble over a building means something is ready: tap it (or the building) to collect rent, harvest, restock or unload. Collecting uses ⚡ energy, which refills by 1 a minute.'],
  ['🔨 Building', 'Tap an empty tile and 🔨 Build here, or tap Build, pick a card and tap Place. The building appears on the nearest free spot, standing on its tiles: green tiles are free, red ones are in the way, and "✓ Fits here" means it fits. Drag it (or tap a spot) to move it, ⟳ (or R) to turn it, then ✓ to buy it; the next one is ready beside it. ✕ stops building. Nothing is paid until you tap ✓.'],
  ['✋ Moving buildings', 'Press and hold a building until it lifts, then drag it and let go. Or tap it once to select it, then drag it. The outline turns green where it fits; drag near the edge of the screen to go further. If it doesn\'t fit where you let go, it stays where it was. Moving is free.'],
  ['😊 Happy homes', 'Every home wants 🛒 a shop within 8 tiles and 🌳 green space (a park, playground, sports field or beach) within 6; family homes (4+ residents) also want 🏫 a school or library within 10; apartment buildings also want 🏥 a hospital within 14 and 👮 a police station within 12. The more needs a home has met, the more rent it pays: up to +15%. The Town window (👥) lists what residents want most, with a button to build it.'],
  ['🧳 Tourism', 'Visitors come by bus stop, dock, train station or airport, to parks, playgrounds, the beach, Central Park, the ski resort, attractions and landmarks. Each month the town gets the smaller of what transport brings and what attractions have room for, and each visitor spends 🪙 2 (taxable). Look for them in sun hats and backpacks. The Town window (👥) shows which side to build up.'],
  ['🎉 Events', 'From level 3, Quests → Events has a festival each season (by your device\'s calendar: 🌸 Blossom Festival in spring, ☀️ Summer Fair, 🎃 Harvest Fair in fall, ❄️ Winter Lights) and three new challenges every Monday. Claim each goal as you finish it; finish every festival goal to win its prize decoration, which you can only get there. Winter Lights also gives a decoration with each goal (a Snowman, a Pile of Presents and an Arch of Lights), and a Skating Rink with its prize. Prizes go to your Inventory, ready to place.'],
  ['👣 Walking around', 'Zoom in close and tap one of your residents, then 👣 Walk around: you see the town through their eyes, from the sidewalk. On a phone, push the stick in the corner to walk (all the way to run) and drag anywhere else to look around; on a computer, WASD or the arrow keys walk, Shift runs and dragging looks. Buildings, trees, water and the mountains are in your way, but you can wander anywhere else. ✕ Stop walking (or Esc) brings back the town view, right where you stopped.'],
  ['🎄 Holidays', 'From 1 December to 6 January, homes and shops wear strings of colored lights along their roofs, which glow and twinkle after dark, and a sleigh pulled by reindeer visits instead of the UFO: tap 🎁 before it leaves for a present. Settings → Holiday lights can keep them up all year, or turn them off.'],
  ['🏭 Factories', 'From level 12, factories turn goods into products: a Cannery makes 🫙 preserves, a Textile Mill 👕 clothes (level 13), a Furniture Workshop 🛋️ furniture (level 16). A batch takes its goods from storage when it starts; tap the factory when it\'s done to put the products in storage, and the next batch starts by itself. Specialty shops (Deli, Clothing Store, Furniture Store) sell them and earn more per sale. Products share storage with goods.'],
  ['📊 Finances', 'Tap your coins (🪙) for the financial report: income, running costs and profit for the year, profit month by month (tap a month for its numbers), where the money comes from and where it goes, and your top earners. Money invested in buildings, upgrades and land isn\'t a cost: you still have them. The calendar (📅) opens the same year as a tax return.'],
  ['🏪 Shops and roads', 'Shops need a road touching one side, goods on their shelves, and customers: residents living within 8 tiles (with fewer they still sell, at as little as 60%). Homes don\'t need roads, but earn more beside one. To draw roads, drag along the tiles: green ones will be built, white ones are road already, red ones can\'t take it. Drag back to rub out, tap a tile to add or remove it, then ✓ builds them all. While you draw, each connected network shows in its own color and anything cut off shows red. Harvests (and ships) fill town storage; Restock moves goods onto the shelves.'],
  ['🗑️ Removing roads', 'To remove roads, tap one, then 🗑️ Remove: tap more roads or drag along them to pick several (tap again to un-pick), then Remove them all at once.'],
  ['🏖️ Parks, beaches and the slopes', 'Playgrounds, Sports Fields and Central Park make the homes around them nicer, and people love to spend time there. A Public Beach goes on the shore: sunbathers and swimmers come when it\'s dry. The Ski Resort (level 13) is a business: skiers buy lift tickets, ski down and ride the chairlift back up.'],
  ['🎡 Attractions', 'From level 8, the Attractions tab has rides and venues, from Go Karts up to a Roller Coaster (level 15) and the Magic Castle (level 17). Each needs a road beside it and sells tickets with no goods to restock: tap the 🪙 bubble to collect. They make the homes and shops around them nicer and give visitors somewhere to go. You can build one Magic Castle, and it raises all rent and sales in town by 4%.'],
  ['🛢️ Oil Refinery', 'From level 15, in the Industry tab. It stands out in the ocean with water on every side, so it needs no road, and floods, tsunamis and fires leave it alone. Placing one takes you out to sea.'],
  ['🌧️ Weather', 'Every so often a shower rolls in: the sky darkens, people open umbrellas and the beach empties until the sun comes back. Spring has the most showers, summer the fewest, and in winter they fall as snow. It\'s just for looks. Settings → Rain and snow showers turns them off.'],
  ['🚗 Traffic and transport', 'Cars appear as your town grows. Bus Stops (level 7) make nearby homes and shops nicer, and buses run between them. Railway track and a Train Station (level 14) bring visitors by train, and an Airport (level 15) by plane. An Army Base (level 12) makes the town feel safe and adds room for residents: its squad drills, a sentry keeps watch and a helicopter flies. Tap the base and 🎖️ Parade (🪙 300): the squad marches through town and all rent and sales are 10% higher for 3 minutes; then the troops rest for 10. Settings can hide the traffic.'],
  ['🐔 Farm animals', 'A Chicken Coop (level 3), Pig Pen (5), Sheep Meadow (7) and Cow Pasture (9) earn like shops when the 🪙 bubble shows, and each collection also puts 🥚 eggs, 🍄 truffles, 🧶 wool or 🥛 milk in storage. It all counts as farm income on your taxes.'],
  ['🍎 Orchards', 'An Apple Orchard (level 4), Cherry Orchard (8) and Orange Grove (12) are planted once and picked again and again: coins and fruit each time.'],
  ['🍞 Bakehouse, Dairy, Winery', 'Farm workshops turn farm products into something worth more: 🌾 wheat and 🥚 eggs into 🍞 bread, 🥛 milk into 🧀 cheese, 🍇 grapes into 🍷 wine. Wheat and grapes come from harvests. A batch starts by itself when storage has its recipe.'],
  ["🧺 Farmers' Market", "Tap it to sell farm products at their price, or fill its three orders, which pay more plus XP. A 🧺 bubble means an order is ready to deliver. Skip one you don't want: a new one comes in 10 minutes."],
  ['🚜 Tractor Shed', 'From level 8. Its tractor drives out to every ripe or withered field, harvests or clears it, and sows the same crop again (paying the seeds), with no energy used. It works while the game is open.'],
  ['🏆 Ambitions', 'From level 15, Quests → Goals has ten big goals for a grown town: 1,000 people, a million coins earned, 25 things mastered, 90% happiness with 300+ people, and more. Each pays coins and XP once. A Real City, Tycoon and Master of All Trades also give a monument (the Founder\'s Statue, the Grand Arch, the Golden Obelisk) that you can\'t get anywhere else.'],
  ['⭐ Crop mastery', 'Harvest a crop enough times to earn up to three stars (Quests → Goals). Each star makes its harvests 10% bigger and worth 1 more XP. The seed window shows each crop\'s stars.'],
  ['🪨 Paths, hedges and flower beds', 'Draw them as you would a road: drag along the tiles (or tap single ones), then ✓. People stroll along stone paths, so they can link a park to the sidewalks.'],
  ['🌉 Road bridges', 'Draw a road across railway track (or track across a road) and that tile becomes a Road Bridge (🪙 120): the road ramps up and crosses over, and trains run underneath. Remove the bridge and the track stays.'],
  ['🌳 Clearing land', 'New land comes with a few trees, boulders, bushes and stumps, and now and then one springs up on your empty grass. Tap one to clear it (⚡ 1) for coins and XP; trees and stumps sometimes leave 🪵 lumber, boulders 🧱 bricks. They never block you: building on the spot clears it too, for nothing.'],
  ['🌪️ Disasters', 'Now and then a tornado, a lightning storm, a flood or a tsunami strikes. They never destroy anything: a building they hit is damaged (🔧) and stops working until you tap it and pay to repair it. Floods ruin crops. Repairs are a deductible expense. Settings → Natural disasters turns them off.'],
  ['🍂 Seasons', 'The season follows your device\'s calendar (northern seasons: winter is December to February) and shows next to the date. The grass turns through the year, golden in fall, and winter brings snow on the ground and trees, roads plowed, and snow showers. Settings → Season can hold one season all year instead.'],
  ['🌾 Farms', 'Every crop has a best season (🌸 spring, ☀️ summer, 🍂 fall, ❄️ winter): planted then, it\'s ready 20% sooner and gives 25% more, even if the season turns before you pick it. Out of season it grows just the same. Tap an empty plot to plant. Harvest when ripe, before it withers. Quick crops earn more per minute; slow ones can wait overnight.'],
  ['🏘️ Your town', 'Tap 👥 for Town: utilities, population room, location bonuses, running costs and your city rating (and what would raise it).'],
  ['📜 Quests and levels', 'Quests guide you through the game; claim rewards in Quests. Each level unlocks something new, shown in the build menu and Quests → Progress.'],
  ['🏷️ Land', 'From level 8, tap a 🏷️ sign (or a lot on the Map) to buy land next to yours, for coins and materials.'],
  ['🧾 Taxes', 'Tap 🪙 for your books. Taxes follow real US rules: sales tax each quarter, property and income tax on Tax Day after December. Unpaid bills become debt, paid from income first.'],
  ['💾 Saving', 'Your town saves itself in this browser, with a second copy and a backup from each of the last 3 days you played: Settings → Backups → Restore takes you back to one. Clearing site data (or private browsing) deletes them all, so use Settings → Export to keep a copy, and Import to bring it back.'],
  ['📲 Install and play offline', "Once the game has opened, it keeps a copy of itself and plays with no connection. To keep it like an app: on iPhone or iPad, Share → Add to Home Screen; on Android or a computer, the browser's Install option. When a new version arrives, the game asks before updating."],
  ['🛠️ Admin tools', 'Settings → Admin tools adds a 🛠️ button to the top bar: give yourself coins, levels, materials and energy, finish every timer, speed up the calendar, or switch on powers like building anything for free. They change your saved town; switch them off any time.'],
  ['🕐 Time', "Timers use your device's clock, so they keep running while the game is closed. This is a local game with no server: changing the device clock changes the timers too."],
]

export class HelpPanel {
  private sheet: Sheet

  constructor(container: HTMLElement, onReplayTutorial: () => void) {
    this.sheet = new Sheet(container, '❓ Help')
    for (const [title, text] of TOPICS) {
      const d = el('details', 'help-topic')
      d.append(el('summary', '', title), el('p', '', text))
      this.sheet.body.append(d)
    }
    const replay = el('button', 'panel-button secondary', 'Replay the tutorial')
    replay.addEventListener('click', () => {
      this.sheet.close()
      onReplayTutorial()
    })
    this.sheet.setButtons(replay)
  }

  open() {
    this.sheet.open()
  }
}
