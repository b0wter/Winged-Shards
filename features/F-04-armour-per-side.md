# F-04 Armour per side: own hull points for front, left, right and rear

- **Lane:** foundation
- **Depends on:** F-01, F-02. Not on F-03: it can be built with or without the barrier
- **Status of the design:** draft. Buildable as it is, on the assumptions at the end of this file, which the user has not confirmed yet

## Goal

Today it hardly matters which side takes the hits, as long as it is not the rear. With points of their own, the sides wear out one by one, and a tank carries its damage as a shape. The decision is **which side to show next**: turn the broken side away and give up the direction you wanted to drive in, or keep going and risk the structure.

An example with today's numbers. The left side of a Broadsword is broken. From the left, a light fighter now destroys it with 3 bolts in 1.3 s, from the untouched right it needs 9 bolts and 5.3 s. So the player

- passes enemies on their other side and circles them clockwise, which keeps them on the right,
- drives along a wall that covers the left,
- asks a teammate to take the place on the left.

For attackers it is the mirror image: **which side do we open, and do we all aim at the same one?**

## What exists

| Today | Source |
| --- | --- |
| Damage goes shield, hull, structure. What one layer does not absorb hits the next one in the same hit | `src/rules/damage.ts:81-101` |
| The direction of flight against the direction of the hull makes a hit a front, side or rear hit. Left and right are not told apart | `src/rules/damage.ts:68-75` |
| A rear hit does double damage to hull and structure. Front and side are the same | `src/rules/damage.ts:83-86` |
| Structure damage to a player's tank can destroy one piece of equipment. The chance is the structure lost by the hit / maximum, and every piece is as likely as the others | `src/entities/Player.ts:218-237` |
| Shield, hull, structure and heat of a player survive a room change. Enemies keep theirs because rooms that the team has left only sleep | `src/entities/Player.ts:261-283` |
| Equipment can raise the maximum of the hull, but none does. None repairs it either | `src/entities/Tank.ts:46-48` |
| The bars show the hull as one bar (300 x 24 px). At the tank, only the orange bar at the rear says something about sides | `src/interface/PlayerPlate.ts:47-68`, `src/entities/PhysicalEntity.ts:116-118` |

## Rules

### Sides and points

- **R1** A hull has four sides: front, left, right and rear, 90 degrees each. The direction of flight decides which one is hit, as in F-01 R10. New is that side hits are split. The angle is direction of flight minus direction of the hull, clockwise, from -180 to 180:

  | Angle | Side |
  | --- | --- |
  | -45 to 45, inclusive | rear |
  | more than 45, less than 135 | left, the shot flies from left to right |
  | more than -135, less than -45 | right |
  | the rest, including 135, -135 and 180 | front |

- **R2** Every player tank and every enemy has separate hull points for each of the four sides. Left and right have the same maximum. A hit only takes points from the side it hits.
- **R3** The order stays: shield, then the side that is hit, then structure. What one layer does not absorb hits the next one in the same hit, as today. Nothing ever carries over to another side.
- **R4** The doubled damage of rear hits (F-01 R11) no longer applies to the hull. The rear has half the points of the front instead. For the structure it stays: a hit in the rear does double damage to it, also with what the rear leaves over.
- **R5** A side with 0 points is broken. Hits on it go from the shield straight to the structure. Nothing else happens to the tank.

### What stays one

- **R6** Shield and structure stay one pool each, for all sides. A tank is destroyed when the structure is at 0, even if there are sides left. Structure damage destroys equipment as today, no matter from which side.
- **R7** Nothing restores or moves hull points. The points of all four sides survive a room change, for players and for enemies in rooms that the team comes back to. A new run starts with full points.
- **R8** If equipment raises the maximum of the hull one day, the maximum of every side grows by the same percentage. Equipment that repairs has to say which side it repairs, in its own feature.
- **R9** Friendly fire keeps its factor of 0.33 and follows the same rules. Enemies follow them too, but do not act on them: they neither protect a broken side nor aim at one.
- **R10** With one player the same rules apply.

### Technical requirement

- **R11** R1 to R5 and R8 can be calculated without Phaser. The points of the sides are plain numbers, so that they can be stored and later sent over a network.

## Starting values

All values are hypotheses. The front keeps the hull of today, the rear gets half of it. Because the rear also keeps the doubled damage to the structure, **every number of F-01 for front and rear stays exactly the same**: (hull / 2) + (structure / 2) is what the doubled damage amounts to today.

