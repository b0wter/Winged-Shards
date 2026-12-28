# F-04 Armour per side: own hull points for front, left, right and rear

- **Lane:** foundation
- **Depends on:** F-01, F-02. Not on F-03: it can be built with or without the barrier
- **Status of the design:** agreed. The user has not confirmed the assumptions at the end of this file yet

## Goal

Today it hardly matters which side takes the hits, as long as it is not the rear. With points of their own, the sides wear out one by one, and a tank carries its damage as a shape. The decision is **which side to show next**: turn the broken side away and give up the direction you wanted to drive in, or keep going and risk the structure.

An example with the starting values. The left side of a Broadsword is broken. From the left, a light fighter now destroys it with 3 bolts in 1.3 s, from the untouched right it needs 9 bolts and 5.3 s. Whoever can see the left edge can hit it (R1), but flat hits do little there (R12). So the player

- turns the left away until shots can only graze it, or completely out of sight,
- passes enemies on their other side and circles them clockwise, which keeps them on the right,
- drives along a wall that covers the left,
- asks a teammate to take the place on the left.

For attackers it is the mirror image: **which side do we open, and do we all aim at the same one?**

## What exists

The state of the code after step 4. In the rest of this file, "today" means the game before F-04: one pool for the hull and double damage in the rear.

| Now | Source |
| --- | --- |
| Damage goes shield, hull on the side that is hit, structure. What one layer does not absorb hits the next one in the same hit | `takeHit` in `src/rules/damage.ts` |
| Every side of every player tank and enemy has its own points. At the same angle, a hit does the same damage on all of them | the values: `hull` in `src/entities/templates/Tanks.ts` and `Enemies.ts` |
| Flat hits do less damage (R12), and those flatter than 30 degrees throw a spark (R13) | `angleFactor` and `glancesOff` in `src/rules/damage.ts` |
| The edge of the hit area that a shot enters makes a hit a front, left, right or rear hit (R1) | `contact` in `src/rules/shots.ts` |
| Structure damage to a player's tank can destroy one piece of equipment. The chance is the structure lost by the hit / maximum, and every piece is as likely as the others | `takeDamage` in `src/entities/Player.ts` |
| Shield, all four sides, structure and heat of a player survive a room change. Enemies keep theirs because rooms that the team has left only sleep | `PlayerState` in `src/entities/Player.ts` |
| Equipment can raise the maximum of all sides, but none does. None can repair them (R8) | `hullPoints` in `src/rules/damage.ts`, `src/entities/StatusChanges.ts` |
| The bars show a drawing of the tank that turns with it: four sides, and the shield as a box. Next to it stand the points left as two diamonds, armour inside and shield outside, and below them the bar of the structure | `src/interface/TankPlate.ts`, `PlayerPlate.ts` |
| At the tank, the orange bar at the rear flashes for hits in the rear, and every hit shows at most one sign: a burst if it takes structure, otherwise a spark if it is flat. The four strokes only show with `?debug` in the development version | `_rearBar` in `src/entities/PhysicalEntity.ts`, `hit` in `Projectile.ts`, `src/helpers/Particles.ts`, `HullStrokes.ts` |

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
- **R4** Dropped on 27 Dec 2026 (it kept the doubled damage of rear hits for the structure). At the same angle (R12), a hit does the same damage from every side, to hull and structure. Only the points of the sides make a difference. So the doubled damage of F-01 R11 goes completely, for enemies, players and teammates.
- **R5** A side with 0 points is broken. Hits on it go from the shield straight to the structure. Nothing else happens to the tank.

### The angle of a hit (a try-out)

- **R12** The damage of a hit is multiplied by the **sine of the angle between the way of the shot and the edge it enters**. The way is the one of R1: as seen from the tank, also for a shot that is already inside. No chance is involved.

  | Angle to the edge | 90 | 75 | 60 | 45 | 30 | 15 | 5 |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Damage | 100 % | 97 % | 87 % | 71 % | 50 % | 26 % | 9 % |

  - It holds for every shot that hits a tank, whoever fired it, missiles included, and for all kinds of damage. For teammates it comes on top of the factor of R9.
  - It is applied once, to the whole hit, before the shield. So shield, side and structure all lose less, and a flat hit destroys equipment less often.
  - A shot that does not move as seen from the tank does full damage.
  - The barrier (F-03) knows no angle: a stopped shot costs heat for its full damage.

