# Inficraft

An ever-evolving game where coding and playing happen together. Every run continues the same saved progress—bugs are simply world issues to fix in code as the game grows.

Directory structure:

- [`docs/`](./docs/README.md): Continuous documentation (architecture, design decisions, world devlog).
- `src/`: Main source code.
  - `core/`: World state, IndexedDB persistence (auto-save, snapshots, migrations), and fault isolation (world issues).
  - `systems/`: Hot-reloadable game logic and simulation systems.
  - `render/`: PixiJS renderer, camera, layers, and visual effects.
  - `ui/`: HTML/CSS overlay (HUD, World Issues inspector, save/rollback controls).
  - `main.js`: Entry point, game loop, and Vite HMR setup.
- `public/`: Static game assets served from `/` without hashing (spritesheets, tilesets, audio, manifest JSON).
- `index.html`: App entry page (canvas + UI overlay root).
- `package.json`: Dependencies and Vite scripts.

Tech stack:

- PL: TypeScript (ES Modules)
- Engine: PixiJS
- Dev Server / Bundler: Vite (HMR)
- DB: IndexedDB
