# Pocket Life

A miniature living island you can hold, turn, resize and reshape, on a normal screen or in a VR/mixed-reality headset. Later milestones let you shrink down and live in it.

**This build is Milestone 1 plus the start of Milestone 2.** See [ROADMAP.md](ROADMAP.md).

## Play
- **Computer or phone:** open `play/index.html` through any web server. From this folder: `npx http-server play -c-1`, then http://localhost:8080.
- **Quest 3 / 3S:** the page must come from `https://`. After this is merged to `main`, GitHub Pages serves it at https://tresterling003.github.io/tresterlingiii/pocket-life/play/. Open that in the Quest browser and press **Enter VR** or **Place in my room**.
- **Quest by cable:** run the server above, `adb reverse tcp:8080 tcp:8080`, and open `http://localhost:8080` on the headset.
- **PC VR:** the same address in Chrome with your headset's OpenXR runtime active.

Add `?seed=anything` for a particular island, or `?quality=low` on a weak machine. Controls are in [CONTROLS.md](CONTROLS.md).

## Develop
Node 22. `npm install`, `npm run dev`. Tests: `npm test`. Browser checks: `npm run build:live`, `npm run smoke`, `npm run smoke:xr` (these need Playwright installed globally).

## Documents
[Game design](GAME_DESIGN.md), [architecture](ARCHITECTURE.md), [simulation](WORLD_SIMULATION.md), [persistence](PERSISTENCE.md), [roadmap](ROADMAP.md), [log](DEVELOPMENT_LOG.md), [assets](ASSET_MANIFEST.md), [licences](THIRD_PARTY_NOTICES.md), [known issues](KNOWN_ISSUES.md)