### What stays one

- **R6** The structure is one pool for all sides, for good. In this feature the shield is one pool too, until shields get directions (see Out of scope). A tank is destroyed when the structure is at 0, even if there are sides left. Structure damage destroys equipment as today, no matter from which side.
- **R7** Nothing restores or moves hull points. The points of all four sides survive a room change, for players and for enemies in rooms that the team comes back to. A new run starts with full points.
- **R8** If equipment raises the maximum of the hull one day, the maximum of every side grows by the same percentage. Equipment that repairs has to say which side it repairs, in its own feature.
- **R9** Friendly fire keeps its factor of 0.33 and follows the same rules. Enemies follow them too, but do not act on them: they neither protect a broken side nor aim at one.
- **R10** With one player the same rules apply.

### Technical requirement

- **R11** R1 to R3, R5, R8 and R12 can be calculated without Phaser. The points of the sides are plain numbers, so that they can be stored and later sent over a network.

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

**All numbers of shots, times and raw damage in this file hold for hits at a right angle,** unless R12 is mentioned. For another angle, divide them by the share in R12.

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

The Bulwark, all shots hitting:

| Weapon | Front | Left or right (new) | Rear |
| --- | --- | --- | --- |
| Heavy autocannon | 31 bullets, 6.4 s | 23 bullets, 6.2 s | 16 bullets, 0.5 s |
| Multi Laser (Wasp) | 14 triggers, 20 s | 10 triggers, 12.5 s | 6 triggers, 5.0 s (today 7, 6.9 s) |
| Charge laser (Hornet, [F-09](F-09-charge-laser.md)), full charges, the first one charged before | 7 shots, 15.8 s | 5 shots, 8.3 s | 3 shots, 4.0 s |
| Swarm (Bumblebee, F-07) | 53 missiles, 24.3 s | 38 missiles, 18.1 s | 24 missiles, 6.7 s |

A light fighter still takes 4 bolts from the front or side and 3 from the rear. Bullets of a teammate's heavy autocannon (20 per salvo) that destroy a tank:

| Tank | Front | Left or right | Rear |
| --- | --- | --- | --- |
| Broadsword | 27 | 23 | 14 |
| Claymore | 37 | 28 | 19 |

### What the edge decides

The user wants the side that is actually hit to take the damage. With the direction of flight alone (F-01 R10), a bolt that scrapes along the left edge would cost the front points.

- **The tables above** assume that all shots hit the same side. That is right for a shooter straight in front of it, also with spread.
- **Shots at the centre** change sides at 42 to 48 degrees, depending on the shape of the tank (Bulwark 45, light fighter 55). With all other shots, more and more of them hit the next side the further the tank turns. R12 never takes much from a shot at the centre: at least 74 % are left in the front and 68 % at the side of a Broadsword, 57 % in the front of a light fighter, 71 % everywhere at a Bulwark. Flatter hits only happen off the centre, close to a corner.
- **One salvo from behind** destroys a Bulwark if 16 of 20 bullets hit the rear straight on. With R12 it takes 17 from 19 degrees off straight behind, 19 from 33, and from 41 degrees one salvo is never enough. Aimed at the centre, it works up to about 36 degrees at 100 px, 27 at 200 px and 20 at 300 px (estimated; without R12 39, 31 and 24). A teammate's salvo into the rear of a Claymore is only deadly up to 18 degrees, into that of a Broadsword still at every angle.
- **Showing a corner** now does two things: it spreads the hits over two sides (R1), and it weakens each of them (R12).

A Broadsword against shots from one direction, its hull turned away from them:

