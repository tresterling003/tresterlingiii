# The Black Box: working notes for Claude

An arcade of VR escape rooms. TypeScript + Three.js (WebXR) + Rapier + Vite. Rooms: room614, western, tech, funhouse, train, ward; the hub is `arcade`, the opening is `prologue`.

## Where this is going (agreed with the owner, 26 December)
A story: a man you once left behind runs six games against you. After each one you are pulled back to his arcade. Order of work: 1) the opening, his arcade, the endings (done, see the log); 2) Room 614 opens into a whole hotel (built: `hotel`, a chapter of room614, see `CHAPTERS` in `src/core/rooms.ts`); 3) the other five rooms grow the same way, one at a time. Hard puzzles, longer levels, somebody to save in each, no gore. The owner plays each step before the next.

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
| `npm run playtest -- [seed] [--walk or --shaft] [--shots dir]` | Full desktop playthrough in headless Chromium (~1 min) |
| `npm run rooms -- <room> <way out> [--shots dir]` | Plays a newer room to the end (~20-50 s). Ways out: western honest/outlaw, tech dark/free, funhouse slide/shop, train brake/ghost, ward lift/dawn, hotel answered/walked. `--slow` thinks for 11 s before each step, like a person, and prints which events went off. `--night` plays the room as part of the whole game and checks that it leads back to his arcade |
| `npm run hub -- new`, `rules`, `end` | The arcade, unlocking, hint budgets, finale (~1 min each) |
| `npm run seen -- <room>` | Nothing hidden is ever offered (~1 min) |
| `npm run clues -- <room> <dir>` | Every sign and label can really be seen; saves the views (~1 min) |
| `npm run show -- <room>` or `sounds` | Sets off every scare, joke and event a room can do by itself, and the noon clock (~1 min) |
| `npm run night -- intro`, `rules`, `end 1` to `end 3`, `vr` | The whole game: the opening, hints, losing, stopping, the endings, no menus in the headset (~1-3 min) |
| `node tools/pro.mjs <dir> stills` or `cut 2 5 9`, `node tools/hubpic.mjs <dir> [rooms done]` | Pictures of the opening, its scene, and his arcade, with the film look |
| `npm run holes -- <room>` | Opens every door and looks for places where the wall, floor or ceiling is missing (~30 s) |
| `npm run nurse -- <easy, medium or hard> <careful or careless>` | How often the nurse catches a player who does or does not watch her |
| `npm run porter -- <stairs, tricks, pace, lure or bye>` | The hotel's night porter and stairs: every step walked with real keys, every trick watched to its end, how often they come, and that he never gets near anybody |
| `node tools/xrstairs.mjs` | The hotel stairs walked with the stick in the emulated headset |
| `node tools/outside.mjs <room> [hotel floor 0-2, stairs s0-s2]` | Tries for half a minute to get out of the map. Run it after any change to walls or doors |
| `npm run xrrooms -- <room> <way out>` | Solves a newer room in the emulated Quest 3 with the hands (~10-60 s). `LOG=1` prints every press |
| `npm run xrtest -- [--hands or --tour 0-5] [--shots dir]` | Emulated Quest 3: Room 614, tracked hands, or every cabinet and back |
| `npm run build:live && npm run smoke` | Release build into `play/`, then checks it |
| `npm run bake -- <room>` | Re-bake lighting (~1-2 min, needs gcc). Add `--quick` for a rough one |
| `node tools/shot.mjs <dir> --room <room> [view]` | Pictures from fixed viewpoints in `tools/views.mjs` |

## Adding a room
Puzzle in `src/core/cases/<id>.ts`, entry in `src/core/rooms.ts` (order is unlocking order), voices in `src/core/lines.ts`, room in `src/rooms/<id>.ts` (copy the shape of `train.ts`), add to `src/rooms/load.ts`, `tools/views.mjs` and `tools/plays.mjs`, a cabinet screen and prizes in `src/rooms/arcade.ts`, then bake, play every way out, and run `seen`.

## Traps
- Nobody hunts the player in the hotel, by the owner's wish. Tricks go in `tricks()`; each needs a caption and must end by itself.
- The hotel keeps its three floors side by side (z 0, 16 and -16). `seen`, `holes` and `clues` take the floor, 0 to 2, as an extra word.
- `after(t, fn)` runs only while the game is not paused. `busy` counts pending timers, so a timer that never ends would silence the room's own events.
- A browser without a graphics card can stall for a minute showing a full-screen moving picture. `night.mjs` keeps the canvas hidden unless it takes pictures.
- Never move the camera in the headset. A `Cut` moves it on screens only. `show.shake` buzzes the controllers there instead.
- An action needs `at`, or its hint cannot point anywhere. Three hints each: subtle, directional, full answer.
- Three or four browser tests at once is the limit on four cores.
- Items that rest on models: check with `seen` and a picture that they are not sunk into them.
- Changing static geometry (a room's `build`, or `architecture.ts` and `furniture.ts` in 614) makes the bake stale. The game warns and falls back to flat light. Run `npm run bake -- <room>`.
- `props.ts` objects move, so they are lit by probes and need no bake.
- After changing the game, rebuild `play/`: it is committed because GitHub Pages serves it from `main`.
- Hit tests use matrices refreshed by rendering. A test that skips drawing must call `scene.updateMatrixWorld()`.
- The solver must stay honest: a new puzzle step needs its `requires` and `knows` facts and all three hints.
- `#include <...>` in shader strings must start its own line.
- `tools/pw.mjs` finds the globally installed Playwright. Do not add Playwright to the project.
