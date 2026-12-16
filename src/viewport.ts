// Keeping the game where the screen is, on iPhones.
//
// The game never scrolls: everything sits in #app, fixed to the screen, and
// the page itself has nothing to scroll (style.css). But Safari on iPhone
// can still shift the page by itself: after the keyboard closes, after a
// pop-up, or while its address bar slides about. Then the whole page sits a
// little too high, and the top bar (coins, level, the round buttons) ends up
// hidden under Safari's address bar.
//
// So whenever the browser says the page or the visible part of it moved, we
// put the page back at the top. (scrollTo(0, 0) on a page that's already
// there does nothing, so this costs nothing the rest of the time.)
//
// The test link ?test=viewport also shows a small box of measurements in a
// corner, so a player whose top bar still hides can send a screenshot of
// the numbers.

export function keepPageInPlace() {
  const putBack = () => {
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
  }
  window.addEventListener('scroll', putBack, { passive: true })
  window.visualViewport?.addEventListener('scroll', putBack)
  window.visualViewport?.addEventListener('resize', putBack)
  // The keyboard closing: wait a moment, as Safari moves the page as it goes.
  document.addEventListener('focusout', () => window.setTimeout(putBack, 300))
  window.addEventListener('orientationchange', () => window.setTimeout(putBack, 300))
  putBack()

  if (new URLSearchParams(location.search).get('test')?.split(',').includes('viewport')) showMeasurements()
}

// The ?test=viewport box: where the page, the visible part and the top bar are.
function showMeasurements() {
  const box = document.createElement('pre')
  box.style.cssText =
    'position:fixed;left:8px;top:45%;z-index:9999;margin:0;padding:6px 8px;background:rgba(0,0,0,0.75);color:#fff;font:11px/1.35 monospace;border-radius:6px;pointer-events:none'
  // A probe that reads the safe area Safari reports at the top of the screen.
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top);width:1px;visibility:hidden'
  document.body.append(box, probe)
  const show = () => {
    const vv = window.visualViewport
    const hud = document.querySelector('.hud')?.getBoundingClientRect()
    const app = document.querySelector('#app')?.getBoundingClientRect()
    box.textContent = [
      `inner ${window.innerWidth}×${window.innerHeight}`,
      `scroll ${window.scrollX},${window.scrollY}`,
      vv ? `visual ${Math.round(vv.width)}×${Math.round(vv.height)} at ${Math.round(vv.offsetLeft)},${Math.round(vv.offsetTop)}` : 'visual —',
      `safe top ${probe.getBoundingClientRect().height}`,
      `app top ${app ? Math.round(app.top) : '—'} h ${app ? Math.round(app.height) : '—'}`,
      `hud top ${hud ? Math.round(hud.top) : '—'} h ${hud ? Math.round(hud.height) : '—'}`,
    ].join('\n')
  }
  show()
  window.setInterval(show, 500)
}
