import { defineConfig } from 'vitest/config'
import { serviceWorker } from './scripts/serviceWorker.ts'
import { studioServer } from './scripts/studioServer.ts'

export default defineConfig({
  // Relative paths, so the built game works from any address: a domain's
  // root, a GitHub Pages project folder, or a file server on your own machine.
  base: './',
  // studioServer: the Design Studio's save and open (npm run studio), only
  // while developing; the Studio page (studio.html) isn't part of the build.
  plugins: [serviceWorker(), studioServer()],
  build: {
    // three.js gets a file of its own: it's most of the download and rarely
    // changes, so after an update players only fetch the game's own code.
    rolldownOptions: {
      output: {
        manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : undefined),
      },
    },
    // three.js alone is about 500 kB minified, over the default 500 kB warning.
    chunkSizeWarningLimit: 900,
  },
  test: {
    // Unit tests cover the game rules (City, Taxes, tax math), which don't
    // need a browser, so they run in plain Node.
    environment: 'node',
    // Vitest hands tests every .css file as an empty text unless it's listed
    // here. The game's own are, so tests can read them: font.test.ts checks
    // the font and every character the styles show, offlinePlay.test.ts
    // that no style loads anything from another site.
    // The font package's stylesheet too: font.test.ts reads its character lists.
    css: { include: [/\/src\/.*\.css/, /gabarito\/index\.css/] },
  },
})
