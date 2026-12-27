# F-04 Armour per side: own hull points for front, left, right and rear

- **Lane:** foundation
- **Depends on:** F-01, F-02. Not on F-03: it can be built with or without the barrier
- **Status of the design:** agreed. Only the assumptions 7 and 9 at the end of this file have not been put to the user yet

## Goal

Today it hardly matters which side takes the hits, as long as it is not the rear. With points of their own, the sides wear out one by one, and a tank carries its damage as a shape. The decision is **which side to show next**: turn the broken side away and give up the direction you wanted to drive in, or keep going and risk the structure.

An example with today's numbers. The left side of a Broadsword is broken. From the left, a light fighter now destroys it with 3 bolts in 1.3 s, from the untouched right it needs 9 bolts and 5.3 s. And whoever can see the left edge can hit it (R1), so turning it away only partly is not enough. So the player

- turns the left completely out of sight, instead of showing a corner,
- passes enemies on their other side and circles them clockwise, which keeps them on the right,
- drives along a wall that covers the left,
- asks a teammate to take the place on the left.

For attackers it is the mirror image: **which side do we open, and do we all aim at the same one?**

## What exists

The state of the code before step 1b.

| Today | Source |
| --- | --- |
| Damage goes shield, hull on the side that is hit, structure. What one layer does not absorb hits the next one in the same hit | `takeHit` in `src/rules/damage.ts` |
| All four sides share one pool of hull points, so it does not matter yet which of them is hit, except for the rear | `src/entities/Player.ts` (`PlayerState`), `src/entities/templates/Enemies.ts` |
| The edge of the hit area that a shot enters makes a hit a front, left, right or rear hit (R1) | `contact` in `src/rules/shots.ts` |
| A rear hit does double damage to hull and structure. Front and side are the same | `takeHit` in `src/rules/damage.ts` |
| Structure damage to a player's tank can destroy one piece of equipment. The chance is the structure lost by the hit / maximum, and every piece is as likely as the others | `takeDamage` in `src/entities/Player.ts` |
| Shield, hull, structure and heat of a player survive a room change. Enemies keep theirs because rooms that the team has left only sleep | `PlayerState` in `src/entities/Player.ts` |
| Equipment can raise the maximum of the hull, but none does. None can repair it (R8) | `hull` in `src/entities/Tank.ts`, `src/entities/StatusChanges.ts` |
| The bars show the hull as one bar (300 x 24 px). At the tank, only the orange bar at the rear says something about sides | `src/interface/PlayerPlate.ts`, `_rearBar` in `src/entities/PhysicalEntity.ts` |

## Rules

### Sides and points

- **R1** A hull has four sides: front, left, right and rear. They are the four edges of the hit area (F-01 R16), which as always is enlarged by half the thickness of the shot. A shot hits the side whose edge its centre crosses on the way in. Left and right are as seen from the tank: if the hull points to the right of the screen, left is at the top.
  - **Tank and shot both move:** the movement of the shot as seen from the tank counts. A tank that drives its front into a crossing shot, or catches up with a slow one, is hit in the front. Within a step, the hull counts with one direction, its turning does not.
  - **The shot is already inside at the start of a step,** because it was fired there or the hull has turned over it: its way as seen from the tank is extended backwards in a straight line, and the edge where this line comes in counts.
  - **The shot does not move as seen from the tank:** then there is no edge, and it counts as the front. This should hardly ever happen.
  - **Exactly at a corner,** front or rear counts, not left or right.
  - **Missiles that turn:** the step in which they get in counts, not where they came from.
  - Nothing else matters: not the turret, not the image of the shot, not who has fired it.

- **R2** Every player tank and every enemy has separate hull points for each of the four sides. The maximum of every side is a value of the type of tank or enemy. At the start, left and right are equal everywhere, but that is a value and not a rule. A hit only takes points from the side it hits.
- **R3** The order stays: shield, then the side that is hit, then structure. What one layer does not absorb hits the next one in the same hit, as today. Nothing ever carries over to another side.
- **R4** Dropped on 27 Dec 2026 (it kept the doubled damage of rear hits for the structure). A hit does the same damage from every side, to hull and structure. Only the points of the sides make a difference. So the doubled damage of F-01 R11 goes completely, for enemies, players and teammates.
- **R5** A side with 0 points is broken. Hits on it go from the shield straight to the structure. Nothing else happens to the tank.