| | Hull today | Front | Left, right | Rear | Why this side value |
| --- | --- | --- | --- | --- | --- |
| Wasp | 50 | 50 | 45 | 25 | fights while circling, so it shows its sides |
| Hornet | 100 | 100 | 80 | 50 | the same, less extreme |
| Bumblebee | 65 | 65 | 50 | 32.5 | exactly half in the rear, shown as 33 |
| Broadsword | 100 | 100 | 75 | 50 | the middle |
| Claymore | 140 | 140 | 85 | 70 | strong only where it faces |
| Test tank | 1000 | 1000 | 1000 | 500 | as today |
| Light fighter | 20 | 20 | 15 | 10 | |
| Bulwark | 450 | 450 | 300 | 225 | a side attack is worth it, but still needs a second salvo |

Shields and structure do not change.

### How long a fight lasts

One light fighter (20 energy every 0.67 s, all shots hit, no shield recharge) against a tank. Raw damage = shield / 1.25 + side / 0.66 + structure (half of it from the rear):

| Tank | Front | Left or right | Rear |
| --- | --- | --- | --- |
| Wasp | 14 bolts, 8.7 s | 14 bolts, 8.7 s | 11 bolts, 6.7 s |
| Hornet | 14 bolts, 8.7 s | 12 bolts, 7.3 s | 9 bolts, 5.3 s |
| Bumblebee (two shield generators) | 16 bolts, 10.0 s | 15 bolts, 9.3 s | 12 bolts, 7.3 s |
| Broadsword | 11 bolts, 6.7 s | 9 bolts, 5.3 s | 6 bolts, 3.3 s |
| Claymore | 15 bolts, 9.3 s | 10 bolts, 6.0 s | 8 bolts, 4.7 s |

The Bulwark, all shots hitting (what that takes with the Laser Shotgun: F-01, Hit area):

| Weapon | Front | Left or right (new) | Rear |
| --- | --- | --- | --- |
| Heavy autocannon | 31 bullets, 6.4 s | 23 bullets, 6.2 s | 16 bullets, 0.5 s |
| Multi Laser (Wasp) | 14 triggers, 20 s | 10 triggers, 12.5 s | 7 triggers, 6.9 s |
| Laser Shotgun (Hornet) | 8 triggers, 4.7 s | 6 triggers, 3.3 s | 4 triggers, 2.0 s |
| SML-1 (Bumblebee) | 20 missiles, 28.5 s | 15 missiles, 21 s | 10 missiles, 13.5 s |

A light fighter still takes 4 bolts from the front or side and 3 from the rear. Bullets of a teammate's heavy autocannon (20 per salvo) that destroy a tank:

| Tank | Front | Left or right | Rear |
| --- | --- | --- | --- |
| Broadsword | 27 | 23 | 14 |
| Claymore | 37 | 28 | 19 |

### Does the game get easier?

Raw energy damage that a tank takes until it is destroyed, today and with F-04:

| Where the hits land | Broadsword | Claymore | Wasp |
| --- | --- | --- | --- |
| all in the front | 202, the same | 282, the same | 271, the same |
| all in one side | 202 to 164 (-19 %) | 282 to 199 (-30 %) | 271 to 263 (-3 %) |
| all in the rear | 101, the same | 141, the same | 215, the same |
| 60 % front, 15 % each side, 10 % rear | 183 to 336 (+83 %) | 257 to 470 (+83 %) | 261 to 345 (+32 %) |

So nobody gets sturdier by standing still. Whoever spreads the hits lasts longer, most of all the tanks without a shield. **That is on purpose:** it is the reward for turning in time, and there is no repair between the rooms. Enemies hardly profit, because they always turn their front to their target. If the game gets too easy, turn the points of all sides of the player tanks first, to 80 %.

**Spinning on the spot** spreads the hits evenly and the turret stays on its target meanwhile (F-01 R2). A Broadsword then takes 403 instead of 202. Turning only when a side is used up is better, about 480 to 500, and spinning means standing in the fire without the hull weapons. It is no dominant answer on paper, but see the playtest questions.

### What it means for a team

- **Aim at the same side.** Two salvos of 20 bullets into the front of a Bulwark destroy it, as today. One into the front and one into the left do not: the front has 75 of 450 points left, the left is broken, the structure is at 40 of 100.
- **Getting behind it stays the best answer:** 16 bullets, one salvo. The one in front only has to keep it busy (F-02).
- **Changing places:** a tank with a broken front is a reason for another one to go first.

## Feedback

