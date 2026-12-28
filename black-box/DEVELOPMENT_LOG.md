# Development log

## 2026-12-28 (later): nobody hunts you, and there are stairs
The owner played it: too scary, no hunting, tease me instead and more and more, a stairwell to the lobby, the story told inside the game, and "I kept going outside the map".

**Changed**
- *The porter* no longer hears, hunts or catches. He has 23 tricks that come more often and get stranger with time. Rules in `GAME_DESIGN.md`. The hotel is lit warmer.
- *Stairs* from the sixth floor to the lobby and on to the basement.
- *The story*: seven things to find out, listed in the pause menu.
- *Outside the map*: the rule that frees somebody who is stuck ignored walls close by, and in the headset a head could lean through one. Both rewritten. Gaps beside doors closed in Room 614, the train, the ward, High Noon, the hotel and the opening. `tools/outside.mjs` tries to get out of every place.

**Checked**: 97 test runs over every room and way out, on screen and in the emulated headset. Two failed and pass now: a page that loaded too slowly on a busy machine, and a check of the tricks' timing that was too strict. The 19 release checks pass. The porter's 24 new or changed lines were understood by speech recognition.

**Next**: the owner plays it. Then High Noon.

## 2026-12-28: the story, step 2: the Vale Hotel
The owner asked for bigger rooms that are more intense. Room 614 used to end in the hall. Now the lights go out there and the hotel begins: three floors, about twenty new steps, somebody to rescue and somebody hunting you.

**Built**
- *The place.* The sixth floor with rooms 611 and 613 and the linen closet; a lobby with desk, switchboard and bar; a basement with laundry, boiler and a room that is on no list. A working lift between them. It goes on from Room 614 with no menu, the same clock and the same hints.
- *The night porter.* Blind, and he hears. He walks rounds, goes to look at noises, and hunts at the end. Rules in `GAME_DESIGN.md`.
- *Finch*, the voice on the telephone, who can be brought out or left. 21 new recorded lines. Eight things the hotel does by itself.

**Found by testing and fixed**
- The last chase could not be won: the porter appeared across the only way out. After a catch he could start on top of the player.
- The numbers on the doors were inside the wood and could not be seen.
- Two events had sounds but no caption.
- On hard, the porter's ordinary round brushed past the crate that is meant for hiding behind.
- Playing Room 614 by itself, the hall led back to the arcade, because the lock on unopened rooms did not know the hotel. The first release had this fault for a short while. The other tests open every lock, so `smoke` now walks a new player into the hotel in the real release.


## 2026-12-27: the story, step 1
The owner asked for a story: being pulled into an arcade, someone who plays games against you, somebody to save in each room, wordless scenes, better pictures, and no break between story and play.

**Built**
- *The opening.* A cab in the rain, without a word, ending in the player's own eyes with no jump. Then a street, an old arcade that leads the player in, a private room, and the machine that swallows them. In the headset the player is never moved: they stand at the kerb and watch, and the machine comes to them.
- *His arcade.* The player lands there after every room. One machine is awake, others watch, finished ones show who got out or who was left. He talks from the big screen about what the player did, is found out half way, and the place turns red. 30 new recorded lines.
- *Endings.* Alone, together, or taking his place. Together needs four people saved.
- *Pictures.* Wet reflecting street, rain, new surfaces and objects, and a film look on ordinary screens.
- *Hints* are per room again, as the owner asked.

**Found by testing and fixed**
- After being pulled in, the view stayed extra wide.
- The room being left was still drawn and shown behind a solid loading page. Not doing that made loading here steady at about 4.5 s, where it had varied from 8 to 80 s. How much it helps a computer with a graphics card is not known.
- The growing screen in the headset was cut to pieces by the cabinet around it.

**Checked**: 63 test runs over every room and way out, on screen and in the emulated headset. One failed, a mistake in the nurse test, now fixed. His lines were understood by speech recognition.

**Next**: Room 614 becomes a whole hotel.

## 2026-12-26: one game, and walking in VR
All six rooms as one night with shared saving, a story between rooms and an ending. Thumbstick walking in the headset, on by default, with teleport kept as a choice.

## 2026-12-25 (later): test each room and improve it
Asked for by the owner. New tests looked for what the old ones could not see.

**Found and fixed**
- *Surprises almost never happened.* Every solved step restarted the wait, so a normal game had none to two, not the five to eight intended. In five simulated games of 4 to 7 minutes there are now five to seven.
- *Missing walls.* With doors open, parts of The Laughing Floor (the fake exit, the mouth, the slide), the exit of Hello World, some doorways in The Night Ward and Room 614 seen from its bathroom showed nothing at all.
- *The nurse was unfair.* A careful player was caught about as often as a careless one. Looking at her for longer now buys more time.
- *VR hands.* The organ's touch areas overlapped, so a finger could sound two pipes. An item lifted off the laugh scale could snap straight back. A fingertip resting on a button stopped that hand gripping. The revolver sat tilted in the hand, so it did not shoot where the hand pointed. Used items could go into a place across the room.
- *VR had no clock.* Time, hints left and secrets are now on a wristwatch, shown when you turn it towards you. On the desktop they have a dark backing.

