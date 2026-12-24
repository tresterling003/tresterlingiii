# Pocket Life: working notes for Claude

Read this first each session, then `ROADMAP.md` and the top of `DEVELOPMENT_LOG.md`. "CONTINUE" means resume the highest-priority unfinished milestone.

## Rules that hold the project together
- `src/sim/` is the only source of truth. It must never import Three.js, the DOM, or anything from `view/`, `input/`, `ui/`.
- Every player change goes through `World.execute(command)`. Desktop, headset and life mode share those commands.
- The view reads entities and listens for changes. It never writes to them.
- Entities are plain JSON with ids that are never reused. Anything not saved must be derivable (see `refreshGround`).
- Randomness inside the simulation uses `world.rng`, never `Math.random()`. Time advances only in whole ticks.
- Any change to saved data means: raise `SAVE_VERSION`, add a `MIGRATIONS` step, add a test.
- God mode and life mode must use the same entities. Never build a second copy of the island.

- Life mode (`src/life/`) holds only passing state such as an open conversation or a shift in progress. Lasting changes are `{ do: 'live', action }` commands in `src/sim/player.ts`. Money moves only through `pay()`.

## Commands
`npm run dev`, `npm test`, `npm run bench`, `npm run build:live` (writes `play/index.html`), then `npm run smoke` and `npm run smoke:xr`.
Run the two smoke suites one after the other: they are software-rendered and starve each other. Screenshots: `node scripts/shot.mjs <dir> [scene]`.

## Honesty
- No real headset has been used. `smoke:xr` is an emulator. Do not claim headset testing or frame rates until measured.
- Do not describe planned features as working. Keep `KNOWN_ISSUES.md` current.

## End of session
Tests, both smoke suites, rebuild `play/`, update the roadmap, log and known issues, commit.