### What stays one

- **R6** The structure is one pool for all sides, for good. In this feature the shield is one pool too, until shields get directions (see Out of scope). A tank is destroyed when the structure is at 0, even if there are sides left. Structure damage destroys equipment as today, no matter from which side.
- **R7** Nothing restores or moves hull points. The points of all four sides survive a room change, for players and for enemies in rooms that the team comes back to. A new run starts with full points.
- **R8** If equipment raises the maximum of the hull one day, the maximum of every side grows by the same percentage. Equipment that repairs has to say which side it repairs, in its own feature.
- **R9** Friendly fire keeps its factor of 0.33 and follows the same rules. Enemies follow them too, but do not act on them: they neither protect a broken side nor aim at one.
- **R10** With one player the same rules apply.

### Technical requirement

- **R11** R1 to R3, R5 and R8 can be calculated without Phaser. The points of the sides are plain numbers, so that they can be stored and later sent over a network.

## Starting values

All values are hypotheses. The front keeps the hull of today. The rear of the player tanks and the Bulwark gets **about a fifth to a third** of it, not half: the structure behind it no longer takes double damage, so the few points of the rear have to do the whole work. With these values, the numbers for the front stay exactly the same, and a tank lasts about as long from the rear as today.

| | Hull today | Front | Left, right | Rear | Why |
| --- | --- | --- | --- | --- | --- |
| Wasp | 50 | 50 | 45 | 10 | fights while circling, so it shows its sides |
| Hornet | 100 | 100 | 80 | 35 | the same, less extreme |
| Bumblebee | 65 | 65 | 50 | 15 | |
| Broadsword | 100 | 100 | 75 | 20 | a teammate's salvo in the rear stays deadly |
| Claymore | 140 | 140 | 85 | 30 | strong only where it faces. A teammate's salvo in the rear just stays deadly (19 of 20 bullets) |
| Test tank | 1000 | 1000 | 1000 | 500 | |
| Light fighter | 20 | 20 | 15 | 10 | |
| Bulwark | 450 | 450 | 300 | 160 | from behind one salvo is enough, from the side it takes a second one |

Shields and structure do not change.

**The limit of this way:** without a multiplier, the structure is the least that every side holds. Even a rear with 0 points leaves a Broadsword 50 structure. If the rear should become weaker than that, the structure has to shrink, and that weakens the front too.

### How long a fight lasts

One light fighter (20 energy every 0.67 s, all shots hit, no shield recharge) against a tank. Raw damage = shield / 1.25 + side / 0.66 + structure:

| Tank | Front | Left or right | Rear | Rear today |
| --- | --- | --- | --- | --- |
| Wasp | 14 bolts, 8.7 s | 14 bolts, 8.7 s | 11 bolts, 6.7 s | the same |
| Hornet | 14 bolts, 8.7 s | 12 bolts, 7.3 s | 9 bolts, 5.3 s | the same |
| Bumblebee (one shield generator, F-03) | 12 bolts, 7.3 s | 11 bolts, 6.7 s | 8 bolts, 4.7 s | the same |
| Broadsword | 11 bolts, 6.7 s | 9 bolts, 5.3 s | 5 bolts, 2.7 s | 6 bolts, 3.3 s |
| Claymore | 15 bolts, 9.3 s | 10 bolts, 6.0 s | 6 bolts, 3.3 s | 8 bolts, 4.7 s |

For bolts, Broadsword and Claymore get a little weaker from behind. The multipliers of energy and bullets against the hull differ, so one value cannot keep both. Here the bullets of teammates decide.

The Bulwark, all shots hitting (what that takes with the Laser Shotgun: F-01, Hit area):

| Weapon | Front | Left or right (new) | Rear |
| --- | --- | --- | --- |
| Heavy autocannon | 31 bullets, 6.4 s | 23 bullets, 6.2 s | 16 bullets, 0.5 s |
| Multi Laser (Wasp) | 14 triggers, 20 s | 10 triggers, 12.5 s | 6 triggers, 5.0 s (today 7, 6.9 s) |
| Laser Shotgun (Hornet) | 8 triggers, 4.7 s | 6 triggers, 3.3 s | 4 triggers, 2.0 s |
| SML-1 (Bumblebee) | 20 missiles, 28.5 s | 15 missiles, 21 s | 10 missiles, 13.5 s |