| Hull turned by | 0 | 15 | 30 | 40 | 45 | 60 | 90 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Standing, bolts at the centre, without R12 | 11 | 11 | 11 | 11 | 9 | 9 | 9 |
| the same with R12 | 11 | 11 | 12 | 14 | 12 | 10 | 9 |
| Hits spread evenly, raw damage without R12 | 202 | 260 | 315 | 315 | 313 | 250 | 164 |
| the same with R12 | 202 | 270 | 380 | 446 | 443 | 289 | 164 |

All of this is calculated. The standing tank was measured with the same results. Measured before F-06 for a Broadsword that drives to and fro along its hull, at least 1.5 s each way, in bolts that hit (20 raw damage each, 11 when it faces the enemy):

| Hull turned by | 30 | 40 | 45 |
| --- | --- | --- | --- |
| without R12 | 15.6 | not measured | 15.2 |
| with R12, average of many runs | 23.4 | 21.0 | 19.3 |

At 30 degrees that is more than the 19 bolts of evenly spread hits. It fits if a little more than half of the hits land in the side, where they are flat. **Short to and fro does not help, only a real distance does:** at 30 degrees it is 12.0 bolts with 0.5 s each way, like standing, 19.5 with 1 s, and about 24 from 1.5 s on.

So R12 changes three things:

- **Around 30 to 40 degrees is the best angle against a single shooter:** a moving tank takes about twice as many hits as with its front. It has a price: the hull weapons point past the target, the tank drives past it instead of at it, and an enemy somewhere else sees another angle. Circling an enemy shows it a side at a right angle and gains nothing.
- **A broken side may be shown, if it is flat enough.** A Broadsword without its left side, turned by 30 degrees, lasts for 258 raw damage, more than with its front alone (202). From about 35 degrees on it is worse.
- **The jump at a corner is large.** The same shot does 98 % in the front and 17 % at the side, if it comes in at 10 degrees to the side.

**With enemies that aim ahead (F-06), the corner stays as strong:** at 30 degrees and 2 s each way, a Broadsword lasts 19.0 s against one light fighter (15.8 s before F-06), with its front 6.7 s. The best evasion, crossing with a change every 2 s, gives about 18 s. So the corner is at the upper end, level with evading, and its price is not in these numbers. **The full sine stays for the playtest:** at full strength it is easiest to notice, and the change is one value.

**If turning the tank becomes too strong,** turn the power of the sine first: with 0.5 (its square root) the 446 at 40 degrees become 375, about half of the effect, and hits at a right angle stay the same. At 30 degrees to and fro, that makes about 19 instead of 24 hits and 15 instead of 19 s (calculated), so evading well is then the better answer. The spark (R13) keeps its 30 degrees in that case, although such a hit still does 71 %. A lower limit, for example 30 %, does not help there, because both sides are above 60 % at 40 degrees. It is the answer if flat hits feel like a mistake. Fewer points at the sides come last, because they also change every hit at a right angle. If the idea itself does not work, R12 goes: no other rule depends on it.

### Does the game get easier?

Raw energy damage that a tank takes until it is destroyed, today and with F-04:

| Where the hits land | Broadsword | Claymore | Wasp |
| --- | --- | --- | --- |
| all in the front | 202, the same | 282, the same | 271, the same |
| all in one side | 202 to 164 (-19 %) | 282 to 199 (-30 %) | 271 to 263 (-3 %) |
| all in the rear | 101 to 80 (-20 %) | 141 to 115 (-18 %) | 215 to 210 (-2 %) |
| 60 % front, 15 % each side, 10 % rear | 183 to 331 (+81 %) | 257 to 468 (+82 %) | 261 to 340 (+30 %) |

So nobody gets sturdier by standing still. Whoever spreads the hits lasts longer, most of all the tanks without a shield. **That is on purpose:** it is the reward for turning in time, and there is no repair between the rooms. Enemies hardly profit, because they always turn their front to their target. R12 adds to that: if shots came evenly from everywhere, a hit would do 79 % on average, so a tank would last about a quarter longer. If the game gets too easy, turn the points of all sides of the player tanks first, to 80 %.

