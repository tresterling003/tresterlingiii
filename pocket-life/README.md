# Pocket Life

A miniature living island you can hold, turn, resize and reshape, on a normal screen or in a VR/mixed-reality headset. Then step inside and live on it, in the same world, at full size. Goals, favours, treasure and a race give you things to do, and unlock more to build and ride.

**This build covers first versions of Milestones 1 to 4.** See [ROADMAP.md](ROADMAP.md).

## Play
- **Computer or phone:** double-click `play/index.html`. It is one file and works offline.
- **Quest 3 / 3S:** the page must come from `https://`. After this is merged to `main`, GitHub Pages serves it at https://tresterling003.github.io/tresterlingiii/pocket-life/play/. Open that in the Quest browser and press **Enter VR** or **Place in my room**.
- **Quest by cable:** run `npx http-server play -c-1` here, then `adb reverse tcp:8080 tcp:8080`, and open `http://localhost:8080` on the headset.
- **PC VR:** the same address in Chrome with your headset's OpenXR runtime active.

Add `?seed=anything` for a particular island, or `?quality=low` on a weak machine (`medium` drops only the camera effects, `high` never eases off). Controls are in [CONTROLS.md](CONTROLS.md).

## Develop
Node 22. `npm install`, `npm run dev`. Tests: `npm test`. Browser checks: `npm run build:live`, `npm run smoke`, `npm run smoke:xr` (these need Playwright installed globally).

## Documents
[Game design](GAME_DESIGN.md), [architecture](ARCHITECTURE.md), [simulation](WORLD_SIMULATION.md), [persistence](PERSISTENCE.md), [roadmap](ROADMAP.md), [log](DEVELOPMENT_LOG.md), [assets](ASSET_MANIFEST.md), [licences](THIRD_PARTY_NOTICES.md), [known issues](KNOWN_ISSUES.md)