A light fighter still takes 4 bolts from the front or side and 3 from the rear. Bullets of a teammate's heavy autocannon (20 per salvo) that destroy a tank:

| Tank | Front | Left or right | Rear |
| --- | --- | --- | --- |
| Broadsword | 27 | 23 | 14 |
| Claymore | 37 | 28 | 19 |

### What the edge decides

The user wants the side that is actually hit to take the damage. With the direction of flight alone (F-01 R10), a bolt that scrapes along the left edge would cost the front points.

- **The tables above** assume that all shots hit the same side. That is right for a shooter straight in front of it, also with spread.
- **Shots at the centre** change sides at 42 to 48 degrees, depending on the shape of the tank (Bulwark 45, light fighter 55). With all other shots, more and more of them hit the next side the further the tank turns.
- **One salvo from behind** destroys a Bulwark if 16 of 20 bullets hit the rear. Aimed at its centre, that works up to 39 degrees off straight behind at 100 px, 31 at 200 px and 24 at 300 px. Whoever is further round can aim at the rear edge, but sees less and less of it: at 60 degrees, 37 % of what is visible of the Bulwark, exactly from the side nothing.
- **Showing a corner** protects a tank that is not hit exactly in the centre, for example because it moves. If hits are spread evenly over a Broadsword that is turned by 30 degrees, 61 % land in the front and 39 % in the side. It then takes 315 raw damage instead of 202. If that makes the game too easy, turn the points of the sides first.

### Does the game get easier?

Raw energy damage that a tank takes until it is destroyed, today and with F-04:

| Where the hits land | Broadsword | Claymore | Wasp |
| --- | --- | --- | --- |
| all in the front | 202, the same | 282, the same | 271, the same |
| all in one side | 202 to 164 (-19 %) | 282 to 199 (-30 %) | 271 to 263 (-3 %) |
| all in the rear | 101 to 80 (-20 %) | 141 to 115 (-18 %) | 215 to 210 (-2 %) |
| 60 % front, 15 % each side, 10 % rear | 183 to 331 (+81 %) | 257 to 468 (+82 %) | 261 to 340 (+30 %) |

So nobody gets sturdier by standing still. Whoever spreads the hits lasts longer, most of all the tanks without a shield. **That is on purpose:** it is the reward for turning in time, and there is no repair between the rooms. Enemies hardly profit, because they always turn their front to their target. If the game gets too easy, turn the points of all sides of the player tanks first, to 80 %.

**Spinning on the spot** spreads the hits evenly and the turret stays on its target meanwhile (F-01 R2). A Broadsword then takes about 340 instead of the 202 of its front alone, because the rear breaks early. Turning only when a side is used up is clearly better, at most 459, and spinning means standing in the fire without the hull weapons. It is no dominant answer on paper, but see the playtest questions.

### What it means for a team

- **Aim at the same side.** Two salvos of 20 bullets into the front of a Bulwark destroy it, as today. One into the front and one into the left do not: the front has 75 of 450 points left, the left is broken, the structure is at 40 of 100.
- **Getting behind it stays the best answer:** 16 bullets, one salvo. The one in front only has to keep it busy (F-02).
- **Changing places:** a tank with a broken front is a reason for another one to go first.

## Feedback

Simple shapes, no new pictures. The same colours in the bars and at the tank: **green** above 50 % of the maximum, **yellow** from 50 %, **red** from 25 %. A broken side is not a colour but **a hole**.

### At the tank: a frame of four strokes

