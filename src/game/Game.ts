import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { BuildMenu } from '../ui/BuildMenu'
import { BuildingPanel, canStore } from '../ui/BuildingPanel'
import { CollectionsPanel } from '../ui/CollectionsPanel'
import { Coach } from '../ui/Coach'
import { TipCard } from '../ui/TipCard'
import { CropPicker } from '../ui/CropPicker'
import { InventoryPanel } from '../ui/InventoryPanel'
import { MapPanel } from '../ui/MapPanel'
import { PhotoBar } from '../ui/PhotoBar'
import { WalkControls } from '../ui/WalkControls'
import { WalkMode } from './WalkMode'
import { openDoor } from './doors'
import { warmUpHeights } from './heightMap'
import { HEIGHT } from './characters'
import { neighborsList } from '../ui/NeighborsList'
import { FranchisePanel } from '../ui/FranchisePanel'
import { AdminPanel } from '../ui/AdminPanel'
import { HelpPanel } from '../ui/HelpPanel'
import { SettingsPanel } from '../ui/SettingsPanel'
import { ambienceMix, hourStruck, Sound } from '../ui/sound'
import { QuestsPanel } from '../ui/QuestsPanel'
import { el, outOfEnergyMessage } from '../ui/dom'
import { Modal, Sheet, button } from '../ui/Sheet'
import { CIVIC_UPGRADES } from './Civic'
import { CargoPanel } from '../ui/CargoPanel'
import { DockPanel } from '../ui/DockPanel'
import { MarketPanel } from '../ui/MarketPanel'
import { Hud } from '../ui/Hud'
import { LandPanel } from '../ui/LandPanel'
import { LevelUpPanel } from '../ui/LevelUpPanel'
import { TownPanel } from '../ui/TownPanel'
import { WelcomeBackPanel } from '../ui/WelcomeBackPanel'
import { TaxPanel } from '../ui/TaxPanel'
import { FinancePanel } from '../ui/FinancePanel'
import { NEARBY_COLLECT_LEVEL, collectReach } from './progression'
import { Builder } from './Builder'
import { CameraController, FAR_ZOOM, NORMAL_ZOOM } from './CameraController'
import { sizeOf, type PlacedBuilding } from './City'
import { CityView } from './CityView'
import { ContextMenu } from './ContextMenu'
import { MATERIAL_IDS, materialsText } from './items'
import { finishConstruction, upgradeBuilding, type ProjectResult } from './projects'
import type { Neighbor } from './neighborData'
import { Visit } from './Visit'
import { GRANT, canClaimGrant } from './safetyNet'
import { CROPS_BY_ID, CROP_TYPES, growSecondsOf } from './crops'
import { BUILDING_TYPES, BUILDINGS_BY_ID, OVERPASS_TYPE, isTrack } from './buildings'
import { FEATURE_LEVELS } from './UnlockSystem'
import { MONTH_NAMES } from './GameClock'
import { SEASONS, seasonAt, yearPosition, type Season } from './seasons'
import { QUALITY_LEVELS, QualityGovernor, drawingPixelRatio, scenePixelRatio, withTestOverrides, type QualityLevel } from './quality'
import type { GraphicsChoice } from './settings'
import { GameState } from './GameState'
import { SaveSystem } from './SaveSystem'
import { LOTS_PER_SIDE, footprintCenter, middleOfLots, tileToWorld, worldToTile, type Lot, type Tile } from './grid'
import { IncomeView } from './IncomeView'
import { LandView } from './LandView'
import { TownLights } from './lighting'
import { PostEffects } from './postEffects'
import { SeasonParticles } from './SeasonParticles'
import { TimeOfDay } from './timeOfDay'
import { setNightLife, setWindowGlow } from './windowGlow'
import { setWind } from './wind'
import { setSnowCaps } from './snowCaps'
import { installColorGrade } from './colorGrade'
import { setClockHour, setSeasonOnShow, setStill } from './liveState'
import { WELCOME_BACK_AFTER_MS, awaySummary } from './offline'
import { PeopleView } from './PeopleView'
import { RailView } from './RailView'
import { RoadView } from './RoadView'
import { TrafficView } from './TrafficView'
import { FlightView } from './FlightView'
import { LeisureView } from './LeisureView'
import { ArmyView } from './ArmyView'
import { AnimalView } from './AnimalView'
import { WildlifeView } from './WildlifeView'
import { SkyView, ufoGift } from './SkyView'
import { VIEW_SIZE } from './view'
import { HolidayLights } from './HolidayLights'
import { holidayOn } from './holiday'
import { AmbientView } from './AmbientView'
import { RoadNetworkView } from './RoadNetworkView'
import { EffectsView } from './EffectsView'
import { flyToHud } from '../ui/flyToHud'
import { PARADE } from './Army'
import { repairCost } from './Disasters'
import { canUpgrade } from './construction'
import { COLLECTIONS } from './collections'
import { MountainView } from './MountainView'
import { dayKey } from './daily'
import { DailyPanel } from '../ui/DailyPanel'
import { WeatherView } from './WeatherView'
import { DisasterView } from './DisasterView'
import { EmergencyView } from './EmergencyView'
import { TractorView } from './TractorView'
import { RoadSpace } from './roadSpace'
import { WildsView } from './WildsView'
import { MATERIALS } from './items'
import { WILDS } from './wilds'
import { PortView } from './PortView'
import { HarborView } from './HarborView'
import { ShipView } from './ShipView'
import { AutoSaver, SaveHealth } from './save'
import type { SaveCopy, SaveVault } from './saveVault'
import { PRODUCTS, PRODUCT_IDS } from './products'
import { LotView } from './LotView'
import { UTILITY_INFO } from './utilityRules'
import { barInsets, townBox, type GroundBox } from './viewFit'
import { dataUrlToBlob, deliverPhoto, photoFileName } from './photo'
import { setBuildingSnow } from './snowCover'
import { nextWetness, setRoadWetness } from './wetRoads'

// Admin "max level": the level where the last content unlocks.
const MAX_CONTENT_LEVEL = Math.max(...BUILDING_TYPES.map((t) => t.unlockLevel), ...CROP_TYPES.map((c) => c.unlockLevel), ...Object.values(FEATURE_LEVELS))

// In development, ?speed=60 makes a game month last one second.
function devSpeed(): number {
  return import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('speed')) || 1 : 1
}

// Everything that moves about town (cars, buses, trains, people, planes,
// animals, boats and machines) runs at this share of real time: calmer, and
// easier on the eye. (Game timers, like crops and rent, run at full time.)
const PACE = 0.65

// How many world units of the map fit vertically on screen at zoom 1.
// (VIEW_SIZE, the world units the screen shows top to bottom at zoom 1, is in view.ts.)

// Shown when the browser won't store the save (out of space, or site data
// blocked), and every few minutes while that lasts (SaveHealth in save.ts).
const SAVE_FAILED_MESSAGE = "⚠️ Your browser isn't letting Hearthvale save, so new progress could be lost. Free up some space on this device, or keep a copy: Settings → ⬇️ Export."

// Creates every piece of the game, wires them together and runs the frame loop.
// The pieces don't know about each other beyond what's passed in here, so this
// file is the map of how the game fits together (see docs/ARCHITECTURE.md).
export class Game {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private skyShown = '' // the sky color last given to the page
  // Draws HTML labels (bubbles, pop-ups) at 3D positions, on top of the canvas.
  private labelRenderer = new CSS2DRenderer()
  private scene = new THREE.Scene()
  private camera: THREE.OrthographicCamera
  private controls: CameraController
  // The sun, a soft fill light and the sky's light (lighting.ts).
  private lights = new TownLights(this.scene)
  // Morning, golden hour and night, following the player's clock (timeOfDay.ts).
  private timeOfDay = new TimeOfDay()
  // Steps run on the finished picture (postEffects.ts): the soft shade where
  // things meet, at the best drawing quality, and the miniature look, if it's
  // switched on in Settings. None, most of the time.
  private post: PostEffects | null = null

  // Every game system (GameState.ts), and the save (SaveSystem.ts). The
  // short names below are just for convenience in this file.
  private state = new GameState(devSpeed())
  private saves = new SaveSystem(this.state)
  private city = this.state.city
  private player = this.state.player
  private services = this.state.services
  private docks = this.state.docks
  private cargo = this.state.cargo
  private inventory = this.state.inventory
  private collections = this.state.collections
  private quests = this.state.quests
  private neighbors = this.state.neighbors
  private unlocks = this.state.unlocks
  private placement = this.state.placement
  private settings = this.state.settings
  private tutorial = this.state.tutorial
  private clock = this.state.clock
  private taxes = this.state.taxes
  private visit: Visit | null = null
  private homeView: { target: THREE.Vector3; zoom: number } | null = null // the view before a visit
  // Photo mode (enterPhotoMode): on, its bar, and what a drag did before it (moved buildings).
  private photoMode = false
  // Walking about as a resident (WalkMode.ts): the walk, its controls, and
  // the "Walk around" button over a resident who was just tapped.
  private walk: WalkMode | null = null
  private walkControls!: WalkControls
  private walkOffer: { label: CSS2DObject; timer: number } | null = null
  private photoBar!: PhotoBar
  private grabOutsidePhotoMode: CameraController['grab']

