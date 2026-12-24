# The Black Box: working notes for Claude

VR escape room and interactive mystery. TypeScript + Three.js (WebXR) + Rapier + Vite. First case: Room 614.

## Session routine
1. Read this file, then `ROADMAP.md` (what is next), `KNOWN_ISSUES.md` and the top of `DEVELOPMENT_LOG.md`.
2. Continue the highest-priority incomplete milestone. "CONTINUE" from the owner means exactly this.
3. Before ending: run the checks below, fix what fails, update the documents, commit, push.

## Rules from the owner
- No fake functionality. Never say something was tested when it was not. No headset performance claims without a measurement on a headset.
- Do not ask about minor technical decisions. Challenge weak design decisions.
- Only assets whose individual licence allows commercial redistribution. Record each in `ASSET_MANIFEST.md` and `THIRD_PARTY_NOTICES.md`.
- No purchases, paid services, untrusted install scripts or user-supplied code execution.
- Everything critical must be testable without a headset. Desktop and VR share one interaction, puzzle, inventory and save path.

## Commands
| | |
|---|---|
| `npm run dev` | Play at http://localhost:5173 |
| `npm test` | Puzzle engine, solver, generator, hints, saves (~20 s) |
| `npm run playtest -- [seed] [--walk] [--shots dir]` | Full desktop playthrough in headless Chromium (~1 min) |
| `npm run xrtest -- [--hands] [--shots dir]` | Full playthrough in an emulated Quest 3 (~40 s) |
| `npm run build:live && npm run smoke` | Release build into `play/`, then checks it |
| `npm run bake` | Re-bake lighting (~2-3 min, needs gcc). Add `-- --quick` for a rough one |

## Traps
- Changing static geometry (`architecture.ts`, `furniture.ts`) makes the bake stale. The game warns and falls back to flat light. Run `npm run bake`.
- `props.ts` objects move, so they are lit by probes and need no bake.
- After changing the game, rebuild `play/`: it is committed because GitHub Pages serves it from `main`.
- Hit tests use matrices refreshed by rendering. A test that skips drawing must call `scene.updateMatrixWorld()`.
- The solver must stay honest: a new puzzle step needs its `requires` and `knows` facts and all three hints.
- `#include <...>` in shader strings must start its own line.
- `tools/pw.mjs` finds the globally installed Playwright. Do not add Playwright to the project.