- Every player tank and every visible enemy has four straight strokes around it, one along each edge of the hull. They turn with the hull. The corners are open, so the frame also shows where one side ends and the next begins (R1).
- A stroke is 4 px thick, with a thin dark outline. Its middle is 9 px outside the edge of the picture, so that 1 px stays free next to a glow of 5 px. It is 8 px shorter than that edge.
- The stroke of a broken side is missing. So a glance at the frame tells where to aim and which side to hide, on the own tank, on teammates and on enemies, without looking at the bars.
- The stroke of the side that is hit flashes white for 200 ms if the hit gets through the shield. If the side is broken, the stroke appears in white for that time. With R1, it is the stroke that the shot has crossed.
- **Shield and sides are told apart by shape, place and colour:** the shield is a soft blue glow directly at the tank, all around, and gets weaker (F-01). The sides are hard strokes outside of it, never blue, and disappear one by one.
- The orange bar at the rear stays, because it shows where the rear of an enemy is. It moves 6 px inwards, onto the picture, like a tail light. Otherwise it would look like a stroke when the rear is broken. Its flash (F-01) goes: the stroke of the rear flashes instead, like all others.
- The burst at the point of impact, today for hits in the rear, now appears for every hit that reaches the structure, from any side, and only for those. So a burst always means "that hurt".

**Why no ring any more:** its radius of 42 px came from the circle of the shield. That circle is gone because it did not match the hull. A ring would again be a shape that shots cross without hitting, and at 48 px (F-01 R8) it would reach almost to the centre of the next tank. The strokes of two large tanks in contact cover the edge of the other picture by 4 to 8 px. **Why not one outline for shield and sides:** they would share the same few px, and a little shield would hide a broken side.

### In the bars: the tank from above

The block of 300 x 78 px keeps its size and place, so heat, abilities and weapons do not move, with or without the barrier of F-03.

- **On the left, the hull as a plan of 78 x 78 px,** front at the top, in the three rows of today: the front (78 x 24 px), below it left and right (37 x 24 px each), below them the rear (78 x 24 px). Each field is a small hull bar: it is filled by its share, has the colour of its state and shows the points left as a number. The number is rounded up, so "0" always means broken. Colours follow the exact points.
- A broken side is black with a red frame and "0". When a side breaks, its field blinks red for 1 s.
- **To the right of it, shield above structure,** 219 px wide and 37 px high each, with the numbers as today.

## What changes in F-01 and F-02

To be noted there when F-04 is built:

| Rule or criterion | Change |
| --- | --- |
| F-01 R10 and its criterion, the sentence about sides in R16 | replaced by R1 here: the edge decides (from step 0 on), and left and right are told apart (from step 1 on) |
| F-01 R11 | dropped, also the doubled chance to lose equipment. The rear is weak because it has few points (R2 here). In its example the rear loses 10.6 instead of 21.1 |
| F-01 R12 | only the factor of 0.33 is left. A hit of a teammate takes as many points from the rear as from the front, but the rear has far fewer. The number of bullets stays |
| F-01, criteria for R11 and R12 | 20 energy at 5 shield take 10.6 points from the rear, as from the front (before: 21.1). A teammate's bullet takes 6.2 (before: 12.4) |
| F-01, run or reverse | damage per distance is no longer factor / speed. For a Broadsword without a shield, running costs 202 / 80 = 2.5 of what facing costs, reversing 1.7. So backing off stays the answer for bare armour |
| F-01, rear arc, rear factor and tables for the rear | replaced by the values and tables above |
| F-01, feedback and its criterion | the rear bar moves onto the picture and no longer flashes, the burst only for hits on the structure |
| F-01, playtest questions | instead of the rear arc and factor, turn the points of the rear |
| F-02, criterion for F-01 R12 | 6.2 instead of 12.4 in the rear |
| F-02, "Why enemies keep their target" | Multi Laser from behind 5.0 s instead of 6.9 |

## Out of scope

- Equipment that belongs to a side and is lost with it. A likely next step, because hardpoints already have a position.
- Repair, armour plates or other equipment for the hull, moving points between sides.
- **Shields per side:** wanted by the user, later. Nothing is built for them now, but the side of a hit has to be known before the shield is calculated, so that the order of R3 can stay. The glow would then have to show four sides. The strokes stay as they are, because they only stand for the hull.
- **Glancing hits:** wanted by the user, later. A hit at a flat angle might bounce off without damage or do less, because sloped armour is more effective. R1 prepares that: it tells the edge, and so the angle to it. If shots came evenly from everywhere, 13 % would hit flatter than 30 degrees to the edge. R4 then means "the same damage from every side at the same angle".
- Structure per side (the user does not want it), other effects of a broken side (slower, hotter).
- Enemies that hide a broken side, aim at one or get around a tank.
- Points of the turret, other hit areas (F-01 R16).
- Values for armour in the tank selection, sound.