  // Views and UI that react to the state.
  private cityView: CityView
  private peopleView: PeopleView
  private roadView: RoadView
  private railView: RailView
  private trafficView: TrafficView
  // Room on the roads: vehicles wait for what's in front instead of driving through it.
  private roadSpace = new RoadSpace()
  private flightView: FlightView
  private leisureView: LeisureView
  private armyView: ArmyView
  private animalView: AnimalView
  private wildlifeView: WildlifeView
  private skyView: SkyView
  private holidayLights: HolidayLights
  private effects: EffectsView
  private ambientView: AmbientView
  // Petals, falling leaves and fireflies (SeasonParticles.ts).
  private seasonParticles: SeasonParticles
  private roadNetworks: RoadNetworkView
  private builder!: Builder
  private lotView: LotView
  private openBuildMenu?: (tab: string) => void
  private devFrames = 0
  private flights = 0 // fly-to-counter icons started this second (kept few)
  private weather: WeatherView
  private disasterView: DisasterView
  private emergencyView: EmergencyView
  private tractorView: TractorView
  private wildsView: WildsView
  private mountains: MountainView
  private flashEl = document.createElement('div')
  private lastSnow = -1
  // How wet the roads are, 0 (dry) to 1 (soaked).
  private roadWetness = 0
  private shownSeason: Season | null = null // (applySeason)
  private landView: LandView
  private shipView: ShipView
  private portView: PortView
  private harborView: HarborView
  private incomeView: IncomeView
  private contextMenu!: ContextMenu
  private buildingPanel!: BuildingPanel
  private hud: Hud
  private saver: AutoSaver
  private lastFrame = performance.now()
  private lifeTime = 0 // seconds of town life so far, at PACE
  private loaded = false
  private quality = new QualityGovernor()
  private graphics: GraphicsChoice | null = null // the Graphics setting last applied
  private drawing: QualityLevel = QUALITY_LEVELS[0] // the quality being drawn at
  // How many pixels per point the town itself is drawn at (scenePixelRatio,
  // quality.ts): no more than the canvas has, and maybe fewer.
  private sceneRatio = scenePixelRatio(window.devicePixelRatio, 2)

