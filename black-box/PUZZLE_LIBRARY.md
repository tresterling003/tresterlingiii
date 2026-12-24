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

## Rules for a new piece
1. Give each step hard requirements (`requires`) and what the player must have learned (`knows`).
2. Write three hints: subtle, directional, explicit.
3. If a step uses something up, prove it cannot be wasted. The solver checks.
4. It must work by touch, by pointing and by mouse, and not depend on colour or sound alone.
