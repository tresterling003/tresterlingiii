# Game design

**Spoilers below.**

**Premise.** An arcade that has been shut for years has its lights on tonight. Six machines, six rooms, and a black box with your name on it. You built the rooms, and asked to be locked out until you could remember how.

## Pillars
1. **Touch it.** Clues are on real objects. No clue exists only in a menu.
2. **Fair.** Everything needed is in the room and can be learned by reasoning. A solver proves it, for every way out.
3. **Every room is a different kind of fun.** Mystery, western, technology, slapstick, a race, horror. Each has its own voice, sound and light.
4. **Worth coming back.** At least two ways out and three secrets per room, and a shelf that shows what is missing.
5. **What you can take, you can see.** Nothing is ever offered that is hidden from view, takeable things glint, and an empty drawer says so.

## The whole game
A cab leaves you at the arcade on the corner. Nobody speaks; the sign comes on. Inside, machines wake one by one and lead you to a private room, a wall of photographs of you, and a machine with no name. It pulls you in.

**Him.** Six rooms, and after each one you land back in his arcade, where he watches from the big screen. He is polite, funny and a bad loser. He comments on what you did: who you left, how many hints you took, how long you were. Half way he is found out: he is the attendant, your old partner, who built the games with you and was left behind in here eleven years ago. After that he is nervous, and the arcade turns red. He frightens and teases; there is no blood.

**You** remember nothing at first. Each room gives one memory back.

**Someone to save.** Every room has somebody stuck in it, and the harder way out saves them. Their machine then shows an open door. Leave them and a hand is pressed against the glass.

**The end.** The box opens, and you choose: walk out alone, give him the key and take his place, or hold out your hand to him. He only takes it if you saved at least four people.

**Rules.** Hints are per room (5, 3 or none). Losing a room costs its time and the hints used, not the night. It can be stopped and continued from his arcade.

In every room somebody is stuck: the caller, the town, MIRA, Mister Wobble, the last passenger, the nurse. One way out of each room takes them along. The words between rooms and the last page depend on who came out with you: everybody, some, or nobody. It ends at the black box in the arcade. After the first time, Room 614 is shuffled.

The arcade is still there to play single rooms and look for secrets.

## The arcade
| | |
|---|---|
| Cabinets | Escaping one wakes the next. The attract screens show ways out and secrets found |
| Difficulty dial | Easy 5 hints, medium 3, hard none, per escape |
| Prize shelf | 18 cubbies. Once a room is escaped, an empty one gives a nudge about where to look |
| Black box | One light per escaped room. Six open it. All 18 secrets turn it gold |

**Free play** opens for a room once it has been escaped: no clock, unlimited hints.

## The six rooms
| | Story | Ways out | Secrets |
|---|---|---|---|
| Room 614 | You left yourself the clues | Answer the call; walk away; the service shaft | Matchbook, key to 613, picture of you asleep |
| High Noon | Framed for a robbery, hanging at noon | Shoot the church bell so the deputy leaves, and ride out; or find the page and the money and signal the marshal | Gold tooth, dead man's hand, silver bullet |
| Hello, World | MIRA is afraid of being switched off | Pull her memory cores in the dark; or tune the dish and send her to a satellite | Debugging duck, floppy disk, player two |
| The Laughing Floor | A clown nobody has ever made laugh | Collect three tickets and leave through the gift shop; or find his nose, cake him, and take the slide | The gnome that moves, whoopee cushion, golden ticket |
| Ten Minutes | A runaway train and a real ten-minute clock | Fit the brake handle and stop; or uncouple the car and step off at a station that is not on the map | Gerald the rat, a token, a letter never posted |
| The Night Ward | The nurse only moves unwatched | Find the fuse and run for the lift; or give the last medicine and punch her out, so she can go home | Stopped watch, get-well card, gas mask |

## How a room should make you feel
`src/show.ts` plays the part of the person who runs a real escape room from behind the glass.
- **Pressure.** A tension level from 0 to 1 follows progress, the clock, or how close the nurse is. It drives the music, which gets louder and faster.
- **Events.** Each room has five to eight things it can do by itself, once per visit, about 20 to 50 seconds apart, closer together when tension is high. It waits for a short lull in talking, solving and handling things. Expect five to seven in a game of five minutes.
- **Body.** Slams, shots, passing trains and brakes shake the picture on a screen and buzz the controllers in a headset. The view in a headset is never moved.
- **Pay-off.** Applause and a title that teases you about how you played.