Simple shapes, no new pictures. The same colours in the bars and at the tank: **green** above 50 % of the maximum, **yellow** from 50 %, **red** from 25 %. A broken side is not a colour but **a hole**.

### At the tank: a ring with four arcs

- Every player tank and every visible enemy has four arcs around it, radius 42 px, 4 px thick, thin dark outline. They lie outside of the circle of the shield and turn with the hull. Each arc covers its 90 degrees, minus a small gap to the next one. So the ring also shows where one side ends and the next begins (R1).
- The arc of a broken side is missing. So a glance at the ring tells where to aim and which side to hide, on the own tank, on teammates and on enemies, without looking at the bars.
- The arc that is hit flashes white for 200 ms if the hit gets through the shield. If the side is broken, the arc appears in white for that time.
- The orange bar at the rear stays with its flash (F-01), because it shows where the rear of an enemy is.
- The burst at the point of impact, today only for hits in the rear, also appears for every hit that reaches the structure. So a burst always means "that hurt".

### In the bars: the tank from above

The block of 300 x 78 px keeps its size and place, so heat, abilities and weapons do not move, with or without the barrier of F-03.

- **On the left, the hull as a plan of 78 x 78 px,** front at the top, in the three rows of today: the front (78 x 24 px), below it left and right (37 x 24 px each), below them the rear (78 x 24 px). Each field is a small hull bar: it is filled by its share, has the colour of its state and shows the points left as a number. The number is rounded up, so "0" always means broken. Colours follow the exact points.
- A broken side is black with a red frame and "0". When a side breaks, its field blinks red for 1 s.
- **To the right of it, shield above structure,** 219 px wide and 37 px high each, with the numbers as today.

## What changes in F-01 and F-02

To be noted there when F-04 is built:

| Rule or criterion | Change |
| --- | --- |
| F-01 R10 | left and right are told apart (R1 here) |
| F-01 R11 | the doubled multiplier only applies to the structure (R4 here). In its example the rear loses 10.6 instead of 21.1 |
| F-01 R12 | a hit of a teammate takes as many points from the rear as from the front, but the rear has half of them. The number of bullets stays |
| F-01, criteria for R11 and R12 | 20 energy at 5 shield take 10.6 points from the rear, as from the front (before: 21.1). A teammate's bullet takes 6.2 (before: 12.4) |
| F-02, criterion for F-01 R12 | 6.2 instead of 12.4 in the rear |

## Out of scope

- Equipment that belongs to a side and is lost with it. A likely next step, because hardpoints already have a position.
- Repair, armour plates or other equipment for the hull, moving points between sides.
- Shields per side, structure per side, other effects of a broken side (slower, hotter).
- Enemies that hide a broken side, aim at one or get around a tank.
- Points of the turret, the point of impact instead of the direction of flight, other hit areas (F-01 R16).
- Values for armour in the tank selection, sound.

### Size

Foundation lane, three steps that each leave the game playable:

1. **The rules:** four sides with their points for players and enemies, kept between rooms (R1 to R11). The hull bar shows the side with the lowest share meanwhile.
2. **The bars:** the plan of the hull for up to three players.
3. **The ring:** arcs, flash, burst.

## Acceptance criteria

A "bolt" is a shot of the light laser (20 energy), a "bullet" one of the autocannon (15 physical). If nothing else is said, the target has no shield, full points and its hull at 0 degrees. Points may deviate by 0.1.

