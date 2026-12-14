# Designs

Buildings and decorations made in the Design Studio (`npm run studio`). Each
`.json` file here is one design: its lot size, what the game does with it
(a new decoration, a new look for a building, or nothing yet) and its parts.

The game reads every file in this folder when it starts (`src/game/designs.ts`),
so saving a design in the Studio puts it in the game. To take one out of the
game, open it in the Studio and set "In the game" to "Not yet", or delete it.