### Size

Foundation lane, four steps that each leave the game playable:

0. **The edge:** R1 decides the side of a hit, still with front, side and rear, one pool for the hull and the rear factor of F-01.
1. **The rules:** four sides with their points for players and enemies, kept between rooms (R1 to R11). The hull bar shows the side with the lowest share meanwhile.
2. **The bars:** the plan of the hull for up to three players.
3. **The frame:** strokes, flash, burst.

## Acceptance criteria

A "bolt" is a shot of the light laser (20 energy), a "bullet" one of the autocannon (15 physical). If nothing else is said, the target has no shield, full points and its hull at 0 degrees. Points may deviate by 0.1.

For the rule checks of R1: a bolt (9 px thick) and a standing Broadsword (38 x 34 px) with its hull at 0 degrees, so the edges are 23.5 px in front of and behind the centre and 21.5 px beside it. Angles are the direction of flight, 0 is to the right, 90 is down. Everything gives the same if it is turned together with the hull to 30, 90, 170 and -100 degrees. In step 0, left and right are both "side".

- [ ] R1, at the centre: shots flying at 0, 42 and -42 degrees hit the rear, at 43, 90 and 137 the left, at -43, -90 and -137 the right, at 138, -138 and 180 the front. At a light fighter (22 x 36 px), 55 is still the rear and 56 the left.
- [ ] R1, flat hits: a shot flying at 170 degrees that crosses the left edge 10 px behind the front corner hits the left. One at the same angle that crosses the front edge 10 px beside that corner hits the front.
- [ ] R1, corner: a shot flying at 135 degrees exactly through the front left corner hits the front, one at 45 degrees exactly through the rear left corner the rear.
- [ ] R1, already inside: a shot that starts 10 px in front of the centre hits the front when flying at 180 or 135 degrees, the left at 90 and the right at -90.
- [ ] R1, both move: a bolt (400 px/s) flies at 90 degrees. When it is level with the left edge, it is 2.5 px in front of the front edge. It misses the standing Broadsword, and hits the front of one that drives forwards at 65 px/s. The same with steps of 1/30, 1/60 and 1/144 s.
- [ ] R1, slow shots: a shot that flies at 0 degrees with 50 px/s in front of a Broadsword that drives forwards at 65 px/s hits the front. One inside the hit area that moves exactly with the tank also counts as the front.
- [ ] R1, turning: while the hull of a regular tank turns, the length of a step only changes the side of shots whose line of flight passes close to a corner: within 2.5 px with 60 and 144 steps per second, within 3.5 px with 30. A flat one can still come in further away from that corner.
- [ ] R1, in the game: on a Broadsword that faces right, a bolt that comes from the top of the screen takes points from the left, also with the turret turned away. A bolt that flies at 30 degrees to its hull and enters through the left edge takes points from the left, although it comes from behind. A missile that curves into the rear takes points from the rear.
- [ ] R2: a bolt takes 13.2 points from the side it hits, the same on all four sides of a Broadsword, and nothing from the others or the structure.
- [ ] R3: with 5 shield, a bolt takes 10.6 points from the side it hits, also in the rear. With 5 points left on the left side, a bolt from the left breaks it and takes 12.4 structure.
- [ ] No doubled damage: with 5 points left in the rear, a bolt from behind breaks it and takes 12.4 structure, as on every other side. The chance that it destroys equipment is the same too.
- [ ] R5: with the left side broken, a bolt from the left takes 20 structure and one from the right takes 13.2 points from the right and no structure. 3 bolts from the left destroy the Broadsword.
- [ ] Values: 31 bullets into the front, 23 into the left or right and 16 into the rear destroy the Bulwark. For bullets of teammates it is 27, 23 and 14 for the Broadsword, 37, 28 and 19 for the Claymore. The tables above are covered by rule checks for all tanks.
- [ ] Team: 40 bullets into the front destroy a Bulwark. 20 into the front and 20 into the left leave 75 points in the front, 0 on the left and 40 structure.
- [ ] R6: with all sides full, a tank with 0 structure is destroyed. With all sides broken and structure left, it is not. Structure damage from each side can destroy equipment, with the chance of today.
- [ ] R7: four different values are the same in the next room and after the way back. A Bulwark that has lost its left side is still without it when the team returns. After a defeat, the new run starts with full sides.
- [ ] R8, rule check: 10 % more hull makes 100 / 75 / 20 into 110 / 82.5 / 22.
- [ ] R9: enemies do what they do today. The tests of F-01 and F-02 that are not about hull points or the side of a hit pass with the same expectations.
- [ ] Bars: four fields with the right numbers for one, two and three players. Heat, abilities and weapons are where they are today, and nothing overlaps, also with 140 points and with the test tank. Of 100 points, 51 are green, 50 yellow, 25 red, 0 black with a red frame. 0.4 points are shown as "1", "0" only appears on a broken side. A hit only redraws the field of its side.
- [ ] Frame: all four strokes on players and visible enemies, none on enemies that the player cannot see. They turn with the hull and do not touch the glow of the shield. A broken side has no stroke, also after a room change. The stroke of the side that is hit flashes for 200 ms (40 ms tolerance), a hit that the shield absorbs flashes nothing.
- [ ] Burst: for hits on the structure from every side. Not for a hit that only takes hull points, also not in the rear. The orange bar no longer flashes.
- [ ] In Firefox, colours and holes can be told apart on the floor of the rooms, next to all three player colours, with a full shield, and on two tanks 48 px apart.
- [ ] Room 1 can be played with all five regular tanks, and with three players, without errors in the browser.

