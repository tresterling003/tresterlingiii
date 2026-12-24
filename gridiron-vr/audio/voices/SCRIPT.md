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

- A phone voice memo is fine. Quiet room, phone about an arm's length away.
- Yell it like you're on the sideline. If it crackles, step back from the phone.
- Easiest: one memo per group. Say its lines one after another, a new voice for each, with a
  2-second pause between lines; they get cut apart automatically. (One line per memo works too.)
- Name each memo after its group (`sideline trash`, `field1 tackle`, `ref` ...), or just say which
  is which when you send them. Extra words after the group are fine: `sideline_hype_take2.m4a`.
  Any format your phone makes works (m4a, mp3, wav). I trim the silence, even out the loudness
  and convert them for the Quest and phones (`tools/voices/prepare.mjs`).
- Send them over: upload them here, or put them in a Google Drive folder and tell me its name.
- Clean trash talk plays best: funny beats nasty, and nothing about real people.

## 1. The sidelines (10 to 15 people per group)

### `sideline_trash_01` to `_15`: the bench answers you
You walk up to the other team's bench between plays and talk. The whole bench fires back. Ideas
(one per person, mix them up):
"Get outta here!" / "Scoreboard! Check the scoreboard!" / "Who even are you?" / "Wrong sideline,
buddy!" / "Go sit down!" / "You lost, rookie?" / "We got film on you!" / "All talk!" / "Boooo!" /
"Nah, nah, nah!" / "Go back to your bench!" / "Wait till the fourth!" / "Nice visor... cute." /
a big laugh / "Hydrate and go home!"
(Walk close without talking and two or three of these voices chirp at you on their own.)

### `sideline_hype_01` to `_15`: a sideline celebrating
Plays from your bench after your big play (touchdown, deep catch, big hit, sack, pick, broken
tackle) and from theirs after theirs.
"LET'S GOOO!" / "HE'S GONE!" / "MONEY!" / "Can't guard him!" / "Ohhhhh!" / "Too easy!" /
"BIG HIT!" / "That's what we do!" / "Put him on the ground!" / "Ball! Ball!" / "AND ONE!" /
whooping / "Yeah, yeah, YEAH!" / "That's my guy!" / "Get up! Get UP!"

### `sideline_groan_01` to `_10`: a sideline that just got burned
"Nooo!" / "Somebody tackle him!" / "Wrap up! WRAP UP!" / "Come ON!" / "Who had him?!" /
"Wake up!" / "Next play, next play!" / a long groan / "Are you serious?!" / "Get him next time!"

## 2. On the field: 2 or 3 single trash talkers (`field1`, `field2`, `field3`)

Give each one his own voice and attitude, for example field1 = loud linebacker, field2 = cocky
corner, field3 = big slow-talking lineman. 6 to 10 lines each. Put the moment in the name so he
says it at the right time:

- `field1_line_...`: at the line before the snap. "Come on, let's see it!" / "Run it at me!" /
  "Ball, ball!" / "I know what's coming!"
- `field1_tackle_...`: he just put you on the ground. "Get up!" / "That's all you got?" /
  "Not today!" / "Welcome to the league!"
- `field1_beat_...`: you just beat him (juke, spin, truck, catch on him). "Lucky!" / "Do it again!" /
  "That's holding, ref!" / "Ain't gonna happen twice!"
- `field1_score_...`: after a score. "Enjoy it while it lasts!" / "Scoreboard!"
- No moment in the name (`field1_whatever.m4a`) = he can say it any time.

## 3. Extras (optional)

- `ref_01` ...: the referee. "Knock it off!" / "That's enough, number 12!" / "One more and it's a
  flag!" / "Flag! Taunting!" / "Break it up, break it up!"
- `review_01` ...: the referee's microphone after a booth review. "After review, the ruling on the
  field stands." / "...is reversed." / "The runner was down by contact." / "The receiver did not get
  both feet down: incomplete." / "The ball broke the plane: touchdown."
- `chant_01` ...: crowd-style chants from a sideline, 4 to 6 seconds. "DE-FENSE! DE-FENSE!" /
  "LET'S GO! LET'S GO!"

## When you can talk, and what it costs

1. **Their bench, between plays.** Walk over and press TALK (B on the right controller, T on a
   keyboard, the TALK button on a phone). The whole bench answers. The 3rd time, the ref warns you.
   The 4th time: flag, 15 yards, unsportsmanlike conduct.
2. **Wander close without talking.** Two or three of them chirp at you anyway.
3. **At the line before the snap.** A defender chirps at you (`line`).
4. **After you get tackled.** The tackler lets you hear it (`tackle`).
5. **When you beat a defender.** He complains (`beat`) and their bench groans.
6. **Right after a big play.** For a few seconds after you score or beat a defender, press TALK
   near him to get in his face. Away from the refs you get away with it; with a ref close by there's
   a good chance of a taunting flag (15 yards).
7. **Celebrations.** After a touchdown, hold TALK to celebrate: your teammates mob you and your
   sideline goes nuts. Celebrating at their bench, or right in front of a ref, can draw an
   excessive celebration flag on the kickoff.