  // vault: the save's copy and backups in IndexedDB (saveVault.ts), and
  // copy: the copy it held when the page opened (main.ts reads it first), for
  // when localStorage's save is missing, unreadable or older.
  constructor(container: HTMLElement, vault: SaveVault | null = null, copy: SaveCopy | null = null) {
    this.container = container

    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(drawingPixelRatio(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    // Soft-edged shadows (how soft is the sun's shadow.radius, lighting.ts),
    // and colors mapped the way a camera would (bright sun without washed-out
    // whites). three.js used to have a separate "PCFSoft" kind; it's gone, and
    // asking for it quietly gave hard edges, so softness is set on the light.
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // Neutral tone mapping, then our color grade: richer colors, more contrast (colorGrade.ts).
    installColorGrade(this.renderer)
    this.renderer.toneMappingExposure = 1.05
    container.appendChild(this.renderer.domElement)
    this.labelRenderer.domElement.className = 'labels'
    // Clipped, not just hidden: a button focused off-screen mustn't scroll every label sideways.
    this.labelRenderer.domElement.style.overflow = 'clip'
    container.appendChild(this.labelRenderer.domElement)

    this.scene.background = new THREE.Color('#b7e0ea')
    // A light haze far away gives the view depth (WeatherView keeps its color matched to the sky).
    this.scene.fog = new THREE.Fog('#b7e0ea', 48, 105)

    // An orthographic camera has no perspective: far things are not smaller.
    // CameraController places it looking down at an angle from a corner,
    // which gives the classic isometric look.
    this.camera = new THREE.OrthographicCamera()
    this.controls = new CameraController(this.camera, this.renderer.domElement)

    // Everything that listens to City must exist before the town is loaded,
    // or it misses the 'added' events.
    const landView = new LandView(this.scene, this.city)
    this.landView = landView
    this.lotView = new LotView(this.scene, this.city)
    this.shipView = new ShipView(this.scene)
    this.portView = new PortView(this.scene, this.city, this.docks)
    this.harborView = new HarborView(this.scene, this.city)
    this.cityView = new CityView(this.scene, this.city)
    // Strings of lights on the roofs in the holidays (HolidayLights.ts).
    this.holidayLights = new HolidayLights(this.renderer, this.scene, this.city, (id) => this.cityView.objectOf(id))
    this.cityView.onModelChanged = (id) => this.holidayLights.modelChanged(id)
    this.peopleView = new PeopleView(this.scene, this.city, this.roadSpace)
    // People coming and going open the front doors (doors.ts).
    this.peopleView.onDoor = (id) => openDoor(this.cityView.objectOf(id))
    this.peopleView.visitors = () => this.state.tourism.report().visitors
    this.roadView = new RoadView(this.scene, this.city)
    this.railView = new RailView(this.scene, this.city)
    this.trafficView = new TrafficView(this.scene, this.city, this.roadSpace)
    this.flightView = new FlightView(this.scene, this.city)
    this.leisureView = new LeisureView(this.scene, this.city)
    this.armyView = new ArmyView(this.scene, this.city, this.state.army)
    this.animalView = new AnimalView(this.scene, this.city)
    this.wildlifeView = new WildlifeView(this.scene, this.city)
    this.skyView = new SkyView(this.scene, this.city, () => this.controls.target, import.meta.env.DEV && new URLSearchParams(location.search).has('ufo'))
    this.effects = new EffectsView(this.scene)
    this.roadNetworks = new RoadNetworkView(this.scene, this.city)
    this.ambientView = new AmbientView(this.scene, this.city, this.cityView, this.effects, () => this.controls.target)
    this.seasonParticles = new SeasonParticles(this.scene, () => this.controls.target)
    this.mountains = new MountainView(this.scene, this.city)
    // (Rain and snow fall round the view, or round you while you walk about.)
    this.weather = new WeatherView(this.scene, () => this.walk?.feet ?? this.controls.target)
    this.disasterView = new DisasterView(this.scene, this.city, this.state.disasters, {
      notice: (message, warn) => this.hud.toast(message, warn ? 'warn' : 'info'),
      flash: () => {
        this.flashEl.classList.remove('flash-on')
        void this.flashEl.offsetWidth // restart the animation
        this.flashEl.classList.add('flash-on')
      },
      thunder: () => this.sound.thunder(),
      siren: () => this.sound.siren(),
      setStorm: (on) => this.weather.setStorm(on),
    })
    // ?fire starts the first fire after a few seconds (development only, for browser checks).
    this.emergencyView = new EmergencyView(this.scene, this.city, this.cityView, this.state.disasters, this.roadSpace, import.meta.env.DEV && new URLSearchParams(location.search).has('fire'))
    this.emergencyView.onNotice = (message, warn) => this.hud.toast(message, warn ? 'warn' : 'info')
    this.emergencyView.onSiren = () => this.sound.siren()
    this.emergencyView.onPutOut = () => {
      this.player.grantXp(5)
      this.hud.toast('🧯 You put out the fire! +5 XP')
    }
    this.tractorView = new TractorView(this.scene, this.city, this.roadSpace)
    this.tractorView.onTend = (plot) => {
      if (this.city.production.tend(plot.id, Date.now())) this.effects.dust(footprintCenter(plot.tile, sizeOf(plot)).setY(0.05), sizeOf(plot))
    }
    this.wildsView = new WildsView(this.scene, this.state.wilds)
    this.flashEl.className = 'flash'
    container.append(this.flashEl)
    const builder = new Builder(this.scene, this.city, this.player, this.docks, this.cityView, this.controls, this.renderer.domElement)
    this.builder = builder
    this.incomeView = new IncomeView(this.scene, this.city, this.cityView, this.services, this.docks, (b) => builder.tap(b))
    builder.onHoverBuilding = (b) => this.incomeView.setHovered(b)

    const taxPanel = new TaxPanel(container, this.city, this.taxes, this.clock)
    // The tax books, from the 📅 date or the financial report. Opening them is
    // the taxes lesson's first step (tutorial.ts).
    const openTaxes = () => {
      taxPanel.open()
      this.tutorial.complete('taxes-books')
    }
    const financePanel = new FinancePanel(container, this.state.finances, this.clock)
    financePanel.onOpenTaxes = () => {
      Sheet.closeCurrent()
      openTaxes()
    }
    const townPanel = new TownPanel(container, this.city, this.services)
    townPanel.onBuild = (tab) => this.openBuildMenu?.(tab)
    townPanel.tourism = () => this.state.tourism.report()
    const help = new HelpPanel(container, () => this.tutorial.replay())
    // A building chosen from the menu: placed where "Build here" was tapped, if it was.
    let buildHere: Tile | null = null
    const buildMenu = new BuildMenu(container, this.city, this.player, this.placement, this.unlocks, (type) =>
      buildHere ? builder.startBuildAt(type, buildHere) : builder.setMode({ kind: 'build', type }),
    )
    buildMenu.onClosed = () => (buildHere = null)
    this.openBuildMenu = (tab) => {
      Sheet.closeCurrent()
      buildMenu.open(tab)
    }
    builder.onBuildHere = (tile) => {
      buildMenu.open()
      buildHere = tile
    }
    const notice = (message: string) => this.hud.toast(message)
    const inventoryPanel = new InventoryPanel(container, this.city, this.inventory, (b) => builder.setMode({ kind: 'restore', building: b }), notice)
    const collectionsPanel = new CollectionsPanel(container, this.collections, this.inventory)
    const questsPanel = new QuestsPanel(container, this.quests, this.player, this.state.townEvents, this.state.goals)
    const landPanelForMap = (lot: Lot) => this.landPanel?.open(lot)
    const franchisePanel = new FranchisePanel(container, this.city, this.neighbors, (m) => this.hud.toast(m))
    const mapPanel: MapPanel = new MapPanel(
      container,
      this.city,
      () => worldToTile(this.controls.target) ?? { x: 30, z: 30 },
      (tile) => this.controls.centerOn(tileToWorld(tile)),
      landPanelForMap,
      () =>
        neighborsList(this.neighbors, {
          visit: (n) => {
            mapPanel.close()
            this.startVisit(container, builder, n)
          },
          claimGift: (n) => {
            const g = this.neighbors.gift(n, Date.now())
            if (this.neighbors.claimGift(n, Date.now())) this.hud.toast(`🎁 ${n.name} sent ${g.amount} ${g.material}. Gifts aren't taxable income.`)
          },
          fulfill: (n) => {
            const thanks = this.neighbors.fulfill(n, Date.now())
            if (thanks) this.hud.toast(`${n.avatar} ${n.name} thanks you with a gift of 🪙 ${thanks}!`)
          },
          openFranchise: (n) => franchisePanel.open(n),
          collectFranchise: (n) => {
            const takings = this.neighbors.collectFranchise(n, Date.now())
            if (takings) this.hud.toast(`🏪 Your ${this.neighbors.franchise(n)!.name} in ${n.town} took 🪙 ${takings.toLocaleString()} today.`)
          },
        }),
      () => this.enterPhotoMode(builder),
    )
    this.neighbors.onChange(() => mapPanel.refresh())
    this.hud = new Hud(container, builder, this.city, this.player, this.services, {
      onOpenBuild: () => {
        builder.setMode({ kind: 'select' })
        buildMenu.open()
      },
      onOpenQuests: () => {
        questsPanel.open()
        this.tutorial.complete('quests')
      },
      onOpenInventory: () => inventoryPanel.open(),
      onOpenCollections: () => collectionsPanel.open(),
      onOpenMap: () => mapPanel.open(),
      onOpenTaxes: openTaxes,
      onOpenFinances: () => financePanel.open(),
      onOpenTown: () => townPanel.open(),
      onOpenSettings: () => this.settingsPanel.open(),
      onOpenHelp: () => help.open(),
      // 🏠 "Back to my town": while visiting a neighbor that means going home,
      // like the visit bar's Go home; in your own town it brings the view back.
      onRecenter: () => (this.visit ? this.endVisit() : this.recenter()),
      onRotate: () => this.controls.rotate(1),
      onOpenAdmin: () => this.adminPanel(container).open(),
      onRemoveRoads: () => this.removePickedRoads(),
    })
    this.setUpSelection(container, builder)
    new Coach(container, this.tutorial)
    new TipCard(container, this.state.tips, this.settings, this.tutorial)
    this.controls.onMove = () => this.tutorial.complete('camera')
    this.hud.onGoHome = () => this.endVisit()
    // The tile grid shows while building (or always, if that's turned on).
    const showGrid = () => landView.setGridVisible(this.settings.values.alwaysGrid || this.builder.mode.kind !== 'select', this.builder.mode.kind !== 'select')
    this.builder.onModeChange(showGrid)
    // Apply settings now and whenever they change.
    this.settings.onChange((s) => {
      this.sound.setVolume(s.soundVolume)
      this.sound.setMusic(s.music)
      this.sound.setAmbienceOn(s.townSounds)
      showGrid()
      landView.calmSea = s.reduceMotion
      this.peopleView.setVisible(s.showPeople)
      this.trafficView.setVisible(s.showTraffic)
      this.emergencyView.setVisible(s.showTraffic)
      this.flightView.setVisible(s.showTraffic)
      this.leisureView.setVisible(s.showPeople)
      this.armyView.setVisible(s.showTraffic)
      this.animalView.setVisible(s.showPeople)
      this.wildlifeView.setVisible(s.showPeople)
      this.effects.enabled = this.ambientView.enabled = this.seasonParticles.enabled = this.skyView.enabled = this.controls.inertia = !s.reduceMotion
      document.documentElement.style.setProperty('--ui-scale', String(s.uiScale))
      this.weather.enabled = s.weather
      this.applySeason() // weather and snow, the grass and the date chip (Settings → Season)
      this.timeOfDay.choice = s.timeOfDay
      this.disasterView.enabled = s.disasters
      this.emergencyView.enabled = s.disasters
      this.weather.showDrops = !s.reduceMotion
      builder.confirmPurchases = s.confirmPurchases
      // Graphics: start Auto afresh from the top, or hold the quality the player chose.
      if (s.graphics !== this.graphics) {
        this.graphics = s.graphics
        this.quality = new QualityGovernor()
        this.applyQuality(s.graphics === 'low' ? QUALITY_LEVELS[QUALITY_LEVELS.length - 1] : QUALITY_LEVELS[0])
      }
      // The miniature look: switched on or off.
      this.updatePost()
      document.body.classList.toggle('reduce-motion', s.reduceMotion)
      this.cityView.popIn = this.loaded && !s.reduceMotion
      this.hud.setInstant(s.reduceMotion) // numbers change at once instead of rolling
      this.holidayLights.still = s.reduceMotion // the lights glow, but don't twinkle
      if (this.walk) this.walk.still = s.reduceMotion // no head bob
      setStill(s.reduceMotion) // ducks and fountains hold still, clocks don't tick, no lighthouse beam
      // Admin tools (only while they're switched on).
      const admin = s.admin.enabled ? s.admin : null
      this.hud.setAdminVisible(s.admin.enabled)
      this.placement.freeBuild = admin?.freeBuild ?? false
      this.clock.speed = devSpeed() !== 1 ? devSpeed() : (admin?.calendarSpeed ?? 1)
    })
    window.setInterval(() => this.applyPowers(), 500)
    // The calendar's season changes at midnight, and the grass turns a little
    // each day: a look every half a minute is plenty.
    window.setInterval(() => this.applySeason(), 30_000)
    // Idle factories start a batch as soon as there are goods for one, and the market posts new orders.
    window.setInterval(() => {
      this.city.production.runFactories(Date.now())
      this.state.market.refresh(Date.now())
      this.state.wilds.update(Date.now())
    }, 1000)
    this.setUpJuice()

    // Rain: umbrellas up, the beach empties, and a word about it.
    this.weather.onChange = (raining) => {
      const snow = this.weather.snow
      this.peopleView.setRaining(raining && !snow)
      this.leisureView.raining = raining || snow
      if (snow) this.hud.toast(raining ? '❄️ It\'s snowing hard!' : '❄️ The snow is easing off.', 'info')
      else this.hud.toast(raining ? '🌧️ It\'s starting to rain. Umbrellas out!' : '☀️ The rain has stopped.', 'info')
    }
    this.showTaxEvents(taxPanel)
    const cropPicker = new CropPicker(container, this.city, this.player, (message) => this.hud.toast(message))
    cropPicker.season = () => this.state.season()
    cropPicker.mastery = (crop) => this.state.goals.cropMastery(crop.id)
    builder.onPlantRequest = (plot) => cropPicker.open(plot)
    this.showPlayerEvents(new LevelUpPanel(container))
    this.showCollectionEvents()
    this.services.onChange((event) => {
      if (event.kind !== 'shortage') return
      const names = event.utilities.map((u) => `${UTILITY_INFO[u].icon} ${UTILITY_INFO[u].name.toLowerCase()}`)
      this.hud.toast(`Not enough ${names.join(', ')}: income drops. Tap Town to see what to build.`, 'warn')
    })
    const landPanel = new LandPanel(container, this.city, this.player, this.inventory, this.quests, (message) => this.hud.toast(message))
    this.landPanel = landPanel
    landView.onLotClick = (lot) => landPanel.open(lot)
    builder.onLotRequest = (lot) => landPanel.open(lot)
    this.showQuestEvents()
    const dockPanel = new DockPanel(container, this.city, this.docks, (message) => this.hud.toast(message))
    builder.onDockRequest = (dock) => dockPanel.open(dock)
    const cargoPanel = new CargoPanel(container, this.city, this.cargo, (message) => this.hud.toast(message))
    builder.cargo = this.cargo
    this.incomeView.cargo = this.cargo
    builder.onAirportRequest = (airport) => cargoPanel.open(airport)
    const marketPanel = new MarketPanel(container, this.city, this.state.market, (message) => this.hud.toast(message))
    builder.onMarketRequest = () => marketPanel.open()
    // Trees, rocks and bushes on your land: a tap clears one.
    builder.wildAt = (tile) => !!this.state.wilds.at(tile)
    this.city.onChange((e) => {
      if (e.kind === 'land' && e.bought && this.loaded) this.hud.toast('🌳 New land! Tap its trees, rocks and bushes to clear them for coins and XP (and sometimes lumber or bricks).')
    })
    builder.onWildTap = (tile) => {
      const now = Date.now()
      if (!this.player.hasEnergy(now)) return this.hud.toast(outOfEnergyMessage(this.player, now), 'warn')
      const cleared = this.state.wilds.clear(tile, now)
      if (cleared?.material) this.hud.toast(`${WILDS[cleared.wild.kind].icon} Cleared! It left ${MATERIALS[cleared.material].icon} 1 ${MATERIALS[cleared.material].name.toLowerCase()}`)
    }
    this.incomeView.marketReady = () => this.state.market.anyDeliverable()

    // Every save goes to localStorage and to the copy in IndexedDB (vault).
    this.saver = new AutoSaver(() => this.saves.toSave(), vault)
    // If the browser stops letting the game save, say so (SaveHealth decides
    // when), instead of letting the player build a town that won't be there.
    const saveHealth = new SaveHealth()
    this.saver.onResult = (ok) => {
      const news = saveHealth.report(ok, Date.now())
      if (news === 'warn') this.hud.toast(SAVE_FAILED_MESSAGE, 'warn', 9000)
      if (news === 'recovered') this.hud.toast('💾 Saving works again: your town is saved.')
    }
    this.settingsPanel = new SettingsPanel(container, this.settings, this.saver, vault, (message, kind) => this.hud.toast(message, kind), () => this.drawing.name)
    // The newer of localStorage's save and IndexedDB's copy (or a new town).
    const { savedAt: leftAt, problem } = this.saves.restoreOrStart(copy)
    // So the vault knows which copies are this town's older saves (fine to
    // write over) and which it must keep (saveVault.ts).
    vault?.startedFromSave(leftAt)
    this.state.townEvents.refresh()
    // In development, ?focus=x,z,zoom points the camera at a tile (for browser checks).
    const focus = import.meta.env.DEV ? new URLSearchParams(location.search).get('focus')?.split(',').map(Number) : undefined
    if (focus && focus.length >= 2) {
      this.controls.centerOn(tileToWorld({ x: focus[0], z: focus[1] }))
      if (focus[2]) this.controls.zoomTo(focus[2])
    } else {
      // The town opens close up, near enough to see its people and details,
      // looking at the middle of its buildings (not counting the roads, which
      // can run far out).
      const box = townBox([...this.city.all()].filter((b) => b.type.category !== 'road' && b.type.category !== 'rail'))
      if (box) this.controls.centerOn(new THREE.Vector3((box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2))
      this.controls.zoomTo(NORMAL_ZOOM)
    }
    // From now on new buildings spring into place (unless motion is reduced).
    this.loaded = true
    // Development only: a handle for browser checks (e.g. counting overlapping walkers).
    if (import.meta.env.DEV) Object.assign(window, { hearthvale: this })
    this.cityView.popIn = !this.settings.values.reduceMotion
    this.wildsView.animate = !this.settings.values.reduceMotion
    this.loadProblem = problem
    this.setUpSounds(builder)
    if (this.loadProblem) {
      const notice = new Modal(container)
      notice.body.append(el('p', '', this.loadProblem))
      notice.show('💾 About your save', button('OK', () => notice.close()))
    }
    if (this.city.movedForRiver.length > 0) {
      const notice = new Modal(container)
      const names = [...new Set(this.city.movedForRiver)].join(', ')
      notice.body.append(el('p', '', `A river now runs down through the Highlands, from the mountains to the sea. It flows where your ${names} stood, so we've put ${this.city.movedForRiver.length === 1 ? 'it' : 'them'} in your Inventory, finished, ready to place again. Roads can cross the river as bridges.`))
      notice.show('🏞️ A new river', button('OK', () => notice.close()))
    }
    this.setUpSafetyNet(container)
    this.setUpWelcomeBack(container, builder, leftAt)
    this.setUpPhotoMode(container, builder)
    this.walkControls = new WalkControls(container, () => this.endWalk())
    this.setUpDaily(container, builder)
    // Save shortly after anything changes.
    this.saves.watch(() => this.saver.requestSave())

    window.addEventListener('resize', () => this.resize())
    this.resize()
  }

  // A new version of the game has downloaded (main.ts). Ask before switching,
  // saving first so nothing is lost.
  offerUpdate(apply: () => void) {
    const modal = new Modal(this.container)
    modal.body.append(el('p', '', 'A new version of Hearthvale is ready. Your town is saved and will be right where you left it.'))
    modal.show(
      '✨ Update ready',
      button('Update now', async () => {
        if (await this.saver.saveNow()) return apply()
        // The browser wouldn't store the save, and updating reloads the page:
        // anything since the last good save would be lost. Say so, and let the player choose.
        modal.body.replaceChildren(el('p', '', "Hearthvale couldn't save your town just now, so updating could lose your latest progress. You can keep a copy first: Settings → ⬇️ Export."))
        modal.show('⚠️ Not saved', button('Update anyway', apply), button('Later', () => modal.close(), 'panel-button secondary'))
      }),
      button('Later', () => modal.close(), 'panel-button secondary'),
    )
  }

  start() {
    this.renderer.setAnimationLoop(() => this.tick())
    // A few seconds in, get measuring ready for walking about and the
    // holiday lights (heightMap.ts), so it never freezes the game later.
    window.setTimeout(() => void warmUpHeights(this.renderer), 4000)
  }

  // Runs once per frame.
  private tick() {
    const frameTime = performance.now()
    const dt = frameTime - this.lastFrame
    this.lastFrame = frameTime
    // Auto graphics: the governor lowers (or raises) the quality to keep frames smooth.
    const quality = this.settings.values.graphics === 'auto' ? this.quality.frame(dt) : null
    if (quality) this.applyQuality(quality)

    for (const month of this.clock.advance(dt)) {
      // Utility bills first, so December's land on this year's return.
      this.services.endOfMonth()
      this.state.tourism.endOfMonth()
      this.taxes.endOfMonth(month)
    }
    // The time of day (timeOfDay.ts): the light and the sky, and windows and
    // street lamps lighting up in the evening. Rain clouds dim the light too.
    this.timeOfDay.update(Math.min(dt, 100) / 1000)
    const look = this.timeOfDay.look
    this.lights.setLook(look, this.weather.dimming, this.weather.snowCover)
    this.weather.clearSky.copy(look.background)
    // Things drawn without light (rain, foam, smoke) are tinted to match.
    this.weather.tint.copy(look.unlit)
    this.landView.unlitTint.copy(look.unlit)
    this.effects.unlitTint.copy(look.unlit)
    setWindowGlow(look.glow)
    // Life in the windows at night (TVs, bedtime) and the breeze in the yards'
    // trees and awnings. Reduce motion holds both still.
    const still = this.settings.values.reduceMotion
    const lifeSeconds = still ? 0 : (frameTime / 1000) % 3600
    setNightLife(this.timeOfDay.hour, lifeSeconds)
    setWind(lifeSeconds, still ? 0 : this.weather.isRaining ? 1.8 : 1)
    setClockHour(this.timeOfDay.hour) // the Clock Tower shows the hour the sky does (liveParts.ts)
    this.roadView.setGlow(look.glow)
    this.holidayLights.setGlow(look.glow)
    this.trafficView.setGlow(look.glow)
    this.visit?.setLook(look)
    // The sun keeps to the viewer's left, wherever the camera has moved or turned.
    // (Walking, the sun's shadows follow you about instead.)
    this.lights.aim(this.walk?.feet ?? this.controls.target, this.controls.viewYaw)

    const now = Date.now()
    // A frame's step, capped so a tab coming back from the background
    // doesn't teleport everyone; and the same step for things moving about town.
    const step = Math.min(dt, 100) / 1000
    const life = step * PACE
    this.lifeTime += life
    // Walking about: move, then look through your eyes (WalkMode.ts).
    this.walk?.update(step)
    const eyes = this.walk?.camera ?? this.camera
    this.cityView.update(now, this.lifeTime)
    this.holidayLights.update(step)
    this.contextMenu.update(now)
    this.buildingPanel.update(now)
    this.roadView.update()
    this.railView.update()
    this.trafficView.update(life)
    this.flightView.update(life)
    this.leisureView.update(life, eyes)
    this.armyView.update(life, eyes)
    this.animalView.update(life)
    this.wildlifeView.update(life, eyes)
    this.effects.update(Math.min(dt, 100) / 1000)
    // Road networks: while drawing or removing roads, or when switched on.
    const mode = this.builder.mode
    const roading = (mode.kind === 'build' && mode.type.category === 'road') || mode.kind === 'removeRoads'
    this.roadNetworks.setShown(roading || this.settings.values.roadOverlay)
    this.roadNetworks.update()
    this.ambientView.update(life)
    this.seasonParticles.update(step, this.state.season(), this.timeOfDay.look.glow)
    this.skyView.update(life)
    if (this.effects.enabled) this.landView.sway(frameTime / 1000)
    this.weather.update(Math.min(dt, 100) / 1000)
    this.disasterView.raining = this.weather.isRaining && !this.weather.snow
    // Roads soak up the rain and dry slowly after (wetRoads.ts).
    this.roadWetness = nextWetness(this.roadWetness, this.weather.isRaining && !this.weather.snow, Math.min(dt, 100) / 1000)
    // The page fades the top of the town into the sky (style.css, .hud::before),
    // so it needs the sky's color, which changes with the time and weather.
    if (this.scene.background instanceof THREE.Color) {
      const sky = this.scene.background.getHexString()
      if (sky !== this.skyShown) document.documentElement.style.setProperty('--sky', `#${(this.skyShown = sky)}`)
    }
    if (this.scene.background instanceof THREE.Color)
      setRoadWetness(this.roadWetness, this.scene.background, this.effects.enabled && this.weather.isRaining && !this.weather.snow ? 1 : 0, (frameTime / 1000) % 1000) // (kept small: big numbers lose precision on the graphics card)
    this.roadView.setWet(this.roadWetness)
    this.trafficView.setWet(this.roadWetness)
    this.landView.setWet(this.roadWetness)
    this.disasterView.update(Math.min(dt, 100) / 1000)
    this.emergencyView.update(life)
    this.tractorView.update(life)
    this.wildsView.update(Math.min(dt, 100) / 1000)
    // Snow settling or melting: update the land, trees and hills as it changes.
    if (Math.abs(this.weather.snowCover - this.lastSnow) > 0.02 || (this.weather.snowCover !== this.lastSnow && (this.weather.snowCover === 0 || this.weather.snowCover === 1))) {
      this.lastSnow = this.weather.snowCover
      this.landView.setSnow(this.weather.snowCover)
      this.wildsView.setSnow(this.weather.snowCover)
      this.mountains.setSnow(this.weather.snowCover)
      setBuildingSnow(this.weather.snowCover)
      setSnowCaps(this.weather.snowCover) // thick snow on the roofs, with drips (snowCaps.ts)
    }
    this.sound.setRain(this.weather.snow ? 0 : this.weather.intensity) // snow falls quietly
    this.townSounds(look.glow)
    this.controls.update(Math.min(dt, 100) / 1000)
    // (Mountains turn see-through when they'd hide the town from above; not when walking.)
    if (!this.walk) this.mountains.update(this.camera, this.controls.target, Math.min(dt, 100) / 1000)
    // Development only: what's on the graphics card, for leak-hunting browser tests.
    if (import.meta.env.DEV && (this.devFrames = (this.devFrames + 1) % 60) === 0) {
      const { geometries, textures } = this.renderer.info.memory
      document.body.dataset.geometries = String(geometries)
      document.body.dataset.textures = String(textures)
      // The last frame's draw calls and triangles (for the phone-performance check).
      document.body.dataset.drawCalls = String(this.renderer.info.render.calls)
      document.body.dataset.triangles = String(this.renderer.info.render.triangles)
      // What's falling (rain, snow or nothing), for the seasons check.
      document.body.dataset.falling = this.weather.falling
    }
    const seconds = frameTime / 1000
    this.lotView.update()
    this.landView.update(seconds)
    if (!this.walk) this.landView.setGridZoom(this.camera.zoom)
    this.shipView.update(life, this.lifeTime)
    // (The port's ships and crane keep to the docks' own timetable, and the
    // harbor's boats to the fishing piers' catch and the ferry's timetable.)
    this.portView.update(life, seconds, now)
    this.harborView.update(seconds, now)
    this.peopleView.update(life, eyes)
    this.incomeView.update(now)
    this.hud.update(this.clock, now)
    // Visiting a neighbor: draw their town instead (yours carries on underneath).
    if (this.visit) {
      this.visit.update(life, seconds, now, this.lifeTime, this.camera)
      this.visit.render(this.renderer, this.camera, this.draw)
      return
    }
    // Walking: drawn straight through your eyes. (The post-processing, the
    // soft shade and the miniature blur, is made for the view from above.)
    if (this.walk) {
      this.renderer.render(this.scene, this.walk.camera)
      return
    }
    this.draw(this.scene, this.camera)
    // Zoomed out, the labels shrink (.labels.far in style.css). Setting a class
    // the element already has (or lacks) changes nothing, so this costs next to
    // nothing on the frames when the zoom stays on the same side.
    this.labelRenderer.domElement.classList.toggle('far', this.camera.zoom < FAR_ZOOM)
    this.labelRenderer.render(this.scene, this.camera)
  }

  // Returns when the player last left (the save's time), or null for a new town.
  // Show what happened while you were away: when the game opens after a
  // while, and when you come back to a tab that's been hidden for a while.
  private setUpWelcomeBack(container: HTMLElement, builder: Builder, leftAt: number | null) {
    const panel = new WelcomeBackPanel(container, () => {
      const result = builder.collectAll()
      let message = `Collected ${result.actions} for 🪙 ${result.coins}`
      if (result.outOfEnergy) message = result.actions === 0 ? 'Out of energy ⚡' : `${message}. Out of energy for the rest ⚡`
      this.hud.toast(message, result.outOfEnergy ? 'warn' : 'info')
    })
    const welcome = (since: number) => {
      const now = Date.now()
      if (now - since >= WELCOME_BACK_AFTER_MS) panel.show(awaySummary(this.city, this.player, this.docks, since, now, this.cargo))
    }
    if (leftAt !== null) welcome(leftAt)
    let hiddenAt: number | null = null
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt !== null) welcome(hiddenAt)
    })
  }

