# Known issues

## Not verified
- **Never run on a real headset.** In an emulated Quest 3, Room 614 has been played to the end; in the other five rooms only entering, taking an item, asking for a hint and leaving have been tried. Their puzzles have been solved with mouse and keyboard, through the same code. Frame rate, comfort, reach, grip angles, text size and haptics are unknown.
- **No performance numbers.** The test machine draws in software. 72 frames per second is a target, not a result.
- **No human playtest.** Difficulty, hint wording, and whether the scares scare and the jokes are funny are judgement.
- Tested in Chromium only, not Safari or Firefox. Sounds, music and voices have not been judged by ear.

## Known shortcomings
- Voices are synthetic. Room 614's were checked with speech recognition, not by ear; of the newer ones, the lines added on 25 December and one other were checked the same way. If `public/voice/*.mp3` changes, update the caption timings in `game.ts`.
- Textures are JPEG. KTX2 would use much less headset memory.
- At some extreme angles, for example crouched and looking past an edge, an item can be offered when only its corner peeks out. In the last scan that was a few percent of the looks at some items.
- Doors that are not part of a puzzle are shut again after loading a save.
- Random variations exist for Room 614 only.
- Gloves are plain capsule shapes.
- The mirror does not show the player (intended) or objects the player has moved (a limitation).
- Saves live in the browser. Clearing site data removes them.

## Not built
The detective case, multiplayer and the creator tool. Nothing in the game pretends otherwise.
