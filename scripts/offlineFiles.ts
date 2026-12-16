// Which files of a build the service worker keeps for playing offline
// (serviceWorker.ts): all of them, except the service worker itself, the
// license notes (.txt), hidden files, and share/: the pictures for link
// previews and app stores, which the game itself never shows. (A file of its
// own, with no Node imports, so the game's tests can check it.)
export function keepOffline(file: string): boolean {
  return file !== 'sw.js' && !file.endsWith('.txt') && !file.startsWith('.') && !file.startsWith('share/')
}
