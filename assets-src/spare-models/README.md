# Spare models

Models from Kenney's City Kit (Suburban) that the game doesn't use yet. They
live here, outside `public/`, so players don't download them: everything in
`public/` is copied into the game and kept by the offline cache on a player's
first visit, used or not (1.5 MB for these).

To use one, copy it into `public/models/suburban/` (where it finds the kit's
shared `Textures/colormap.png`) and point a building at it, for example
`model: suburban('building-type-m')` in `src/game/buildings.ts`. Then run
`npm run compress-models` to shrink it like the rest.

They're CC0, like the rest of the kit: see `suburban/License.txt`.