- [ ] R1, rule check: with the hull at 0 degrees, shots flying at 0, 45 and -45 degrees hit the rear, at 46, 90 and 134 the left, at -46, -90 and -134 the right, at 135, -135 and 180 the front. The same relative to any other direction of the hull, also across 180 / -180 degrees. The turret does not change this.
- [ ] R1, in the game: on a Broadsword that faces right, a bolt that comes from the top of the screen takes points from the left.
- [ ] R2: a bolt takes 13.2 points from the side it hits, the same on all four sides of a Broadsword, and nothing from the others or the structure.
- [ ] R3: with 5 shield, a bolt takes 10.6 points from the side it hits, also in the rear. With 5 points left on the left side, a bolt from the left breaks it and takes 12.4 structure.
- [ ] R4: with 5 points left in the rear, a bolt from behind takes 24.8 structure.
- [ ] R5: with the left side broken, a bolt from the left takes 20 structure and one from the right takes 13.2 points from the right and no structure. 3 bolts from the left destroy the Broadsword.
- [ ] Values: 31 bullets from the front, 23 from the left or right and 16 from the rear destroy the Bulwark. For bullets of teammates it is 27, 23 and 14 for the Broadsword, 37, 28 and 19 for the Claymore. The tables above are covered by rule checks for all tanks.
- [ ] Team: 40 bullets into the front destroy a Bulwark. 20 into the front and 20 into the left leave 75 points in the front, 0 on the left and 40 structure.
- [ ] R6: with all sides full, a tank with 0 structure is destroyed. With all sides broken and structure left, it is not. Structure damage from each side can destroy equipment, with the chance of today.
- [ ] R7: four different values are the same in the next room and after the way back. A Bulwark that has lost its left side is still without it when the team returns. After a defeat, the new run starts with full sides.
- [ ] R8, rule check: 10 % more hull makes 100 / 75 / 50 into 110 / 82.5 / 55.
- [ ] R9: enemies do what they do today. The tests of F-01 and F-02 that are not about hull points pass with the same expectations.
- [ ] Bars: four fields with the right numbers for one, two and three players. Heat, abilities and weapons are where they are today, and nothing overlaps, also with 140 points and with the test tank. Of 100 points, 51 are green, 50 yellow, 25 red, 0 black with a red frame. 0.4 points are shown as "1", "0" only appears on a broken side. A hit only redraws the field of its side.
- [ ] Ring: all four arcs on players and visible enemies, none on enemies that the player cannot see. They turn with the hull. A broken side has no arc, also after a room change. The arc that is hit flashes for 200 ms (40 ms tolerance), a hit that the shield absorbs flashes nothing.
- [ ] Burst: for hits in the rear that get through the shield, and for hits on the structure from every side. Not for a hit in the front that only takes hull points.
- [ ] In Firefox, colours and holes can be told apart on the floor of the rooms, next to all three player colours and with a full shield.
- [ ] Room 1 can be played with all five regular tanks, and with three players, without errors in the browser.

## Playtest questions

Only after F-01 and F-02 have been played, because their questions about rear and facing come first.

**Alone,** room 1 and 2 with the Broadsword, then the Wasp:

| Question | If not, turn first |
| --- | --- |
| Did you turn a side away because it was weak, or drive another way round because of it? | the sides, down to half of the front: they are used up earlier |
| Did you see at the ring which side was weak, without looking down at the bars? | ring thicker (4 to 6 px), then yellow already from 66 % |
| Is it still as dangerous as before to face several enemies? Compare with the game after the smaller hit areas (F-01 R16), they make it easier on their own | all sides of the player tanks, to 80 % |
| Does it look wrong when a shot crosses the ring (42 px) but misses the tank (20 px)? | the ring closer to the picture, together with the circle of the shield. Not the hit area |
| Did you only turn when it mattered, instead of spinning all the time? | the rear, down to a third of the front: spinning shows it for a quarter of the time |

**With two,** Broadsword and Claymore:

| Question | If not, turn first |
| --- | --- |
| Did you agree on a side to shoot at, or change places because one of you had a broken front? | the front of the Bulwark, 450 to 600: aiming at different sides then costs more |

## Assumptions to confirm

Decided without the user, chosen so that they are easy to change.

| # | Assumption | Alternative and what it affects |
| --- | --- | --- |
| 1 | The front keeps the points of today, so the tank as a whole has more. Whoever spreads the hits lasts up to 83 % longer (table above) | divide the points of today among the sides: the same total, but a fight face to face gets much shorter, and the numbers of F-01 no longer hold |
| 2 | Left and right have separate points (R1, R2) | one pool for both: less to look at, but "turn the other side" is no longer a choice, only "front or not" |
| 3 | The rear has half the points, and only the structure still takes double damage there (R4) | no doubling at all: one rule less, but getting behind an enemy is worth less, and a teammate's salvo in the rear may no longer be deadly |
| 4 | The sides get a strength of their own per tank: light tanks even, the Claymore strong in front only | the same percentages for all: simpler, but the tanks play more alike |
| 5 | A broken side has no effect except that the structure is open (R5) | it also slows the tank down or costs equipment: harder, and needs its own feedback |
| 6 | Shield and structure stay one pool (R6) | shields per side: closer to MechWarrior-like games, but a second set of four values to read |
| 7 | Enemies have sides too, but do not act on them (R9) | they turn away their broken side: a feature of its own |
| 8 | A ring at every tank, enemies included | only in the bars: a calmer picture, but the players have to look away from the fight, and enemies cannot be read at all |
| 9 | The plan in the bars always shows the front at the top | it turns with the tank: matches the screen, but the numbers are hard to read |
