# Known issues

## Not verified
- **Never run on a real headset.** All six rooms have been solved in an emulated Quest 3, by a script that knows the answers. Frame rate, comfort, reach, grip angles, text size and haptics are unknown.
- **No performance numbers.** The test machine draws in software. 72 frames per second is a target, not a result.
- **No human playtest.** Difficulty, hint wording, and whether the scares scare and the jokes are funny are judgement.
- Tested in Chromium only, not Safari or Firefox. Sounds, music and voices have not been judged by ear.

## Known shortcomings
- The hotel is shorter than the 30 to 45 minutes aimed at, as far as can be judged without watching somebody play it. There are no other guests to question yet.
- The Night Ward still has a nurse who moves when nobody looks and can catch the player. The owner does not like being chased; ask before changing her.
- The porter and Finch are simple figures made in code.
- `New variation` changes Room 614 itself. The rest of the hotel has the same answers every time.
- In the story, the people saved do not yet stand in his arcade or help later. The machines show who got out and who was left. This comes with the bigger rooms.
- The film look is on ordinary screens only. The headset draws without it, to protect the frame rate.
- The person in the opening scene is a hooded figure made from simple shapes.
- Voices are synthetic. Room 614's were checked with speech recognition, not by ear; of the newer ones (his lines in the story, `s.*`, too, on 27 December), the lines added on 25 December and one other were checked the same way. If `public/voice/*.mp3` changes, update the caption timings in `game.ts`.
- Textures are JPEG. KTX2 would use much less headset memory.
- At some extreme angles, for example crouched and looking past an edge, an item can be offered when only its corner peeks out. In the last scan that was a few percent of the looks at some items.
- Doors that are not part of a puzzle are shut again after loading a save.
- Random variations exist for Room 614 only.
- Gloves are plain capsule shapes.
- The mirror does not show the player (intended) or objects the player has moved (a limitation).
- Saves live in the browser. Clearing site data removes them.

## Not built
The detective case, multiplayer and the creator tool. Nothing in the game pretends otherwise.