**Spinning on the spot** spreads the hits evenly and the turret stays on its target meanwhile (F-01 R2). A Broadsword then takes about 340 instead of the 202 of its front alone, because the rear breaks early. Turning only when a side is used up is clearly better, at most 459, and spinning means standing in the fire without the hull weapons. It is no dominant answer on paper, but see the playtest questions.

### What it means for a team

- **Aim at the same side.** Two salvos of 20 bullets into the front of a Bulwark destroy it, as today. One into the front and one into the left do not: the front has 75 of 450 points left, the left is broken, the structure is at 40 of 100.
- **Getting behind it stays the best answer:** 16 bullets, one salvo. The one in front only has to keep it busy (F-02).
- **Go all the way round, not only to the corner:** only at a right angle to a side do shots have their full effect (R12).
- **Changing places:** a tank with a broken front is a reason for another one to go first.

## Feedback

Simple shapes, no new pictures. The colours of a side: **green** above 50 % of its maximum, **yellow** from 50 %, **red** from 25 %. A broken side is not a colour but **a hole**.

### At the tank

- **The orange bar at the rear** stays as F-01 describes it, also its white flash for hits in the rear that get through the shield. It shows where the fewest points are, and that a hit has landed there.
- **The burst** at the point of impact appears for every hit that takes structure, from any side, and only for those. Structure is only hit through a broken side (R3), so a burst always means "this side is open".
- **R13 The spark.** A hit that does less than 50 % because of its angle, so one flatter than 30 degrees to the edge (R12), throws a small spark. It means "that glanced off".
  - Three to five small white particles fly from the point of impact along the edge, to where the shot was going, in a narrow fan, and are gone after 200 ms. So it differs from the burst in three ways: white and not yellow, smaller, and in one direction instead of all.
  - Only the angle counts, not what takes the hit: it also appears when the shield takes it, because the angle counts there too. The lower damage between teammates (R9) alone makes no spark.
  - **One hit, one sign:** a flat hit that takes structure only shows the burst. "This side is open" is the more important news. The flash of the rear bar is independent of both.
  - None on an enemy that the player cannot see, and none for a shot that a barrier stops.
- **The points of the sides are not shown at the tank.** For the own tank, the drawing in the bars is enough. At an enemy, the burst is the only sign of an open side. That is enough for a light fighter, which is gone after 4 bolts. For sturdier enemies, broken sides will smoke later: agreed by the user, see the backlog in [README.md](README.md).

### For testing only: four strokes

- With `?debug` in the address of the development version, every player tank and every visible enemy has a straight stroke along each edge of its hull. It turns with the hull, has the colour of its side and is missing when the side is broken. The stroke of the side that is hit flashes white if that costs nothing extra.
- The published build does not contain the strokes. No rule and no playtest question may depend on them.

### In the bars: a drawing of the tank

- **It turns with the hull,** so every side points where it points in the room. The turret does not matter. It is the same simple drawing for every tank, seen from above: a hull of 40 x 34 px, the shield as a box around it, and a white arrow at the front, outside of the box.
- **The diagonals split the hull into four parts,** one per side. Each part is measured against the maximum of its own side and filled from the centre outwards, so the outer part empties first: with half of the points, the filling reaches halfway from the centre to the edge. It has the colour of its state, and what is missing is black. A side that is not broken always keeps at least 3 px of filling.
- **A broken side** is empty and has a red frame. When it breaks, its part blinks red for 1 s.
- **The shield is one closed box,** because it protects all sides alike. It is 10 px thick when it is full, 2 px away from the hull, in the blue of the glow (F-01). It is measured against its own maximum and gets thinner from the outside, what is missing is dark blue. As long as there is any shield, at least 1 px stays. It is always blue, whatever its share. The box is that thick, at the expense of the hull, because the shield was too small in the user's playtest on 27 Dec 2026.
  - **Without shield points,** the box is all dark blue. In the moment the shield falls to 0, the whole box flashes white for 300 ms. It only flashes again after the shield has been above 10 % of its maximum. Without this limit it would flash with every hit under fire, because the shield recharges at once.
  - **A tank that cannot have a shield** (maximum 0: Broadsword, Claymore) has no box and no shield numbers. Everything else keeps its size and place. So no box and an empty box mean different things.
