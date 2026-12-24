# Development log

## 2026-12-24: Room 614, first playable
Built the engine choice, puzzle core, room, lighting, interactions, sound, VR and desktop input, menus, saves, generator and tests.

**Verified today**
- 16 of 16 rule tests, including 300 generated rooms with no fallback.
- Desktop playthroughs: handcrafted case (76 of 76 checks), generated case with the walking ending (75 of 75).
- Emulated Quest 3: complete escape with controllers (37 of 37), tracked hands (7 of 7).
- Release build from a sub-path (9 of 9).

**Bugs the playthroughs found, now fixed**
- The torch beam missed what the crosshair was on at close range, so the mirror could not be read properly. It now aims where you look.
- A fingertip sliding across the safe keypad typed neighbouring digits. One press per approach now.
- Six pockets were too few for some generated rooms. Now eight.
- On a short window the settings menu could not be scrolled to its top. It now uses two columns and scrolls.
- Several doors opened the wrong way and the room number was mirrored.

**Voices** were re-recorded with Kokoro-82M, replacing the first robotic set. Speech recognition reads all three recordings back almost word for word; captions follow the measured start of each line.

**Test mistakes corrected**
- The playtest used to stand anywhere unblocked, even outside the walls. It now only uses floor the player could walk to.

**Next**: a real headset session, then milestone 4. See `ROADMAP.md`.