  // The daily gift: offered once a day, after the tutorial's first chapter,
  // at a quiet moment (no window open, not in the middle of building).
  // Closed without collecting, it's offered again next time the game opens
  // (or tomorrow). A lesson's card doesn't hold it back: one left waiting
  // (say, for a Fishing Pier you're saving up for) could otherwise do so for days.
  private setUpDaily(container: HTMLElement, builder: Builder) {
    const daily = this.state.daily
    const panel = new DailyPanel(container, daily, () => this.player.level)
    panel.onClaimed = (gift) => {
      this.sound.play('gift')
      this.hud.toast(`🎁 Daily gift: +${gift.coins.toLocaleString()} coins, +${gift.xp} XP${gift.energy ? `, +${gift.energy} energy` : ''}`)
    }
    let offered: string | null = null
    const offer = () => {
      const now = new Date()
      const busy = panel.isOpen || builder.mode.kind !== 'select' || this.tutorial.inFirstChapter || container.querySelector('.overlay:not([hidden]), .sheet:not([hidden])')
      if (busy || !daily.due(now) || offered === dayKey(now)) return
      offered = dayKey(now)
      panel.show()
    }
    window.setInterval(offer, 2000)
  }

  // Selecting a building: its context menu on the map, the details sheet,
  // and the actions both offer.
  private setUpSelection(container: HTMLElement, builder: Builder) {
    const confirmRemove = new Modal(container)
    // Ask before tearing down one building, or a set of road tiles.
    const confirmRemoval = (list: PlacedBuilding[], onDone?: () => void) => {
      if (list.length === 0) return
      const roads = list.every((b) => isTrack(b.type))
      const what = list.length === 1 ? `this ${list[0].type.name}` : `these ${list.length} tiles`
      // Removing roads can cut shops off: say which, before it happens.
      const cut = roads ? this.city.cutOffBy(...list) : []
      confirmRemove.body.replaceChildren(
        el('p', '', `Tear down ${what}? You get nothing back for ${list.length === 1 ? 'it' : 'them'}.`),
        ...(cut.length
          ? [el('p', 'warning', `🚧 ${cut.map((c) => c.type.name).join(', ')} would be cut off, and stop working until reconnected.`)]
          : []),
        el('p', 'muted', "No tax deduction either: in the US, a demolished building's leftover cost is added to the land's value instead (IRC §280B)."),
      )
      confirmRemove.show(
        list.length === 1 ? `🗑️ Remove ${list[0].type.name}?` : `🗑️ Remove ${list.length} tiles?`,
        button('Keep', () => confirmRemove.close(), 'panel-button secondary'),
        button('Remove', () => {
          confirmRemove.close()
          for (const b of list) {
            this.city.remove(b.id)
            // A road bridge goes, but the track under it stays.
            if (b.type.id === OVERPASS_TYPE.id) this.city.place(BUILDINGS_BY_ID.get('rail')!, b.tile, { free: true, basis: 0 })
          }
          onDone?.()
        }, 'panel-button danger'),
      )
    }
    this.removePickedRoads = () => confirmRemoval(builder.pickedRoads(), () => builder.setMode({ kind: 'select' }))
    // Roads and track: open the picker with this one picked, so several can go at once.
    const remove = (b: PlacedBuilding) => {
      if (isTrack(b.type)) builder.setMode({ kind: 'removeRoads', picked: new Set([b.id]) })
      else confirmRemoval([b])
    }
    const move = (b: PlacedBuilding) => {
      Sheet.closeCurrent()
      builder.setMode({ kind: 'move', carrying: b })
    }
    const store = (b: PlacedBuilding) => {
      Sheet.closeCurrent()
      if (this.city.store(b.id)) this.hud.toast(`${b.type.name} is in your Inventory. Place it again any time, free.`)
    }
    // Explain why a finish or upgrade didn't happen.
    const explain = (r: ProjectResult, what: string) => {
      if (r.ok) return
      if (r.reason === 'materials') this.hud.toast(`${what} needs ${materialsText(r.missing)} more. Buy them in Details.`, 'warn')
      if (r.reason === 'coins') this.hud.toast(`Not enough coins to ${what.toLowerCase()}`, 'warn')
      if (r.reason === 'level') this.hud.toast(`Reach a higher level to ${what.toLowerCase()}`, 'warn')
      if (r.reason === 'damaged') this.hud.toast(`Repair it first (tap it), then ${what.toLowerCase()}`, 'warn')
      if (r.reason === 'room') this.hud.toast('No room for more residents: build a Park, Fire Station or School first', 'warn')
    }
    const finish = (b: PlacedBuilding) => {
      const result = finishConstruction(this.city, this.inventory, b, Date.now())
      explain(result, `Finishing the ${b.type.name}`)
      if (!result.ok && result.reason === 'materials') this.buildingPanel.open(b)
    }
    builder.onFinishRequest = finish
    builder.placement = this.placement
    this.docks.speedBonus = () => this.services.shipSpeedBonus()
    this.cargo.speedBonus = () => this.services.shipSpeedBonus()
    this.buildingPanel = new BuildingPanel(
      container,
      {
        city: this.city,
        services: this.services,
        taxes: this.taxes,
        docks: this.docks,
        cargo: this.cargo,
        civic: this.state.civic,
        inventory: this.inventory,
        player: this.player,
        describe: (b, now) => this.incomeView.describe(b, now),
      },
      {
        collect: (b) => builder.tap(b),
        restock: (b) => {
          if (this.city.production.restock(b.id) === 0) this.hud.toast('Nothing to restock: storage is empty or the shelves are full')
        },
        buyCivic: (id) => {
          if (!this.state.civic.buy(id)) return
          const u = CIVIC_UPGRADES.find((x) => x.id === id)!
          this.sound.play('civic')
          this.hud.toast(`🏛️ ${u.name}: ${u.describe(this.state.civic.effect(id))}`)
          this.buildingPanel.refresh()
        },
        upgrade: (b) => explain(upgradeBuilding(this.city, this.inventory, this.player, b, (n) => this.services.roomFor(n)), 'Upgrade'),
        buyMaterials: (m) => {
          if (!this.inventory.buy(m)) this.hud.toast('Not enough coins for those materials', 'warn')
        },
        move,
        store,
        remove,
      },
    )
    this.contextMenu = new ContextMenu(this.scene, this.cityView, this.incomeView, [
      { icon: 'ℹ️', label: 'Details', run: (b) => this.buildingPanel.open(b) },
      { icon: '✋', label: 'Move', run: move },
      { icon: '🔧', label: 'Repair', run: (b) => this.repair(b), when: (b) => b.damaged },
      { icon: '🎖️', label: 'Parade', run: () => this.holdParade(), when: (b) => b.type.id === 'army-base' && this.city.isBuilt(b) },
      { icon: '🔄', label: 'Turn', run: (b) => builder.turnPlaced(b), when: (b) => !isTrack(b.type) },
      { icon: '🎒', label: 'Store', run: store, when: (b) => canStore(b, this.city, this.docks, this.cargo) },
      { icon: '🗑️', label: 'Remove', run: remove },
    ])
    builder.onSelect = (b) => {
      this.contextMenu.show(b)
      if (b) this.tutorial.complete('select')
    }
    // A tap on the map while a sheet is open just closes the sheet.
    builder.allowDrag = () => !this.visit
    builder.onRepairRequest = (b) => this.repair(b)
    builder.pickAt = (x, y) => {
      const ray = this.controls.rayAt(x, y)
      const hits = [this.cityView.hit(ray), this.portView.hit(ray), this.harborView.hit(ray)].filter((h) => h !== null)
      const nearest = hits.sort((a, b) => a.distance - b.distance)[0]
      return nearest ? (this.city.get(nearest.id) ?? null) : null
    }
    builder.interceptClick = (x, y) => {
      if (this.photoMode) return true // framing a photo: taps don't collect or select
      if (this.walk) return true // (the walk's controls take every touch anyway)
      this.clearWalkOffer()
      if (Sheet.closeCurrent()) return true
      if (!this.visit && this.offerWalk(x, y)) return true
      if (!this.visit) return false
      this.visit.click(x, y)
      return true
    }
  }