- **Next to the drawing, the points left as two diamonds, one inside the other:** the armour inside, the shield outside, like hull and box in the drawing. Front is at the top, left and right in the middle, rear at the bottom. They do not turn, so every number has its place. A small white arrow in the middle points up and says where the front is, like the arrow of the drawing.

  ```
                200
                 50
      200   45   ^   45   200
                 10
                200
  [           35 / 35           ]   structure
  ```

  - **The armour** is larger and bold, in the colour of its filling. **The shield** is smaller, also bold (thin digits are too faint in Firefox with Canvas), in its blue.
  - **A shield without zones** shows its one value in all four outer places.
  - **Every number is centred in its place,** also when it gets shorter. A tank that cannot have a shield only shows the inner diamond, in the same place and size.
  - Numbers are rounded up, so "0" always means broken, or no shield left. Colours follow the exact points. There are no names any more and no line of its own for the shield.
- **A destroyed tank:** its drawing and numbers stay as they were in that moment, box and last direction included, and are dimmed with the rest of its bars (F-02). "TANK DESTROYED" stands over the bar of the structure, which is at 0 anyway, and covers neither drawing nor diamonds. "NO GAMEPAD, PRESS A BUTTON" stands in the same place. It is longer and may cover the lower end of the heat, because that tank cannot fire.
- The drawing follows the points in both directions. So it will also show what a repair would fill, once there are repairs.

The places are the same for one to three players. x is the start of the player's bars (F-02):

| Part | x | y | Size |
| --- | --- | --- | --- |
| Drawing | from x | from 992 | 88 x 88 px. It stays inside this circle when it turns (the corners of the box are 43 px from the centre) |
| Shield, front | middle at x + 198 | middle at 999 | 14 px bold |
| Armour, front | middle at x + 198 | middle at 1013 | 17 px bold |
| Shield, left and right | middle at x + 124 and x + 272 | middle at 1027 | 14 px bold |
| Armour, left and right | middle at x + 158 and x + 238 | middle at 1027 | 17 px bold |
| Arrow between the numbers | middle at x + 198 | middle at 1027 | 10 x 7 px |
| Armour, rear | middle at x + 198 | middle at 1041 | 17 px bold |
| Shield, rear | middle at x + 198 | middle at 1055 | 14 px bold |
| Bar of the structure | from x + 98 | from 1063 | 200 x 16 px, border 2 px instead of 4, its numbers 16 px as before |
| "TANK DESTROYED", "NO GAMEPAD, PRESS A BUTTON" | from x + 98 | from 1063 | 16 px high, text 14 px bold |
| Heat, barrier, abilities, weapons, strip of the player | as today | as today | as today |

**Five rows of 14 px fit** because the bar of the structure gives up 6 px. The digits themselves are only about 11 px (armour) and 9 px (shield) high in Firefox, so 4 px stay free between two rows, although the empty edges of the texts overlap. Chromium takes a higher font, there it is 2 px. With 15 px for the shield it would be 1. In the middle row, the test tank takes the most: "1000" with 17 px is about 39 px wide, which leaves 15 px to the arrow and 3 px to the shield. Its "1000" in front and at the sides do not meet at their corners either. The row ends at x + 284.

The box replaces the bar of the shield. **88 px is all there is:** above y = 992 the floor of the rooms begins, and at 1080 the screen ends. Player 2 starts right above the drawing in rooms 2, 3 and 5, but that tank ends at y = 982 and is not covered.

## Out of scope