## Playtest questions

Only after F-01 and F-02 have been played, because their questions about rear and facing come first.

**Alone,** room 1 and 2 with the Broadsword, then the Wasp:

| Question | If not, turn first |
| --- | --- |
| Did you turn a side away because it was weak, or drive another way round because of it? | the sides, down to half of the front: they are used up earlier |
| Did the side that you saw being hit always lose the points? | length and width of that tank (F-01 R16), by 4 px |
| Did you see at the tank which side was weak, without looking down at the bars? | strokes thicker (4 to 6 px), then yellow already from 66 % |
| Is it still as dangerous as before to face several enemies? Compare with the game after the smaller hit areas (F-01 R16): on their own they already let a tank last about a third longer | all sides of the player tanks, to 80 % |
| Is getting behind an enemy still worth it, and do you still fear for your own rear? | the points of the rear, down to 0 at most. If that is not enough, the structure |
| Can you tell shield and sides apart at a glance, also at an enemy in a fight? | the distance of the strokes from the picture, 9 to 12 px, then a weaker glow |
| Did you only turn when it mattered, instead of spinning all the time? | the sides, down to half of the front: spinning shows them half of the time |

**With two,** Broadsword and Claymore:

| Question | If not, turn first |
| --- | --- |
| Did you agree on a side to shoot at, or change places because one of you had a broken front? | the front of the Bulwark, 450 to 600: aiming at different sides then costs more |

## Assumptions to confirm

Decided without the user, chosen so that they are easy to change.

| # | Assumption | Alternative and what it affects |
| --- | --- | --- |
| 7 | Enemies have sides too, but do not act on them (R9) | they turn away their broken side: a feature of its own |
| 9 | The plan in the bars always shows the front at the top | it turns with the tank: matches the screen, but the numbers are hard to read |

**Decided by the user on 27 Dec 2026:**

- number 1: the front keeps the points of today, so the tank as a whole has more;
- number 2: front, left, right and rear each have their own points (R1, R2);
- number 3: the same damage from all sides, no doubling at all (R4 dropped). The points per side take the place of multipliers;
- number 4: these points are set per tank (R2). The values themselves are placeholders;
- number 5: a broken side only exposes the structure (R5);
- number 6: the structure has no directions. Shields will get them, but not in this feature (R6);
- number 8: four strokes around every tank, and a small plan of the tank with four numbers in the bars (Feedback);
- the side that is actually hit takes the damage, so the edge decides (R1);
- this feature comes before enemies that aim ahead.
