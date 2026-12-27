# THE BLACK BOX

A VR escape game that runs in a browser, on a Quest headset or with a mouse and keyboard. A cab drops you at an arcade that has been shut for years. Something inside pulls you in, and the man who runs it makes you play six rooms to get out. Or walk around the arcade and play the rooms one at a time.

![The arcade](docs/arcade.jpg)

| | Room | | Ways out | Secrets |
|---|---|---|---|---|
| 1 | **Room 614** | Mystery. You wake in a hotel room and the telephone is ringing | 3 | 3 |
| 2 | **High Noon** | Western. They hang you at noon | 2 | 3 |
| 3 | **Hello, World** | Technology. The machine you came to switch off has locked the doors | 2 | 3 |
| 4 | **The Laughing Floor** | Shenanigans. Nobody has ever made Mister Wobble laugh | 2 | 3 |
| 5 | **Ten Minutes** | Against the clock. A train with no driver and no brakes | 2 | 3 |
| 6 | **The Night Ward** | Horror. She only moves when you are not looking | 2 | 3 |

- **Escaping a room wakes the next cabinet.** After that you can replay it any time, or open it in **free play**: no clock and all the hints you like.
- **Hints per escape:** easy 5, medium 3, hard none. A hint knows what you have done and where you are standing, says where to go, and lights the thing up. Asking again about the same step gives the full answer for free.
- **Secrets** you find stand on the prize shelf. Escape all six rooms and the black box in the middle opens.

![High Noon](docs/western.jpg)
![The Night Ward](docs/ward.jpg)

## Play it on a computer
Needs Node 22 or newer.

```
cd black-box
npm install
npm run dev
```
Open http://localhost:5173 and choose **Play the game**. Click once to capture the mouse, Esc to release it.

WASD walk, mouse look, click take / press / open, right-click hold to inspect, Q pocket, 1-8 take out, F use, G drop, C crouch, H hint. Full list in [CONTROLS.md](CONTROLS.md).

## Play it on a Quest 3 or 3S
Open the web address in the Quest browser and choose **Enter VR**: https://tresterling003.github.io/tresterlingiii/black-box/play/ (it serves whatever is on the `main` branch).

To try a version that is not published yet: enable developer mode, connect USB, run `npm run dev`, then `adb reverse tcp:5173 tcp:5173`, and open `http://localhost:5173` in the Quest browser.

**PC VR**: open the same page in Chrome or Edge with SteamVR or Quest Link running.

This has been tested in an emulated Quest 3, not on a real headset. See [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Extras
Room 614 has **New variation** and **Daily mystery**, which rearrange its answers; every variation is solved by the game before you see it. `?room=western` in the address goes straight to a room you have unlocked (`room614`, `western`, `tech`, `funhouse`, `train`, `ward`). `?dev=1` unlocks everything and the backquote key shows the solution.

## Documents
[Game design](GAME_DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Development log](DEVELOPMENT_LOG.md) · [Puzzles](PUZZLE_LIBRARY.md) · [Case format](CASE_FORMAT.md) · [Controls](CONTROLS.md) · [Assets](ASSET_MANIFEST.md) · [Licences](THIRD_PARTY_NOTICES.md) · [Known issues](KNOWN_ISSUES.md)
