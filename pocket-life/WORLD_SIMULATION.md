# World simulation

## Time
One tick is 5 simulated seconds. Speeds: paused, 30x, 150x, 900x. A year is 12 months of 28 days; day 0 is a Monday. A new world starts on 1 May at 7:30 am. Skipping to morning simulates every tick in between. Time does not pass while the game is closed (offline progression is Milestone 5).

## Land
Heights from -5 m to 48 m; sea level is 0. Commands: raise, new land, lower, smooth, flatten, paint. After any change:
1. Trees and stones are re-seated on the ground; trees more than 0.25 m under water are lost.
2. Walking costs are rebuilt for that area.
3. People in the water move to the nearest dry ground, and routes through the area are recalculated.
4. People within 28 m who were outdoors remember it (at most once a day).

## People
Each has a home, job, shift, sleep hours, two traits (outgoing, active), two needs (food, company), relationships and memories. When an activity ends they choose the next: sleep, then work if on shift, otherwise the best-scoring option among resting, cafe, shopping, green, beach, woods, pier or visiting a friend at home. Meeting people in the same place builds a two-way relationship; at 0.5 they become friends and it enters history. If every route is cut they wait and remember being stranded.

## Newcomers, animals and buildings
A newcomer takes a home with space and usually a vacant job. A building levels its plot and clears what grew there; a road eases the ground along its line. Taking a building down rehomes its people, ends its jobs, and they remember it. Animals wander near where they were placed, keep to ground (or water, for ducks) that suits them, and rest more at night.

## Weather
Clear, cloudy, rain, storm, snow or fog, changing by itself every few hours; snow only in winter unless you ask for it. Snow settles over about two and a half hours and melts afterwards. Bad weather keeps people indoors. Rain doubles seedling growth.

## You
Food lasts about 15 hours and energy about 20. You sleep at home until 7 am, and every minute of the night is simulated. Money is whole cents and moves only between accounts in a ledger. People remember meeting you, gifts and shifts together; friendship grows at most once a day by talking, faster with gifts.

## Goals, favours and prizes
`src/sim/quests.ts` holds all of it, and `world.quests` is saved. Commands and actions call `tally(world, key)`; `judge` then compares counts with the goals and pays through the ledger. Prizes earned before you move in are kept as `owed`. Every notice goes to `listener.notice`, which the page and headset celebrate in their own way.
- **Favours:** up to three at once, from people who are awake: fetch, parcel, lost thing, trees by the door, an animal by the door. An offer lasts a day and a half, an accepted one four days. Finishing one is remembered and brings friendship.
- **Shells:** twelve, hidden from the island's seed on ground you can walk to. One that is flooded or built over moves.
- **Fish:** which one bites is decided by the simulation when you cast; the tug of war only decides whether you land it.
- **Dash:** the course is found with the residents' own path finding. Impossible times are refused.

## Money, businesses, garden and parties
- **Purses:** a resident is paid on starting work and pays on reaching the cafe or grocer, never more than they have. Only your own dealings go in the ledger; theirs show in purses, tills and a building's `sold` count.
- **Businesses** (`trade.ts`): the building keeps `yours` (step and last takings). Books close at 6 am. Income comes from real sales, tenants, animals nearby or the number of residents.
- **Garden** (`garden.ts`): beds are entities. Crops grow each minute, at 0.4 speed when dry. Rain waters them. Beds hold the ground and block building.
- **Parties** (`fete.ts`): `world.fete` is saved. While one is on, people with a free evening usually choose to go.
- **Courier** (`round.ts`): doors and time limit come from the residents' own path finding.

## Lights
Street lamps follow darkness. A building is lit when it is dark and someone inside is awake, you included. A light you switch by hand stays as you left it.

## Not simulated yet
Shop stock, resource gathering, ageing, families. Residents' needs affect choices only.