- Equipment that belongs to a side and is lost with it. A likely next step, because hardpoints already have a position.
- Repair, armour plates or other equipment for the hull, moving points between sides.
- **Shields per side:** wanted by the user, later. Nothing is built for them now, but the side of a hit has to be known before the shield is calculated, so that the order of R3 can stay. The glow would then have to show four sides. The user has already decided how the bars show such a shield: the same box, but open at the corners, with one piece each for front, left, right and rear. Every piece is measured against its own maximum and has a thickness of its own. In the outer diamond, every place then shows the shield of its own side.
- Shots that bounce off and fly on, and any chance in R12.
- Structure per side (the user does not want it), other effects of a broken side (slower, hotter).
- Enemies that hide a broken side, aim at one or get around a tank.
- Points of the turret, other hit areas (F-01 R16).
- Values for armour in the tank selection, sound.

### Size

Foundation lane, steps that each leave the game playable. Which of them are built: [README.md](README.md).

- Step 0, **the edge:** R1 decides the side of a hit, still with front, side and rear, one pool for the hull and the rear factor of F-01.
- Step 1, **the rules:** four sides with their points for players and enemies, kept between rooms (R1 to R11).
- Step 1c, **the angle:** R12, one factor in one place, so that it is easy to change or to take out again.
- Step 2, **the bars:** the drawing that turns with the hull, with the closed box of the shield and the numbers, for up to three players.
- Step 3, **the signs:** the burst for hits on the structure, the flash of the shield in the bars, and the four strokes for testing.
- Step 4, **after the first look:** the numbers as two diamonds, and the spark for flat hits (R13). The two do not depend on each other.

## Acceptance criteria

A "bolt" is a shot of the light laser (20 energy), a "bullet" one of the autocannon (15 physical). If nothing else is said, the target has no shield, full points and its hull at 0 degrees, and the hit comes at a right angle to the edge. Points may deviate by 0.1.

