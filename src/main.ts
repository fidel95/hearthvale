// The font: only the file with the letters the game uses (see font.css).
import './font.css'
import './style.css'
import { Game } from './game/Game'
import { SaveVault, indexedDbStore, keepStorageQuietly } from './game/saveVault'
import { clearOfflineCopy, registerServiceWorker } from './serviceWorker'
import { keepPageInPlace } from './viewport'

// If the game can't start, say so (with the error, and ways out) instead of
// leaving a blank page. The saved town is never touched here.
function showCrash(error: unknown) {
  if (document.querySelector('.crash')) return
  const box = document.createElement('div')
  box.className = 'crash'
  const detail = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ''}` : String(error)
  box.innerHTML = `
    <h1>😟 Hearthvale couldn't start</h1>
    <p>Your town is safe: it's saved separately. Try reloading. If that doesn't help, refresh the game's files (your town stays).</p>
    <div class="crash-buttons"><button class="reload">Reload</button><button class="refresh">Refresh the game's files</button></div>
    <details><summary>What went wrong</summary><pre></pre></details>`
  box.querySelector('pre')!.textContent = detail.slice(0, 2000)
  box.querySelector('.reload')!.addEventListener('click', () => location.reload())
  box.querySelector('.refresh')!.addEventListener('click', async () => {
    await clearOfflineCopy()
    location.reload()
  })
  document.body.append(box)
}

// While developing: when the Design Studio (npm run studio) saves a design,
// start the game again so it's in (scripts/studioServer.ts sends the word).
if (import.meta.hot) import.meta.hot.on('hearthvale:designs', () => location.reload())

// Safari on iPhone can shift the page under its address bar: keep it in place (viewport.ts).
keepPageInPlace()

let started = false
window.addEventListener('error', (e) => !started && showCrash(e.error ?? e.message))
window.addEventListener('unhandledrejection', (e) => !started && showCrash(e.reason))

async function start() {
  // Offline play is set up first, before anything waits: the service worker
  // registers when the page's 'load' event comes, and waiting for IndexedDB
  // below could make it miss that. A new version is offered through the
  // game once it's running; before that (or if the game couldn't start) it's
  // simply put to use, so a fixed version can still arrive. (`apply`, not a
  // plain reload: a waiting version only takes over when told to, so a
  // reload alone would just load the old one again.)
  let game: Game | null = null
  registerServiceWorker((apply) => (game ? game.offerUpdate(apply) : apply()))
  // The save's copy and backups in IndexedDB (saveVault.ts). Its newest copy
  // is read before the game starts, so the game can start from it if
  // localStorage's save is missing, unreadable or older. IndexedDB answers in
  // a moment; if it doesn't answer at all, the game starts without it.
  const vault = new SaveVault(indexedDbStore())
  const copy = await vault.latest()
  try {
    const starting = new Game(document.querySelector<HTMLDivElement>('#app')!, vault, copy)
    starting.start()
    game = starting
    started = true
    // Ask the browser not to clear the town when the device is short of
    // space, where asking never shows the player a prompt (saveVault.ts).
    void keepStorageQuietly()
  } catch (err) {
    showCrash(err)
  }
}

void start()
