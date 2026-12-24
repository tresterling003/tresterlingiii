# THE BLACK BOX

A VR escape room and interactive mystery that runs in a browser, on a Quest headset or with a mouse and keyboard. This first release contains one complete case: **Room 614**.

> You wake in a hotel room. The telephone is ringing. A note says you have already escaped this room once.

![The room](docs/start.jpg)
![The bathroom mirror](docs/bath.jpg)

## Play it on a computer
Needs Node 22 or newer.

```
cd black-box
npm install
npm run dev
```
Open http://localhost:5173 and choose **Wake up**. Click once to capture the mouse, Esc to release it.

WASD walk, mouse look, click take / press / open, right-click hold to inspect, Q pocket, 1-8 take out, F use, G drop, C crouch, H hint. Full list in [CONTROLS.md](CONTROLS.md).

## Play it on a Quest 3 or 3S
Browsers only allow VR on a secure page, so use one of these:

- **USB cable** (nothing to publish): enable developer mode on the headset, run `npm run dev`, then `adb reverse tcp:5173 tcp:5173`. In the Quest browser open `http://localhost:5173` and choose **Enter VR**.
- **Web address**: once this folder is on the `main` branch, GitHub Pages serves it at https://tresterling003.github.io/tresterlingiii/black-box/play/

**PC VR**: open the same page in Chrome or Edge with SteamVR or Quest Link running.

This has been tested in an emulated Quest 3, not on a real headset. See [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Variations
**New variation** and **Daily mystery** rearrange the time, the symbols, the numbers, the paintings and what each container holds. Every variation is solved by the game before you see it. Add `?seed=anything` to the address to share one.

The backquote key (`` ` ``) shows the solution and puzzle state in development, or with `?dev=1` in the address.

## Documents
[Game design](GAME_DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Development log](DEVELOPMENT_LOG.md) · [Puzzles](PUZZLE_LIBRARY.md) · [Case format](CASE_FORMAT.md) · [Controls](CONTROLS.md) · [Assets](ASSET_MANIFEST.md) · [Licences](THIRD_PARTY_NOTICES.md) · [Known issues](KNOWN_ISSUES.md)
