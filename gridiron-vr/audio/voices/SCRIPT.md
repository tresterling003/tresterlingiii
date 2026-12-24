# Recording script: your voices in the game

Everything you hear from the players is you. No computer voices anywhere.

- **The sidelines: 10 to 15 different people.** Run up to a sideline and you hear about that many
  players at once. Each recording is one person on the bench, placed at a real spot on that
  sideline (left or right of you, quieter and duller the farther away), all piling in within a
  second. Change your voice for each one: deep, high, raspy, loud guy, laughing guy, quiet guy in
  the back. If you record fewer, the game reuses takes a little higher or lower so the bench still
  sounds full.
- **On the field: 2 or 3 single trash talkers.** One voice, one player, no layering, coming from
  where that player stands. Every player on the other team keeps the same voice all game, so the
  guy who keeps chirping at you is always the same guy.

## How to record

**Easiest: the Voice Booth.** On the game's start screen, tap VOICE BOOTH. Every situation below is
there with a RECORD button: tap it, yell your lines with a short pause between them, tap STOP.
Each line becomes its own voice and the game uses it right away. Record on the device you play on
(the Quest has a microphone): recordings stay in that browser. DOWNLOAD MY VOICES saves them all as
a .zip you can send to put them in the game for good.

Or with voice memos:

- A phone voice memo is fine. Quiet room, phone about an arm's length away.
- Yell it like you're on the sideline. If it crackles, step back from the phone.
- Easiest: one memo per group. Say its lines one after another, a new voice for each, with a
  2-second pause between lines; they get cut apart automatically. (One line per memo works too.)
- Name each memo after its group (`sideline trash`, `field1 tackle`, `ref` ...), or just say which
  is which when you send them. Extra words after the group are fine: `sideline_hype_take2.m4a`.
  Any format your phone makes works (m4a, mp3, wav). I trim the silence, even out the loudness
  and convert them for the Quest and phones (`tools/voices/prepare.mjs`).
- Send them over: upload them here, or put them in a Google Drive folder and tell me its name.
- Say whatever you'd really yell: your own words. Each group below is a situation, not a script.
  Clean trash talk plays best: funny beats nasty, and nothing about real people.

## 1. The sidelines (many voices, one line each, 1 to 3 seconds)

### `sideline trash` (15 voices): their bench answers you
You walk right up to the other team's bench between plays and run your mouth. Their whole bench
fires back at you: laughing at you, clowning your gear, telling you to get lost, reminding you of
the score. (Wander close without talking and two or three of these voices chirp at you anyway.)

### `sideline hype` (15 voices): a sideline celebrating
A sideline just watched its guy make a huge play: a long touchdown, a monster hit, a sack, a pick,
a one-handed catch. Pure excitement, guys jumping and yelling. Used for whichever team made the play,
and when you celebrate a score.

### `sideline groan` (10 voices): a sideline that just got burned
A sideline just watched its own team get burned: a missed tackle, blown coverage, a fumble, a
touchdown against them. Frustrated, shocked, yelling at their own guys.

## 2. On the field: 2 or 3 single trash talkers (`field1`, `field2`, `field3`)

One voice each, 2 or 3 lines per situation. Give each one a personality (say a loud linebacker, a
cocky corner, a big slow-talking lineman). Record one memo per situation:

- `field1 line`: right before the snap. He's across from you at the line, trying to get in your head.
- `field1 tackle`: he just put you on the ground and he's standing over you.
- `field1 beat`: you just juked him, spun off him, trucked him or caught one on him, and he's salty
  about it. (Also what he says back when you get in his face after the whistle.)
- `field1 score`: his team just scored, or he just stopped you on a big down, and he lets you know.
- `field1` with no situation: he can say it any time.

Then the same four for `field2` and `field3`, in their own voices.

Or skip the sorting: name a memo `opp` (for example `opp trash.m4a`) and every line in it goes
everywhere the other team talks: their bench, and their players at the line before the snap, after
they tackle you and when they make a play on you. (Your first memo of opponent lines is in the game
this way.)

## 3. The referee and extras

- `ref` (one voice): the referee breaking up trash talk. A warning, then throwing the flag for
  taunting, then breaking up a shoving match after the whistle.
- `review` (optional): the referee on his microphone announcing a booth review: the call stands,
  the call is reversed, the runner was down, the receiver was out of bounds, it's a touchdown.
- `chant` (optional): a whole sideline chanting together for 4 to 6 seconds, the kind of thing a
  team chants to pump up its defense or offense.

## When you can talk, and what it costs

1. **Their bench, between plays.** Walk over and press TALK (B on the right controller, T on a
   keyboard, the TALK button on a phone). The whole bench answers. The officials keep count: a
   warning, then a flag (15 yards, unsportsmanlike conduct). With the line judge standing right
   there it comes sooner.
2. **Wander close without talking.** Two or three of them chirp at you anyway.
3. **At the line before the snap.** A defender chirps at you (`line`).
4. **After you get tackled.** The tackler lets you hear it (`tackle`).
5. **When you beat a defender.** He complains (`beat`) and their bench groans.
6. **After the whistle, in his face.** Walk up to the player you just beat (or who just hit you)
   and press TALK. He talks back. With an official within ten yards it's a real chance of a
   taunting flag, more each time; out of their sight you'll usually get away with it. A flag after
   the play is walked off on the next play.
7. **Celebrations.** After your team scores, press TALK to celebrate: your teammates run over and
   mob you and your sideline goes nuts. Celebrating in front of their bench, or keeping it going
   with an official watching, draws an excessive celebration flag: 15 yards on the kickoff.
8. **Booth reviews.** Close calls (the goal line, the spot at the line to gain, fumbles, toe-tap
   catches) go to the replay booth. After the replay the referee announces the ruling (`review`).
