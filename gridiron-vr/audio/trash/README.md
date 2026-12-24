# Sideline trash talk voices

The other team's bench yells back when you walk over and talk trash (see `js/game/trashtalk.js`).
Without recordings it's a group roar. To use real voices:

1. Record short clips (1 to 3 seconds) of a group of people yelling: "Ohhhh!", "Get outta here!",
   "Scoreboard!", laughing, booing. Several people at once sounds best. Keep them clean.
2. Save them here as `.mp3` (or `.ogg` / `.wav`), for example `bench1.mp3`.
3. List them in `clips.json`: `["bench1.mp3", "bench2.mp3"]`.

A random clip plays each time. Only use recordings you made or that are free to use (CC0).
