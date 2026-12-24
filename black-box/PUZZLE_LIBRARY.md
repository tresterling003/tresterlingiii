# Puzzle library

Reusable puzzle pieces. "Varies" is what the generator may change.

| Piece | Player does | Learns or gets | Varies |
|---|---|---|---|
| Telephone message | Lift the handset | Where to look first | - |
| Document read | Pull a card out from under something | A time | Time, guest name |
| Clock set | Press HOUR and MIN until the display matches; it settles after a second | A hidden compartment | Any time on a five-minute step except 12:00 AM |
| Small lock | Touch the key to the lock | A container | Which container holds the key |
| Ultraviolet trace | Hold the torch on glass until the mark glows | An order of four symbols | Four of six symbols, any order |
| Hinged paintings | Swing a painting from the wall | A number per symbol | Which painting hangs where, digits 1-9 without repeats |
| Keypad safe | Type four digits and the check mark. Three wrong codes pause it for 8 seconds | A container | Follows from order and numbers |
| Photograph in a frame | Match a torn picture to an empty frame | A sliding panel | Where both photographs are |
| Cassette | Load it, press PLAY, listen | Powers the door | Where the tape is |
| Keycard | Hold it to the reader | The exit | Where the card is |

## Pieces from the newer rooms
| Piece | Room | Player does |
|---|---|---|
| Reach through bars | High Noon | Use a loose slat to knock a key ring off its hook |
| Letter lock | High Noon | Turn dials to a word learned from a telegraph tape |
| Shot at a distance | High Noon | Aim a revolver through a window at a bell |
| Morse key | High Noon | Tap a rhythm |
| Patch leads | Hello, World | Plug coloured leads into the right ports |
| Laser and mirror | Hello, World | Turn a mirror until the beam reaches a sensor |
| Tuning | Hello, World | Move two controls until a signal locks |
| Do the forbidden thing | The Laughing Floor | Press the button you were told not to, an exact number of times |
| Throwing | The Laughing Floor | Balls into a mouth, cake into a face |
| Repeat the tune | The Laughing Floor | Copy a music box on pipes |
| Weigh the laughs | The Laughing Floor | Find the set of objects that adds up |
| Cut the right wire | Ten Minutes | Read the rules; a wrong cut costs time |
| Clock that matters | Ten Minutes | Ten real minutes. Running out rewinds the last stretch and keeps progress |
| Overlay | The Night Ward | Stack two X-ray films to read one number |
| Watched enemy | The Night Ward | She moves only while unseen. Being caught puts you back in bed with nothing lost |
| Order from a clock | The Night Ward | Give medicines in order of the hours |

## Rules for a new piece
1. Give each step hard requirements (`requires`) and what the player must have learned (`knows`).
2. Write three hints: subtle, directional, explicit.
3. If a step uses something up, prove it cannot be wasted. The solver checks.
4. It must work by touch, by pointing and by mouse, and not depend on colour or sound alone.
