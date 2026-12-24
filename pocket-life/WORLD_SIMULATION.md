# World simulation

## Time
One tick is 5 simulated seconds. Speeds: paused, 30x, 150x, 900x. A year is 12 months of 28 days; day 0 is a Monday. A new world starts on 1 May at 7:30 am. Skipping to morning simulates every tick in between. Time does not pass while the game is closed (offline progression is Milestone 5).

## Land
Heights from -5 m to 48 m; sea level is 0. Commands: raise, lower, smooth, flatten, paint. After any change:
1. Trees and stones are re-seated on the ground; trees more than 0.25 m under water are lost.
2. Walking costs are rebuilt for that area.
3. People in the water move to the nearest dry ground, and routes through the area are recalculated.
4. People within 28 m who were outdoors remember it (at most once a day).

## People
Each has a home, job, shift, sleep hours, two traits (outgoing, active), two needs (food, company), relationships and memories. When an activity ends they choose the next: sleep, then work if on shift, otherwise the best-scoring option among resting, cafe, shopping, green, beach, woods, pier or visiting a friend at home. Meeting people in the same place builds a two-way relationship; at 0.5 they become friends and it enters history. If every route is cut they wait and remember being stranded.

## Lights
Street lamps follow darkness. A building is lit when it is dark and someone inside is awake.

## Not simulated yet
Money, goods, shop stock, building, resource gathering, conversation, ageing, families, weather. Needs affect choices only; nothing is bought or eaten.