For the rule checks of R1: a bolt (9 px thick) and a standing Broadsword (38 x 34 px) with its hull at 0 degrees, so the edges are 23.5 px in front of and behind the centre and 21.5 px beside it. Angles are the direction of flight, 0 is to the right, 90 is down. Everything gives the same if it is turned together with the hull to 30, 90, 170 and -100 degrees.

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
- [ ] R12, rule check with a bolt and a Broadsword: flying at 180 degrees into the front it takes 13.2 points, at 150 into the front 11.4, at 135 into the left 9.3. The flat hits of R1, both at 170 degrees: 2.3 points from the left, 13.0 from the front. The other two sides mirror this, and it stays the same if everything is turned together.
- [ ] R12, layers: a bolt at 30 degrees to the edge takes 4.0 points from the side if there are 5 shield, and 10 structure if the side is broken. A teammate's bullet at 30 degrees takes 3.1 points. A missile follows the same rule.
- [ ] R12, both move: the bolt that the driving Broadsword runs into with its front (R1, both move) takes 2.1 points. A shot that does not move as seen from the tank takes its full 13.2.
- [ ] R12, barrier: a bolt that is stopped at 45 degrees costs as much heat as one at a right angle.
- [ ] R12, in the game: one light fighter destroys a standing Broadsword that is turned by 0, 15, 30 and 45 degrees with 11, 11, 12 and 12 bolts. If it drives to and fro along its hull, 1.5 to 3 s each way, it takes 23.4 hits at 30 degrees, 21.0 at 40 and 19.3 at 45 (with F-06, only 30 degrees has been measured: 21.7 to 24.0). Check the average of 24 runs per angle, within 10 %, because single runs lie between 15 and 26.
- [ ] Values: 31 bullets into the front, 23 into the left or right and 16 into the rear destroy the Bulwark. For bullets of teammates it is 27, 23 and 14 for the Broadsword, 37, 28 and 19 for the Claymore. The tables above are covered by rule checks for all tanks.
- [ ] Team: 40 bullets into the front destroy a Bulwark. 20 into the front and 20 into the left leave 75 points in the front, 0 on the left and 40 structure.
- [ ] R6: with all sides full, a tank with 0 structure is destroyed. With all sides broken and structure left, it is not. Structure damage from each side can destroy equipment, with the chance of today.
- [ ] R7: four different values are the same in the next room and after the way back. A Bulwark that has lost its left side is still without it when the team returns. After a defeat, the new run starts with full sides.
- [ ] R8, rule check: 10 % more hull makes 100 / 75 / 20 into 110 / 82.5 / 22.
- [ ] R9: enemies do what they do today. The tests of F-01 and F-02 that are not about hull points or the side of a hit pass with the same expectations.
- [ ] Bars, place: with one, two and three players, nothing of the drawing is above y = 992 or cut off at the bottom of the screen, in any direction of the hull. Heat, barrier, abilities and weapons are where they are today, and nothing overlaps, also with 140 points and with the test tank.
- [ ] Bars, direction: the arrow points where the front of the tank points in the room (within 2 degrees), also while turning and right after a room change. The numbers do not turn.
- [ ] Bars, filling: a side with 100, 50 and 20 % of its own maximum is filled over 100, 50 and 20 % of the way from the centre to its edge (within 1 px), one with 1 % over 3 px. Of 100 points, 51 are green, 50 yellow, 25 red, 0 empty with a red frame. 0.4 points are shown as "1", "0" only appears on a broken side. A hit only changes the part and the number of its side.
- [ ] Bars, diamonds: a Wasp with full points shows "50" at the top, "45" left and right and "10" at the bottom of the inner diamond, and "200" in all four places of the outer one: above, left of, right of and below the armour. A bolt that the shield takes changes all four blue numbers, one into the left without a shield only the left "45". Nothing moves while the tank turns, and a number stays centred in its place (within 1 px) when 100 becomes 99 or 9. A Broadsword shows "100", "75", "75" and "20" in the same places and nothing blue.
- [ ] Bars, room: also with the test tank (1000, 500 in the rear, shield 200) and three players next to each other, the visible digits stay at least 2 px away from each other, the arrow, the drawing, the bar of the structure and the heat, and none is above y = 992. In Firefox with Canvas, all numbers can be read at 1920 x 1080. The white ones of the structure have a contrast of at least 4.5 to 1 to the filling of their bar.
- [ ] Bars, notices: "TANK DESTROYED" covers the bar of the structure and nothing of the drawing or the diamonds, and neither notice is cut off at the bottom of the screen.
- [ ] Bars, shield: the box is 10 px thick with a full shield, 5 px with half of it and 2.5 px with a quarter (within 1 px), 1 px with 1 % and all dark blue at 0. Its inner edge never moves. 0.4 points are shown as "1", and it grows again while the shield recharges. There is no bar for the shield any more. Broadsword and Claymore have neither box nor shield numbers.
- [ ] Bars, destroyed tank: the drawing keeps its last direction, filling and box, the diamonds their numbers, and all of it stays dimmed in every later room.
- [ ] Bars, flash of the shield: when bolts take the shield of a Wasp from full to 0, the box is white for 300 ms (50 ms tolerance), once. Further bolts every 0.67 s flash nothing. After the shield has recharged above 10 % and is lost again, it flashes again. A hit that leaves shield points, a room change and the start of a run flash nothing.
- [ ] Burst: for hits on the structure from every side, on players and visible enemies. Not for a hit that only takes hull points, also not in the rear, and not on an enemy that the player cannot see.
- [ ] R13: a bolt at 25 degrees to the edge throws a spark, one at 35 degrees does not, on the shield as on the hull, on players and visible enemies. It flies along the edge to where the bolt was going (within 20 degrees) and is gone after 250 ms. At 25 degrees into a broken side there is a burst and no spark. No spark: a teammate's bullet at a right angle, a shot that a barrier stops, an enemy that the player cannot see.
- [ ] Bar at the rear: it is where it is today and flashes white for hits in the rear that get through the shield, and for no others.
- [ ] Strokes: without `?debug` there are none, and in the published build there are none with it either. With it, players and visible enemies have four, in the colours of their sides, and a broken side has none, also after a room change.
- [ ] In Firefox, the colours, the holes and the box in the bars can be told apart, next to all three player colours.
- [ ] Room 1 can be played with all five regular tanks, and with three players, without errors in the browser.