**New tests**: `xrrooms`, `holes`, `nurse`, and `rooms --slow`.

**Verified** (automated, 52 runs, all passed): every way out of every room on the desktop; both ways out of the five newer rooms and Room 614's main route in an emulated Quest 3; every event; no missing walls in any room; the arcade; 29 rule tests. Not verified: a real headset, frame rate, sound by ear, or a person playing.

## 2026-12-25: make them feel like real escape rooms
Asked for by the owner: real, fun, stressful, scary and funny. The rooms waited politely for the player. Now each has an unseen host (`src/show.ts`).

**Built**: tension music that follows how you are doing; 37 events, five to eight per room; 32 new voice lines; ten new generated sounds; shaking and controller buzz; power cuts; a real countdown to noon in High Noon; a ten-second lift and a faster nurse in The Night Ward; applause and a teasing title at the end. A setting switches the music off, and "soften scares" leaves out the frights.

**Bug found and fixed**: a delayed event started from inside another delayed event was silently lost, in every room.

**New test**: `tools/show.mjs` sets off every event and checks that it is seen or heard and that the lights come back.

**Verified** (automated): every event in every room; all ten ways out of the five newer rooms (41 to 62 checks each); Room 614's three ways out and a random variation (75 to 78); the arcade (30, 14, 44); the release build (17); 29 rule tests; in an emulated Quest 3, Room 614 start to finish (38), tracked hands (8), and in and out of every room. Recordings were checked with speech recognition. No person has played this, nobody has heard the music, and it has not run on a real headset.

## 2026-12-24 (evening): can a stranger solve it?
Asked for by the owner: make sure the rooms can be solved and are fun. The route tests know the answers, so they could not tell whether a player can. Every clue was looked at from where a player stands, in the room's own light, and every step was checked for a reason, inside the room, to try it.

**Clues that did not work, now fixed**
- *Hello, World*: the shapes under the power ports were inside the metal, so nobody could see them. The first puzzle could only be guessed. They now show, and faintly glow. The whiteboard also names its colours, because red light changes them.
- *High Noon*: the cactus brand was black on black. It is now on a pale board. The gun rack shows one, two and three notches above its wheels. Nothing said why anyone would shoot the church bell; now a notice by the window and the deputy both do.
- *The Night Ward*: the time clock's label was hidden behind it. "12 AM" is now "midnight".
- *The Laughing Floor*: the scale's rule is larger, the cat's tag is clear of its paws, and picking a thing up says what it weighs.

**Also new**: after two and a half minutes without progress the game offers a hint once (never on hard). The pause menu repeats the story so far.

**New test**: `tools/clues.mjs` hides each sign in turn and fails if the picture does not change.

**Verified** (automated): all ten ways out of the five newer rooms, Room 614's main route, the arcade, 29 rule tests, the release build, and entering and leaving every room in an emulated Quest 3. One headset run timed out while the machine was busy and passed when rerun. No person has playtested this.


## 2026-12-24 (later): the arcade and five more rooms
Asked for by the owner after playing Room 614: many more rooms, unlocking, free play, secrets, several ways out, a hint budget by difficulty, hints that really help, and a fix for prompts to take things that could not be seen.

**Built**: the arcade, High Noon, Hello World, The Laughing Floor, Ten Minutes, The Night Ward, a third way out of Room 614, 18 secrets, 76 new voice lines, 42 CC0 models.

**Verified today** (automated, on the development machine)
- All ten ways out of the five new rooms, with every secret and a save and reload half way: 47, 53, 51, 59, 41, 62, 43, 41, 41 and 48 checks, all passing.
- Room 614: answered, walked, a random variation, and the service shaft with its secrets (76, 76, 75, 78).
- The arcade: 30, 14 and 44 checks, including 5 / 3 / 0 hints and free play.
- Emulated Quest 3: Room 614 from start to finish (38), tracked hands (8), and every cabinet and back in the headset (18 and 32).
- 29 of 29 rule tests.

**Bugs found and fixed**
- *"Take" was offered for things nobody could see.* Closed doors and drawer fronts did not block pointing, and nothing said a drawer was empty. Both fixed. A new test then found a secret buried inside a cushion, one offered through the side of a hat, and drawers and a suitcase whose sides did not block the view. All fixed; the test passes in all six rooms.
- One of the ward's double doors could stay shut and block the way out. They now open together.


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

**Next**: see `ROADMAP.md`.
