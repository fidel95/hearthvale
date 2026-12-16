import type { Player } from '../game/Player'
import { withIcons } from './icons'

// Tiny helpers for building UI with plain DOM calls. Text goes in as text
// (never innerHTML), so it's always shown as text, never run as HTML.

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
  const node = document.createElement(tag)
  node.className = className
  // The coin, goods, energy and star emoji become the game's own icons
  // (icons.ts), to match the top bar. A menu's option can only show plain
  // text, so it keeps the emoji.
  if (tag === 'option') node.textContent = text
  else node.append(withIcons(text))
  return node
}

export function coins(amount: number): string {
  return `🪙 ${Math.round(amount).toLocaleString()}`
}

export function percent(rate: number): string {
  return `${(rate * 100).toFixed(1).replace(/\.0$/, '')}%`
}

// A countdown: "4:05" under an hour, "2h 05m" above.
export function duration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}:${String(s).padStart(2, '0')}`
}

// A length of time in words, for catalogs: "5 min", "8 h".
export function timeSpan(seconds: number): string {
  return seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${Math.round(seconds / 3600)} h`
}

// A length of time in words, to the second, for times that aren't round
// (a crop in season is ready 20% sooner): "48 s", "16 min", "1 h 36 min".
export function exactSpan(seconds: number): string {
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const parts = [h ? `${h} h` : '', m ? `${m} min` : '', s ? `${s} s` : ''].filter((part) => part !== '')
  return parts.join(' ') || '0 s'
}

// Shown when a tap needs energy and there's none left.
export function outOfEnergyMessage(player: Player, now: number): string {
  const next = player.nextEnergyAt(now)
  return `Out of energy ⚡ Next one in ${duration((next ?? now) - now)}`
}