| | Mostly | Examples |
|---|---|---|
| Room 614 | Uneasy | A knock, somebody trying the handle, steps on the floor above the top floor |
| High Noon | Pressed, and funny | A real clock to noon: 20 minutes on easy, 15 on medium, 11 on hard. They forget the rope, except on hard. Hammering outside |
| Hello, World | Watched | MIRA turns the lights off to see what you do |
| The Laughing Floor | Silly, then not | Jokes with a drum, a surprise party, the lights go out and the gnome is in front of you |
| Ten Minutes | Stressed | The eastbound passes too close, the conductor asks for tickets, alarms in the last minute |
| The Night Ward | Scared | A power cut, and she is there when the light returns. The lift takes ten seconds and she hurries |

"Soften scares and sudden sounds" leaves out the scares and the shaking. "Tension music" can be switched off.

**The nurse is fair.** The longer you look at her, the longer she waits after you look away, less so on hard. The game explains this once.

**Failure is rarely the end.** If the train's clock runs out, noon strikes or the nurse reaches you, you lose moments, not progress. Free play stops the clock. "Soften scares and sudden sounds" is in the settings.

## Room 614: The Vale Hotel
The player has been here before and left the clues for themselves.

| | Beat | What happens |
|---|---|---|
| 1 | Telephone | A recorded voice: "Check the reservation. They gave you the wrong night." The card under the telephone says 8:35 PM. |
| 2 | Clock | Set it to 8:35 PM. The bedside table opens; a small key. |
| 3 | Suitcase | Ultraviolet torch, torn-out photograph, "The mirror remembers what the room forgets." |
| 4 | Mirror | Under ultraviolet: tree, moon, bird, eye. |
| 5 | Paintings | Hinged. Behind them: tree 2, moon 4, bird 9, eye 7. |
| 6 | Safe | 2497. Keycard, cassette, a photograph of a frame. |
| 7 | Frame and tape | The torn photograph fits the empty frame; a panel slides open on a cassette player. The voice is your own. "Whatever you do, do not trust the number on the next door." |
| 8 | Door | The keycard works. Every door in the hallway says 614. The lights in the hall go out, and it goes on below. |

**Three ways out.** Find the caller and bring him out, pay your bill and leave alone, or enter the safe code backwards and leave by the service shaft behind the wardrobe.

### The rest of the hotel
Three floors, joined by a stairwell and by a lift with no handle.

| | Beat | What happens |
|---|---|---|
| 9 | Hall, 6th floor | A bored night porter says good evening. Open doors: 611 and the stairs by 618. |
| 10 | 611 and 613 | A hole behind the wardrobe. Finch's room: count the birds, open his case. A lift handle and a laundry ticket. |
| 11 | Lobby | The switchboard. Finch is on line zero, a room that is not on the list. He explains the porter. |
| 12 | The staff key | It hangs on the porter's trolley. He stands by it, and cannot resist a ringing telephone: ring the bar. |
| 13 | Basement | The laundry ticket's bag holds a crowbar. Three steam valves that each move two gauges. |
| 14 | Room 0 | Boards to break. Finch, in a telephone box, on hold for nine years. |
| 15 | Goodbye | Every telephone rings. Up by lift or stairs. The whole staff, all of them the porter, stands in the lobby with signs, and the front doors are open. |

**The night porter teases and never hunts.** He keeps his distance, vanishes in a puff of paper when somebody walks up to him, cannot touch the player, and nothing he does can end the game or undo progress. He has 23 tricks (`tricks()` in `src/rooms/hotel.ts`): waving, signs, a ball, every door saying 614, a waltz with coloured lights, a parade of himself, the third floor twice. They start about once a minute and reach three or four a minute after a quarter of an hour, and the stranger ones only come later. Every trick has a caption and ends by itself. The calm setting makes them rarer.

**The stairs** join all levels, 6 to basement. Fifth to second floors are landings with shut doors. The basement flight has a staff gate until the lift is unlocked. It is one stairwell built three times and joined without a visible step. What is dropped on the stairs ends up in the lobby.

**The story is found in the hotel.** Seven things to learn (`FACTS` in `src/core/story.ts`): from the porter, from Finch, from the voice on the line and from the pictures on the stairs. The pause menu keeps them under `What I know so far`.

**Skipping ahead is allowed.** The safe accepts the right code from someone who remembers it. That suits the story, and nothing breaks.

## Decisions that differ from a literal reading of the brief
- **The player has no reflection.** A full avatar mirror is expensive on a standalone headset, and its absence is unsettling in a room about memory. It is deliberate.
- **The tape can finish out of earshot.** Walking away does not reset it, so a player is never made to wait twice.
- **The numbers behind the paintings are visible before the mirror is read.** Curious players find numbers with no order, which makes the mirror a better answer.

## Hints
H on a keyboard, A in VR. Each hint is worked out from what this player has done: it takes the shortest way out from here, names the next step, says where it is from where they stand ("Behind you, to the left, 4 steps away"), and lights it up. Paying once for a step also buys its full answer. In the arcade, a hint is free and says which cabinet or secret to try next.