## Playtest questions

Only after F-01 and F-02 have been played, because their questions about rear and facing come first.

**Alone,** room 1 and 2 with the Broadsword, then the Wasp:

| Question | If not, turn first |
| --- | --- |
| Did you turn a side away because it was weak, or drive another way round because of it? | the sides, down to half of the front: they are used up earlier |
| Did the side that you saw being hit always lose the points? | length and width of that tank (F-01 R16), by 4 px |
| Did you know which side of a Bulwark was already open, or nearly? | build the smoke from broken sides earlier (backlog) |
| Is it still as dangerous as before to face several enemies? Compare with the game after the smaller hit areas (F-01 R16): on their own they already let a tank last about a third longer | all sides of the player tanks, to 80 % |
| Is getting behind an enemy still worth it, and do you still fear for your own rear? | the points of the rear, down to 0 at most. If that is not enough, the structure |
| Did you turn a corner towards an enemy because it helps, and did you still have reasons not to (R12)? Best played with F-06, where evading is the other answer | the power of the sine, 1 to 0.5 |
| Did a hit ever do surprisingly little, and did you know why (R12)? | the spark larger (R13), then a lower limit of 30 % for the damage |
| Can you read armour and shield of a side in the two diamonds without searching? | the shield numbers: to 13 px if they distract from the armour. Larger than 14 px does not fit between the rows |
| Did a glance at the drawing in the bars tell you which side to turn away? | if the hull is too small: the box of the shield, 10 to 8 px thick, the hull can then have 44 x 38 px. If the shield still is: 12 px and 36 x 30 px |
| Did you notice in the bars when your shield was gone (Wasp)? | the flash of the box, 300 to 600 ms. If it disturbs, leave it out |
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
| 10 | Flat hits also do less to the shield, because it has the shape of the hull (R12) | only armour deflects: angles then matter less for tanks with a strong shield (Wasp), and only once it is down |
| 11 | A shot that does not move as seen from the tank does full damage (R12) | none: hardly ever happens either way |
| 12 | The diamonds stand next to the drawing and do not turn, front is always at the top | they turn with the tank: matches the room, but every number changes its place all the time |
| 13 | The box of the shield flashes once when the shield is gone (the user has been told), and a tank that cannot have one has no box | no flash, or an empty box for every tank. Only the bars change |
| 14 | A flat hit that takes structure shows the burst and no spark (R13) | both: more exact, but two signs for one hit |
| 15 | The bar of the structure is 16 instead of 22 px high, to make room for the two diamonds | it keeps its height, and the numbers shrink to 15 px (armour) and 13 px (shield) |

**Decided by the user on 27 Dec 2026:**

- number 1: the front keeps the points of today, so the tank as a whole has more;
- number 2: front, left, right and rear each have their own points (R1, R2);
- number 3: the same damage from all sides, no doubling at all (R4 dropped). The points per side take the place of multipliers;
- number 4: these points are set per tank (R2). The values themselves are placeholders;
- number 5: a broken side only exposes the structure (R5);
- number 6: the structure has no directions. Shields will get them, but not in this feature (R6);
- number 8, changed: the four strokes around every tank are a tool for testing and not part of the published game (Feedback);
- number 9: the bars show a drawing of the tank that turns with it, split like an X, with numbers. Each side is measured against its own maximum, not against the others, because that shows how much is missing. The outer part empties first. The shield is drawn in the same style: a closed box around the tank, and for later shields with zones a box in pieces (Feedback, Out of scope);
- the numbers in the bars stand in the shape of a diamond, and after seeing it: the hull is the inner part, the shield the outer. A shield without zones shows its one value in all places (Feedback);
- a flat hit gets a small spark (R13). A broken side smokes at the tank itself, but later (backlog);
- the side that is actually hit takes the damage, so the edge decides (R1);
- just to try it, the sine of the angle to that edge decides how much damage a hit does (R12);
- this feature comes before enemies that aim ahead.
