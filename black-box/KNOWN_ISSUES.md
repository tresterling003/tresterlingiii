# Known issues

## Not verified
- **Never run on a real headset.** VR has been played start to hallway in an emulated Quest 3 only. Frame rate, comfort, reach, grip angles, text size and haptics are unknown.
- **No performance numbers.** The test machine draws in software. 72 frames per second is a target, not a result.
- **No human playtest.** Difficulty and hint wording are judgement.
- Tested in Chromium only, not Safari or Firefox. Sound was checked by file level, not by ear.

## Known shortcomings
- Voices are old-style synthetic speech and sound like it. Replacing `public/voice/*.mp3` is enough, but caption timings in `game.ts` follow the current recordings.
- Textures are JPEG. KTX2 would use much less headset memory.
- The game script is 5.3 MB, mostly the physics engine. The whole release is 9.4 MB.
- Gloves are plain capsule shapes.
- The mirror does not show the player (intended) or objects the player has moved (a limitation).
- Saves live in the browser. Clearing site data removes them.

## Not built
The Archive, the horror and detective cases, multiplayer and the creator tool. Nothing in the game pretends otherwise.