  private settingsPanel!: SettingsPanel
  private loadProblem: string | null = null
  private sound = new Sound()

  private landPanel: LandPanel | null = null

  // The town's own sounds (sound.ts), every frame: the mix of sea, wind,
  // birds and crickets for the hour, season and weather, and the Clock
  // Tower's chime on the hour, if there's one built. (glow: the windows'
  // light, 0 by day to 1 at night.)
  private lastHour = Number.NaN
  private townSounds(glow: number) {
    this.sound.setAmbience(
      ambienceMix({ daylight: 1 - glow, season: this.state.season(), snowCover: this.weather.snowCover, raining: this.weather.isRaining && !this.weather.snow }),
    )
    const hour = this.timeOfDay.hour
    const struck = hourStruck(this.lastHour, hour)
    this.lastHour = hour
    if (struck !== null && [...this.city.all()].some((b) => b.type.id === 'clock-tower' && this.city.isBuilt(b))) this.sound.chime(struck)
  }

  // Sounds for what happens in the game, and a soft click for buttons.
  private setUpSounds(builder: Builder) {
    this.city.onChange((e) => {
      if (e.kind === 'collected' || e.kind === 'made') this.sound.play('collect')
      if (e.kind === 'harvested' || e.kind === 'wildCleared') this.sound.play('harvest')
      if (e.kind === 'added' && e.paid > 0) this.sound.play('place')
      if (e.kind === 'finished' || e.kind === 'upgraded') this.sound.play('place')
      if (e.kind === 'goodsIn') this.sound.play('ship')
      if (e.kind === 'removed' || e.kind === 'stored') this.sound.play('poof')
      if (e.kind === 'planted' && !e.auto) this.sound.play('pat') // (not the tractor's, all day long)
    })
    this.player.onChange((e) => e.kind === 'levelUp' && this.sound.play('levelup'))
    // The UFO's visitors leave a gift for whoever taps their ship.
    // In the holidays a sleigh comes instead (holiday.ts), with the same gift.
    this.skyView.onUfoTapped = (visitor) => {
      const gift = ufoGift(this.player.level)
      const sleigh = visitor === 'sleigh'
      this.city.economy.award(gift.coins, sleigh ? 'A present from the sleigh' : 'A gift from the UFO')
      this.player.grantXp(gift.xp)
      this.sound.play(sleigh ? 'fanfare' : 'ufo')
      this.hud.toast(sleigh ? `🎁 The sleigh left a present: +${gift.coins} coins, +${gift.xp} XP!` : `🛸 The visitors left a gift: +${gift.coins} coins, +${gift.xp} XP!`)
    }
    const notice = builder.onNotice
    builder.onNotice = (message) => {
      notice?.(message)
      this.sound.play('error') // builder notices explain why something didn't happen
    }
    document.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) this.sound.play('click')
    })
  }

  // 🏠: show your whole town, zoomed out as far as it takes (but never closer
  // than the normal zoom). A town with nothing built yet gets the middle of its land.
  private recenter() {
    const box = townBox(this.city.all())
    if (box) this.fitTown(box)
    else this.controls.reset(middleOfLots([...this.city.ownedLots()].map(({ lot }) => lot)))
  }

  // Fit a town in the part of the screen the bars leave free: the top bar,
  // the toolbar or visit bar, and the coach's card when it's showing (hidden
  // ones measure 0 × 0 and take no room).
  private fitTown(box: GroundBox) {
    const bars = [...this.container.querySelectorAll('.topbar, .toolbar, .visit-bar, .coach')].map((e) => e.getBoundingClientRect())
    this.controls.fit(box, barInsets(this.container.getBoundingClientRect(), bars))
  }

  private admin: AdminPanel | null = null
  private removePickedRoads: () => void = () => {}

  private adminPanel(container: HTMLElement): AdminPanel {
    this.admin ??= new AdminPanel(container, this.settings, {
      level: () => this.player.level,
      setLevel: (level) => this.player.setLevel(level),
      maxLevel: MAX_CONTENT_LEVEL,
      coins: (amount) => this.city.economy.adjust(Math.max(amount, -this.city.coins)),
      clearDebt: () => this.city.economy.adjust(this.city.debt),
      materials: (each) => {
        for (const id of MATERIAL_IDS) this.inventory.add(id, each)
      },
      goods: (amount) => this.city.economy.addGoods(amount, 0),
      fillStorage: () => this.city.economy.addGoods(this.city.economy.room(), 0),
      products: (each) => {
        for (const id of PRODUCT_IDS) this.city.economy.changeProduct(id, each)
      },
      collections: () => {
        for (const c of COLLECTIONS) for (const item of c.items) this.inventory.add(item.id, 1)
      },
      energy: () => this.fillEnergy(),
      allLand: () => this.buyAllLand(),
      finishTimers: () => this.finishTimers(),
      repairAll: () => {
        let repaired = 0
        for (const b of this.city.all()) {
          if (!b.damaged) continue
          this.city.economy.adjust(repairCost(b), { payDebt: false })
          if (this.state.disasters.repair(b.id)) repaired++
        }
        return repaired
      },
      upgradeAll: () => {
        let upgrades = 0
        for (const b of [...this.city.all()]) while (this.city.isBuilt(b) && canUpgrade(b.type, b.level) && this.city.production.upgrade(b.id, 0)) upgrades++
        return upgrades
      },
      unlockEverything: () => {
        this.player.setLevel(MAX_CONTENT_LEVEL)
        this.buyAllLand()
        this.city.economy.adjust(1_000_000)
        for (const id of MATERIAL_IDS) this.inventory.add(id, 200)
        this.city.economy.addGoods(this.city.economy.room(), 0)
        this.fillEnergy()
      },
      notice: (message) => this.hud.toast(message),
      toggleRain: () => this.weather.toggle(),
      // Hold the next season (spring, summer, fall, winter, spring...), to see each one.
      nextSeason: () => this.settings.set('season', SEASONS[(SEASONS.indexOf(this.state.season()) + 1) % SEASONS.length]),
      disaster: (kind) => this.disasterView.trigger(kind),
      nextMonth: () => {
        for (const month of this.clock.skipMonth()) {
          this.services.endOfMonth()
          this.state.tourism.endOfMonth()
          this.taxes.endOfMonth(month)
        }
      },
    })
    return this.admin
  }

  // ---- Feedback that makes actions feel good: dust and sparkles when a
  // building lands, a bounce and coins flying to the counter when you
  // collect, fireworks for a new level. (EffectsView and flyToHud.)

  private setUpJuice() {
    const center = (b: PlacedBuilding) => footprintCenter(b.tile, sizeOf(b))
    const top = (b: PlacedBuilding) => center(b).setY(this.cityView.topOf(b.id))
    window.setInterval(() => (this.flights = 0), 1000)
    const fly = (b: PlacedBuilding, icon: string, kind: 'coins' | 'xp' | 'goods', count: number) => flyFrom(top(b), icon, kind, count)
    const flyFrom = (at: THREE.Vector3, icon: string, kind: 'coins' | 'xp' | 'goods', count: number) => {
      const chip = this.hud.chip(kind)
      // No icons (Reduce motion, or plenty flying already): the counter
      // changes and bumps by itself (Hud.update).
      if (!this.effects.enabled || this.flights >= 8) return
      this.flights++
      // The counter keeps its old number while the icons fly, and rolls to
      // the new one as they land (Hud.hold, rollingNumber.ts).
      this.hud.hold(kind)
      flyToHud(this.toScreen(at), icon, chip, count, () => this.hud.release(kind))
    }
    this.city.onChange((e) => {
      if (!this.loaded) return
      switch (e.kind) {
        case 'added':
          if (isTrack(e.building.type)) break
          this.effects.dust(center(e.building).setY(0.05), sizeOf(e.building))
          if (!e.building.construction) this.effects.sparkle(top(e.building), 10)
          break
        case 'moved':
        case 'restored':
        // Removed or put away: a puff of dust as it shrinks away (CityView.leave).
        case 'removed':
        case 'stored':
          if (!isTrack(e.building.type)) this.effects.dust(center(e.building).setY(0.05), sizeOf(e.building))
          break
        case 'finished':
        case 'upgraded':
          this.effects.sparkle(top(e.building), 18)
          this.effects.confetti(top(e.building).add(new THREE.Vector3(0, 0.4, 0)))
          break
        case 'repaired':
          this.effects.sparkle(top(e.building), 12)
          break
        case 'collected':
          this.cityView.bounce(e.building.id)
          if (e.amount > 0) fly(e.building, '🪙', 'coins', Math.min(4, 1 + Math.floor(e.amount / 25)))
          if (e.produce) fly(e.building, PRODUCTS[e.produce.product].icon, 'goods', Math.min(3, e.produce.units))
          break
        case 'harvested':
          if (e.amount > 0) fly(e.building, '🪙', 'coins', 3)
          if (e.goods > 0) fly(e.building, '📦', 'goods', 2)
          if (e.produce) fly(e.building, PRODUCTS[e.produce.product].icon, 'goods', 2)
          break
        case 'made':
          this.cityView.bounce(e.building.id)
          fly(e.building, PRODUCTS[e.product].icon, 'goods', 3)
          break
        case 'wildCleared': {
          const at = tileToWorld(e.tile)
          this.effects.dust(at.clone().setY(0.05), { x: 1, z: 1 })
          this.effects.sparkle(at.clone().setY(0.5), 8)
          flyFrom(at.clone().setY(0.6), '🪙', 'coins', 2)
          flyFrom(at.clone().setY(0.6), '⭐', 'xp', 1)
          break
        }
      }
    })
    this.player.onChange((e) => {
      if (e.kind === 'xp' && e.building && this.loaded) fly(e.building, '⭐', 'xp', 1)
      if (e.kind === 'levelUp' && this.effects.enabled) {
        // Fireworks over the town, one after another.
        for (let i = 0; i < 6; i++) {
          window.setTimeout(() => {
            const at = this.controls.target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, 5 + Math.random() * 2.5, (Math.random() - 0.5) * 10))
            this.effects.firework(at)
          }, i * 380)
        }
      }
    })
  }

  // Where a point in the world is on the screen (for HTML effects).
  private toScreen(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera)
    const r = this.renderer.domElement.getBoundingClientRect()
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
  }

  // Repair a building a disaster damaged (Disasters.ts has the rules).
  private repair(b: PlacedBuilding) {
    const cost = repairCost(b)
    if (this.state.disasters.repair(b.id)) this.hud.toast(`🔧 ${b.type.name} repaired for 🪙 ${cost}. Repairs are a deductible expense.`)
    else this.hud.toast(`Repairing the ${b.type.name} costs 🪙 ${cost}.`, 'warn')
  }

  // The Army Base's Parade button (Army.ts has the rules).
  private holdParade() {
    const result = this.state.army.holdParade(Date.now())
    if (result.ok) {
      this.hud.toast(`🎖️ Parade! The squad marches through town: +${PARADE.bonus * 100}% to all rent and sales for ${PARADE.durationMs / 60_000} minutes.`)
      return
    }
    const message =
      result.reason === 'no-base'
        ? 'The squad needs a working Army Base (repaired, with a road out) to parade.'
        : result.reason === 'coins'
          ? `A parade costs 🪙 ${PARADE.cost}.`
          : `The troops are resting. Next parade in ${Math.ceil((result.waitMs ?? 0) / 60_000)} min.`
    this.hud.toast(message, 'warn')
  }

  // Make everything that's waiting ready now: construction, income, crops, ships.
  private finishTimers() {
    const now = Date.now()
    let changed = false
    for (const b of this.city.all()) {
      if (b.construction && b.construction.endsAt > now) (b.construction.endsAt = now), (changed = true)
      if (b.type.income && b.readyAt > now) (b.readyAt = now), (changed = true)
      const crop = b.crop && CROPS_BY_ID.get(b.crop.cropId)
      const grow = b.crop && crop ? growSecondsOf(b.crop, crop) * 1000 : 0 // (shorter if planted in season)
      if (b.crop && crop && b.crop.plantedAt > now - grow) (b.crop.plantedAt = now - grow), (changed = true)
    }
    for (const s of this.docks.all()) if (s.arrivesAt > now) (s.arrivesAt = now), (changed = true)
    if (this.cargo.landAll(now)) changed = true
    if (changed) this.saver.requestSave()
  }

  private fillEnergy() {
    const missing = this.player.maxEnergy - this.player.energy(Date.now())
    if (missing > 0) this.player.grantEnergy(missing)
  }

  // Admin: every lot that can be bought, each paid for with coins given just before (so it's free).
  private buyAllLand(): number {
    let bought = 0
    for (let more = true; more; ) {
      more = false
      for (let x = 0; x < LOTS_PER_SIDE; x++) {
        for (let z = 0; z < LOTS_PER_SIDE; z++) {
          if (!this.city.canBuyLot({ x, z })) continue
          this.city.economy.adjust(this.city.nextLotPrice, { payDebt: false })
          if (this.city.buyLot({ x, z })) (bought++, (more = true))
        }
      }
    }
    return bought
  }

  // Admin powers that work continuously (checked twice a second).
  // The season (seasons.ts): the calendar's, or the one Settings holds. It
  // sets the showers (snow in winter), the grass's tint and the date chip;
  // crops ask GameState for it when they're planted. Cheap: each part only
  // does anything when its season or tint actually changes.
  private applySeason() {
    const choice = this.settings.values.season
    const now = Date.now()
    const season = seasonAt(choice, now)
    this.weather.setSeason(season)
    setSeasonOnShow(season) // pumpkins, snowmen and tulips on the doorsteps (streetLife.ts)
    this.landView.setSeason(yearPosition(choice, now))
    this.hud.setSeason(season, choice === 'calendar')
    // The holidays (holiday.ts): lights on the roofs, and a sleigh in the sky instead of the UFO.
    const holidays = holidayOn(this.settings.values.holidayLights, now)
    this.holidayLights.setOn(holidays)
    this.skyView.holidays = holidays
    if (season === this.shownSeason) return
    this.shownSeason = season
    // Umbrellas are for rain, not snow; snow empties the beach as rain does.
    this.peopleView.setRaining(this.weather.isRaining && !this.weather.snow)
    this.leisureView.raining = this.weather.isRaining || this.weather.snow
  }

  private applyPowers() {
    const admin = this.settings.values.admin
    if (!admin.enabled) return
    if (admin.infiniteEnergy) this.fillEnergy()
    if (admin.instantTimers) this.finishTimers()
    if (admin.infiniteCoins && this.city.coins < 1_000_000) this.city.economy.adjust(1_000_000 - this.city.coins)
  }

  private startVisit(container: HTMLElement, builder: Builder, n: Neighbor) {
    if (this.walk) this.endWalk()
    if (this.visit) this.endVisit()
    builder.setMode({ kind: 'select' })
    builder.select(null)
    this.homeView = this.controls.view
    this.visit = new Visit(container, n, this.neighbors, this.controls, this.lights.sun.castShadow ? this.lights.sun.shadow.mapSize.x : 0)
    this.visit.resize(this.container.clientWidth, this.container.clientHeight)
    this.labelRenderer.domElement.hidden = true
    const showBar = () => this.visit && this.hud.setVisit({ ...n, helpsLeft: this.neighbors.helpsLeft(n, Date.now()) })
    this.visit.onChange = showBar
    this.visit.onNotice = (m) => this.hud.toast(m)
    showBar()
    // Arrive with their whole town and its 🤝 bubbles in view. (The visit bar
    // is showing by now, so the fit leaves room for it.)
    const box = this.visit.townBox()
    if (box) this.fitTown(box)
    else this.controls.centerOn(this.visit.middle())
    this.hud.toast(`${n.avatar} ${n.name}: “${n.greeting}”`)
  }

  private endVisit() {
    this.visit?.dispose()
    this.visit = null
    this.labelRenderer.domElement.hidden = false
    if (this.homeView) this.controls.restore(this.homeView) // where you were, at the zoom you had
    this.hud.setVisit(null)
  }

  // ---- Walking about (WalkMode.ts)

  // A tap on a resident offers to walk about as them: a button over their
  // head. Only when zoomed in far enough that people are big enough to tap
  // on purpose (zoomed out, a tap near someone is meant for the building
  // behind them). True if the tap went to a resident.
  private offerWalk(clientX: number, clientY: number): boolean {
    const screen = this.renderer.domElement.getBoundingClientRect()
    // How tall a person stands on screen, in pixels, at this zoom.
    const personPixels = (HEIGHT * this.camera.zoom * screen.height) / VIEW_SIZE
    if (personPixels < 9) return false
    const resident = this.peopleView.residentAt(clientX, clientY, this.camera, screen, Math.max(16, personPixels * 0.9))
    if (!resident) return false
    const button = el('button', 'panel-button walk-offer', '👣 Walk around')
    button.addEventListener('click', (e) => {
      e.stopPropagation()
      this.startWalk(resident)
    })
    // They stop and wait, so the button holds still under your finger.
    this.peopleView.hold(resident, 6)
    // In a holder that lifts it clear of their head (the button's own
    // `translate` is for looking pressed).
    const holder = el('div', 'walk-offer-holder')
    holder.append(button)
    const label = new CSS2DObject(holder)
    label.position.set(0, HEIGHT * 1.1, 0)
    resident.add(label)
    // It goes by itself after a few seconds, or with the next tap.
    this.walkOffer = { label, timer: window.setTimeout(() => this.clearWalkOffer(), 6000) }
    return true
  }

  private clearWalkOffer() {
    if (!this.walkOffer) return
    window.clearTimeout(this.walkOffer.timer)
    this.walkOffer.label.element.remove()
    this.walkOffer.label.removeFromParent()
    this.walkOffer = null
  }

  // Become this resident and walk about where they stood, facing their way.
  private startWalk(resident: THREE.Object3D) {
    this.clearWalkOffer()
    if (this.walk || this.photoMode || this.visit) return
    const at = resident.position.clone()
    const facing = resident.rotation.y
    if (!this.peopleView.take(resident)) return // they'd gone home just then
    Sheet.closeCurrent()
    this.builder.setMode({ kind: 'select' })
    this.builder.select(null)
    this.walk = new WalkMode(this.renderer, this.scene, this.city, this.state.wilds, (id) => this.cityView.objectOf(id), at, facing, this.roadSpace)
    this.walk.still = this.settings.values.reduceMotion
    this.walk.resize(this.container.clientWidth, this.container.clientHeight)
    this.container.classList.add('walk-mode')
    this.labelRenderer.domElement.hidden = true
    this.walkControls.show(this.walk.input)
  }

  // Back to the town view, looking at where you stopped.
  private endWalk() {
    if (!this.walk) return
    this.controls.centerOn(this.walk.feet)
    this.walk.dispose()
    this.walk = null
    this.walkControls.hide()
    this.container.classList.remove('walk-mode')
    this.labelRenderer.domElement.hidden = false
  }

  // Photo mode: the town alone on screen, to take a picture of it. The bars,
  // bubbles and labels go (the .photo-mode rules in style.css, and the labels
  // layer here); dragging, pinching and turning still move the view, but taps
  // on the map do nothing and a drag never picks up a building, so framing a
  // shot can't collect or move anything by accident. The Map's 📷 button or
  // the P key starts it; Done, Esc or P again ends it. Not during a visit.
  private setUpPhotoMode(container: HTMLElement, builder: Builder) {
    this.photoBar = new PhotoBar(container, {
      onTurn: () => this.controls.rotate(1),
      onShoot: () => this.takePhoto(),
      onDone: () => this.exitPhotoMode(),
    })
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      // Ctrl+P / Cmd+P is the browser's Print, not photo mode. And a held-down
      // key repeats: without this, holding P would flick photo mode on and off.
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (e.key === 'Escape' && this.photoMode) this.exitPhotoMode()
      else if (e.key === 'p' || e.key === 'P') {
        if (this.photoMode) this.exitPhotoMode()
        else this.enterPhotoMode(builder)
      }
    })
  }

  private enterPhotoMode(builder: Builder) {
    if (this.photoMode || this.visit || this.walk) return
    this.photoMode = true
    Sheet.closeCurrent()
    builder.setMode({ kind: 'select' }) // no building half-placed in the shot
    builder.select(null)
    this.grabOutsidePhotoMode = this.controls.grab
    this.controls.grab = undefined // a drag always pans
    this.container.classList.add('photo-mode')
    this.labelRenderer.domElement.hidden = true
    this.photoBar.show()
  }

  private exitPhotoMode() {
    if (!this.photoMode) return
    this.photoMode = false
    this.controls.grab = this.grabOutsidePhotoMode
    this.container.classList.remove('photo-mode')
    this.labelRenderer.domElement.hidden = false
    this.photoBar.hide()
  }

  // Take the photo. The town is drawn once more (at the screen's full
  // sharpness, if the quality governor had lowered it) and the picture read
  // straight back: a canvas's picture is wiped once the browser has shown it,
  // so it has to be read in the same moment it's drawn. Then it goes to the
  // share sheet on a phone, or Downloads on a computer (photo.ts).
  private takePhoto() {
    const ratio = this.renderer.getPixelRatio()
    const scene = this.sceneRatio
    const sharp = Math.max(ratio, Math.min(window.devicePixelRatio, 2))
    // (The photo's town drawn as sharp as its picture, too.)
    if (sharp !== ratio || scene !== sharp) {
      this.renderer.setPixelRatio(sharp)
      this.sceneRatio = sharp
      this.resize()
    }
    this.draw(this.scene, this.camera)
    const picture = this.renderer.domElement.toDataURL('image/png')
    if (sharp !== ratio || scene !== sharp) {
      this.renderer.setPixelRatio(ratio)
      this.sceneRatio = scene
      this.resize()
      this.draw(this.scene, this.camera) // so the screen isn't blank until the next frame
    }
    const name = photoFileName(new Date())
    this.photoBar.flash(this.settings.values.reduceMotion)
    void deliverPhoto(dataUrlToBlob(picture), name).then((how) => {
      if (how === 'downloaded') this.hud.toast(`📷 Saved ${name} to your downloads.`)
    })
  }

  // The safety net (safetyNet.ts): if the town has nothing that earns and
  // can't afford anything that would, offer the county grant.
  private setUpSafetyNet(container: HTMLElement) {
    const modal = new Modal(container)
    let offered = false
    const check = () => {
      const now = Date.now()
      if (!canClaimGrant(this.city, this.state.safetyNet.lastGrantAt, now)) {
        offered = false
        return
      }
      if (offered) return
      offered = true
      modal.body.replaceChildren(
        el('p', '', `Your town has nothing left that earns coins, and not enough to build something that would. The county offers a ${GRANT}-coin grant to get you going again.`),
        el('p', 'muted', 'Grants to a business are taxable income, so it will show on your return like other prizes.'),
      )
      modal.show(
        '🤝 A helping hand',
        button(`Accept 🪙 ${GRANT}`, () => {
          modal.close()
          this.state.safetyNet.lastGrantAt = Date.now()
          this.city.economy.award(GRANT, 'County grant', { payDebt: false })
        }),
      )
    }
    // After the event that caused it has finished, so the town is in its final state.
    this.city.onChange((e) => {
      if (e.kind === 'coins' || e.kind === 'removed' || e.kind === 'stored') queueMicrotask(check)
    })
    check()
  }

  private showQuestEvents() {
    const events = this.state.townEvents
    const badge = () => {
      this.hud.setBadge('Quests', this.quests.readyCount() + events.readyCount())
      this.hud.setQuests(
        this.quests.activeQuests().map((q) => ({ giver: q.giver ?? '🧑', title: q.title, share: this.quests.share(q), ready: this.quests.isDone(q) })),
      )
    }
    events.onChange((e) => {
      if (e.kind === 'goalDone') this.hud.toast(`🎉 ${e.where}: “${e.label}” done! Claim it in Quests → Events.`)
      if (e.kind === 'prize') this.hud.toast(`🏆 You won the ${e.name}! It's in your Inventory, ready to place.`)
      badge()
    })
    // A new festival or week can start while you play (the first check is
    // after the town loads, in start()).
    window.setInterval(() => events.refresh(), 60_000)
    this.quests.onChange((e) => {
      if (e.kind === 'questDone') {
        this.sound.play('fanfare')
        this.hud.toast(`📜 Quest complete: ${e.quest.title}! Claim your reward in Quests.`)
      }
      if (e.kind === 'achievement') this.hud.toast(`${e.achievement.icon} Achievement: ${e.achievement.name} ${'★'.repeat(e.tier)}`)
      badge()
    })
    this.state.goals.onChange((e) => {
      if (e.kind === 'mastery') this.hud.toast(`${e.mastery.icon || '🏅'} ${e.mastery.name} mastery ${'★'.repeat(e.stars)} · +${e.coins} coins, +${e.xp} XP`)
      if (e.kind === 'milestone') {
        this.hud.toast(`${e.milestone.icon} ${e.milestone.label} ${e.goal.toLocaleString()}! +${e.coins} coins, +${e.xp} XP`)
        if (e.title) this.hud.toast(`🏘️ Your town is now a ${e.title}!`)
      }
      if (e.kind === 'ambition') {
        this.hud.toast(`${e.ambition.icon} Ambition reached: ${e.ambition.name}! +${e.ambition.coins.toLocaleString()} coins, +${e.ambition.xp} XP`)
        if (e.trophy) this.hud.toast(`🏆 The ${e.trophy} is in your Inventory, ready to place.`)
      }
    })
    badge()
  }

  private showCollectionEvents() {
    this.collections.onChange((e) => {
      if (e.kind === 'found') {
        const building = 'building' in e.event ? e.event.building : null
        if (building) this.incomeView.popup(building, `${e.item.icon} ${e.item.name} found!`, 'note')
        else this.hud.toast(`${e.item.icon} Found a ${e.item.name} for your collections!`)
      }
      if (e.kind === 'completed') this.hud.toast(`🏆 ${e.collection.name} complete! Reward collected.`)
    })
  }

  private showPlayerEvents(levelUpPanel: LevelUpPanel) {
    this.player.onChange((event) => {
      if (event.kind === 'xp' && event.building) this.incomeView.popup(event.building, `+${event.amount} ⭐`, 'xp')
      if (event.kind === 'levelUp') {
        levelUpPanel.show(event)
        const reach = collectReach(event.level)
        if (reach > collectReach(event.level - 1))
          this.hud.toast(reach === collectReach(NEARBY_COLLECT_LEVEL) ? '🧺 New: collecting from one building now collects everything ready around it too!' : `🧺 Collecting now reaches ${reach} tiles around`)
      }
    })
  }

  // Turn tax events into pop-ups, messages and the Tax Day report.
  private showTaxEvents(taxPanel: TaxPanel) {
    this.taxes.onChange((event) => {
      switch (event.kind) {
        case 'salesTax':
          this.incomeView.popup(event.building, `+${event.amount} sales tax (held)`, 'note')
          break
        case 'remitted': {
          const lastMonth = MONTH_NAMES[event.quarter * 3 - 1]
          this.hud.toast(`Quarter ${event.quarter} sales tax of 🪙 ${event.amount} sent to the state (end of ${lastMonth})`)
          break
        }
        case 'penalty':
          this.hud.toast(`Late tax penalty: 🪙 ${event.amount}`, 'warn')
          break
        case 'taxDay':
          taxPanel.showTaxDay(event.taxReturn)
          break
      }
    })
  }

  // Change the drawing quality (quality.ts decides when, or the Graphics setting).
  private applyQuality(chosen: QualityLevel) {
    // A test link (?test=…, quality.ts) can change one thing about it.
    const level = withTestOverrides(chosen, location.search)
    if (level !== chosen) showTestLabel(location.search)
    this.drawing = level
    this.renderer.setPixelRatio(drawingPixelRatio(window.devicePixelRatio, level.maxPixelRatio))
    this.sceneRatio = scenePixelRatio(window.devicePixelRatio, level.maxPixelRatio)
    this.lights.setShadows(level.shadowMapSize)
    this.visit?.lights.setShadows(level.shadowMapSize)
    this.updatePost()
    this.resize()
    if (import.meta.env.DEV) console.info(`Drawing quality: ${level.name}`)
  }

  // Make, change or free the steps run on the finished picture, to match the
  // drawing quality (the shade where things meet, or drawing the town smaller
  // than the canvas) and Settings (the miniature look). They're made afresh when that changes, which is rare.
  private updatePost() {
    const want = { occlusion: this.drawing.ambientOcclusion, stretch: this.sceneRatio < this.renderer.getPixelRatio(), tiltShift: this.settings.values.tiltShift }
    const have = this.post?.options
    if (have && have.occlusion === want.occlusion && have.stretch === want.stretch && have.tiltShift === want.tiltShift) return
    this.post?.dispose()
    this.post = want.occlusion || want.stretch || want.tiltShift ? new PostEffects(this.renderer, want) : null
    this.post?.setSize(this.container.clientWidth, this.container.clientHeight, this.sceneRatio)
  }

  // Draw a scene: straight to the screen, or through the post-processing if any is on.
  private draw = (scene: THREE.Scene, camera: THREE.Camera) => {
    if (this.post) this.post.render(scene, camera)
    else this.renderer.render(scene, camera)
  }

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const aspect = w / h
    this.camera.left = (-VIEW_SIZE * aspect) / 2
    this.camera.right = (VIEW_SIZE * aspect) / 2
    this.camera.top = VIEW_SIZE / 2
    this.camera.bottom = -VIEW_SIZE / 2
    this.camera.near = -100
    this.camera.far = 200
    this.camera.updateProjectionMatrix()
    // Turning a phone sideways changes how far out the view may zoom
    // (CameraController.minZoom), so keep the zoom inside the new limits.
    this.controls.keepZoomInLimits()
    this.renderer.setSize(w, h)
    this.post?.setSize(w, h, this.sceneRatio)
    this.labelRenderer.setSize(w, h)
    this.visit?.resize(w, h)
    this.walk?.resize(w, h)
  }
}

// While a test link (quality.ts withTestOverrides) is in use, a small label in
// the corner says so, so a screenshot shows which test it was.
function showTestLabel(search: string) {
  let label = document.querySelector<HTMLElement>('.test-label')
  if (!label) {
    label = document.createElement('div')
    label.className = 'test-label'
    Object.assign(label.style, { position: 'fixed', left: '50%', top: 'calc(env(safe-area-inset-top) + 4px)', transform: 'translateX(-50%)', zIndex: '9999', background: '#fff', color: '#000', font: '600 13px system-ui', padding: '2px 8px', borderRadius: '6px', pointerEvents: 'none' })
    document.body.append(label)
  }
  label.textContent = `Test: ${new URLSearchParams(search).get('test')}`
}
