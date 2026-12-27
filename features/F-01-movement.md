# F-01 Movement: slow turret, inertia, weaker rear armour

- **Lane:** foundation
- **Depends on:** nothing
- **Status of the design:** agreed, except for the revised R7 and the values of R17 (see Open questions)

## Goal

Make driving a commitment: where the hull points, how fast the tank is moving and where the turret is looking all take time to change. The central decision is **run or reverse**: turning away is faster but shows the weak rear, backing off keeps the front to the enemy but is slow. This tests the first point of the vision, that position, facing and commitment matter more than reflexes.

## What exists

| Today | Source |
| --- | --- |
| Speed follows the input at once: full speed or standstill, the same forwards and backwards | `src/entities/Player.ts:131-134` |
| The hull turns at `angularSpeed`, starting and stopping at once | `src/entities/Player.ts:137-139` |
| The turret jumps to the aim direction. `turretAngularSpeed` is stored (180 for every tank) but never read | `src/entities/Player.ts:141-144`, `src/entities/Tank.ts:92` |
| Turret weapons fire along the real turret angle, and every shot of a salvo asks for the angle again | `src/entities/Player.ts:63-75`, `src/entities/Weapon.ts:84-86` |
| Damage goes shield, hull, structure, with no direction | `src/entities/PhysicalEntity.ts:131-165` |
| Enemies have no turret, turn at a fixed 120 degrees/s, always face their target, and move in any direction regardless of facing | `src/entities/Enemy.ts:21,91-99` |
| Enemies hold 300 to 400 px distance and back off at 45 px/s | `src/entities/Enemy.ts:27`, `src/ai/DefaultEnemyAi.ts:35` |
| Tanks drive through each other (C6) | `src/scenes/ColliderCollection.ts:58-60` |
| Aiming works with the mouse only. The gamepad class returns zeros | `src/input/GamePadInput.ts:8-9` |

Two consequences for this feature:

- **A light fighter cannot show whether flanking is worth it.** Against most tanks it dies in under a second from any side, and it turns to face the player in at most 1.5 s. Rule R14 adds a target that can.
- **C6 needs a small answer here.** With a weak rear, the shortest way behind an enemy would be to drive straight through it. Rule R8 blocks that and nothing more.

## Rules

### What applies to whom

| Rule | Players | Enemies |
| --- | --- | --- |
| Slow turret (R1 to R3) | yes | no, they have no turret |
| Inertia (R4, R5, R7) | yes | no, they keep moving as today |
| Contact between tanks (R8) | yes | yes, towards players |
| Side of a hit, weak rear (R10, R11) | yes | yes |
| Hits from teammates (R12) | yes | no, enemies cannot hit each other |
| Hit area (R16) | yes | yes |
| Body at walls (R17) | yes | no, walls do not stop enemies, they follow their routes |

### Turret

- **R1** The turret turns towards the aim direction at the tank's turret rate, the shorter way round. It stops exactly on the aim direction without overshooting. If the aim is exactly opposite, it turns clockwise.
- **R2** The turret sits on the hull: when the hull turns, the turret turns with it, and the turret rate is added on top. Turning the hull along makes a swing faster. For every tank the turret rate is at least 30 degrees/s higher than the hull rate, so steering never drags the turret off a target that stands still.
- **R3** Turret weapons fire where the turret points, not where the player aims. Firing during a swing is allowed, and a salvo then spreads along the swing. Hull weapons are unchanged.

### Driving

- **R4** The input sets a target speed: input times top speed forwards, input times top speed times 0.6 backwards. The tank approaches it at its acceleration.
- **R5** Slowing down:
  - Letting go, or asking for less speed in the same direction: the tank slows at its braking rate and rolls to a stop.
  - Input in the opposite direction: the tank slows at braking rate plus acceleration, then accelerates the other way.
  - The speed never overshoots its target.
- **R6** The tank always moves along its hull, without drifting sideways. The hull turns at its full rate at any speed, also on the spot, and starts and stops turning at once so that hull weapons can be aimed precisely. Right always turns clockwise, also in reverse (as today).
- **R7** Walls: the part of the movement that leads into the wall is dropped, the rest remains, so the tank slides along. At a steep angle the wall also limits the speed along the hull: **limit = top speed x 2 x share left**. The share left is the remaining velocity divided by the speed, which is the cosine of the angle between the hull and the wall.
  - The limit is never above the top speed. So up to 60 degrees to the wall the tank keeps its speed.
  - While the input points in the direction of travel, the limit is never below half the top speed. So a tank that is pushed at an angle always slides on. Only exactly head-on does it stand still.
  - When the player lets go or gives the opposite input, this lower bound does not apply. Head-on the limit is then 0, so reversing after a head-on hit starts at speed 0.
  - The limit is a fixed value, not a share that is taken again with every step. A lower speed stays as it is, and the acceleration of one step may come on top.
  - When the tank is free again, the limit ends and the lost speed has to be built up again (R4). In reverse, the top speed is that of reversing.
- **R8** Contact: when the centres of a player tank and another tank are closer than 48 px (before R17: 56 px), neither can move closer. The distance is the same for all tanks. The part of the movement towards the other tank is dropped, the rest remains. R7 applies to the player's speed as if the other tank were a wall. Moving away is always possible, also when two tanks already overlap. Nobody is pushed and nobody takes damage. Enemies still pass through each other.
- **R9** A tank enters a room, for the first time or again, standing still and with the turret pointing forward. Motion is not part of the state that tanks keep between rooms.
- **R17** Body: for walls, every player tank is a square of 44 x 44 px around its centre (before: 64 x 64 px) that does not turn. It is the same for all tanks.
  - The picture may reach over the square: the corners of a tank that stands diagonally at a wall cover up to 8 px of it. Turning is never blocked by a wall and never moves the tank (R6).
  - Enemies keep their 64 px for what they see (F-02 R15) and for their routes. Walls, routes, exits and start points in the maps stay as they are.
  - In a passage of 64 px, nobody gets past anybody. In one of 96 px, two player tanks can pass if both keep to the walls. An enemy that drives there on its route still blocks it.

### Rear armour

- **R10** Every hit is a rear, side or front hit. The angle between the projectile's direction of flight and the direction the hull faces decides:

  | Angle | Hit |
  | --- | --- |
  | 0 to 45 degrees, inclusive | rear |
  | more than 45, less than 135 degrees | side |
  | 135 to 180 degrees, inclusive | front |

  So front and rear are arcs of 90 degrees each, and so are the two sides. Left and right are not told apart. What counts is the direction of flight at the moment of impact, not the point of impact and not the angle of the projectile's image (the Fusion Master spins). The turret does not matter. Homing missiles that curve into the rear count.
  For now, front and side behave the same. They are told apart because F-04 will give them different strengths.
- **R11** (Dropped as soon as F-04 is built: the user wants the same damage from all sides, and a rear with fewer points instead.) For a rear hit, the multipliers of hull and structure are doubled for all damage types. The shield protects all round and is unchanged. Damage left over from the shield hits the hull with the doubled multiplier.
  Example: 20 energy, 5 shield left, rear hit. The shield absorbs 4, the other 16 take 16 x 0.66 x 2 = 21.1 hull.
  On player tanks, a rear hit on the structure therefore also doubles the chance that it destroys a piece of equipment, because that chance depends on the structure damage. It stays that way.
- **R12** Hits from teammates follow R10 and R11 like all others. Friendly fire still deals a third of the damage (factor 0.33), and the rear factor applies on top. Without a shield, a teammate's hit in the rear therefore does two thirds of what an enemy's hit does in the front. This is meant to be deadly. With F-04 the rear factor goes here too, and the few points of the rear keep it deadly.

### What counts as a hit

- **R16** Every player tank and every enemy has a hit area: a rectangle around its centre that turns with the hull. It is separate from the body (R17). A shot hits when its centre gets into this rectangle, enlarged on every side by half the thickness of the shot.
  - Every type has its own length and width, measured at its picture. The yardstick is what the eye sees: never larger than the picture, rather too small than too large. Thin parts that stick out, like barrels and the tips of wings, do not count. Exactly at the edge is a miss.
  - The whole way of the shot counts, not only where it is at the end of a step.
  - This applies to every shot at every tank, also between teammates. Which side is hit still depends on the direction of flight only (R10). The turret does not matter.
  - The shield has the same collision as the hull, as the user has decided: with or without a shield, the same shots hit. Its glow (see Feedback) does not count.

  Decided by the user after playing: shots that visibly miss must not hit, rather a few hits too few than too many. Square areas for now: comparing the pictures pixel by pixel turned out to be affordable and stays an option, which the user has not decided on.

### Enemies

- **R13** The turn rate becomes a value of the enemy type. The light fighter keeps 120 degrees/s.
- **R14** New enemy type "Bulwark", a sturdy target that turns slowly and does not back off. One of them replaces the light fighter at (1184, 512) in campaign room 1, facing the same way. All other behaviour is that of the light fighter.

### Technical requirement

- **R15** The calculations in R1 to R12 and R16 can be made without Phaser and give the same result at 30, 60 and 144 frames per second. Phaser still finds the walls for R7, and R9 is not a calculation.

## Starting values

All values are hypotheses. They start at the strong end on purpose: an effect nobody notices cannot answer the question.

### Tanks

Top speeds stay as they are. The columns run from light to heavy.

| Value | Wasp | Hornet | Bumblebee | Broadsword | Claymore | Today |
| --- | --- | --- | --- | --- | --- | --- |
| Top speed, px/s | 90 | 80 | 70 | 65 | 60 | the same |
| Reverse, px/s (60 %) | 54 | 48 | 42 | 39 | 36 | equal to forwards |
| Acceleration, px/s² | 180 | 120 | 80 | 65 | 40 | instant |
| Braking, px/s² | 90 | 80 | 70 | 130 | 100 | instant |
| Hull rate, degrees/s | 150 | 120 | 120 | 90 | 60 | 270 / 240 / 270 / 180 / 110 |
| Turret rate, degrees/s | 240 | 180 | 150 | 120 | 90 | instant |

The test tank keeps 300 px/s and 240 degrees/s and gets acceleration 600, braking 600 and turret rate 360.

The hulls turn about half as fast as today. At today's rates a tank swings its rear out of the line of fire (135 degrees) in 0.5 to 1.2 s, so facing is no commitment. With the new rates it takes 0.9 to 2.3 s.

What this means (time = speed / rate, distance = speed² / (2 x rate)):

| Result | Wasp | Hornet | Bumblebee | Broadsword | Claymore |
| --- | --- | --- | --- | --- | --- |
| Turret 90 / 180 degrees, s | 0.38 / 0.75 | 0.5 / 1.0 | 0.6 / 1.2 | 0.75 / 1.5 | 1.0 / 2.0 |
| Turret 180 degrees with the hull turning along, s | 0.46 | 0.6 | 0.67 | 0.86 | 1.2 |
| Hull 180 degrees, s | 1.2 | 1.5 | 1.5 | 2.0 | 3.0 |
| To full speed, s / px | 0.5 / 23 | 0.67 / 27 | 0.88 / 31 | 1.0 / 33 | 1.5 / 45 |
| To a stop, letting go, s / px | 1.0 / 45 | 1.0 / 40 | 1.0 / 35 | 0.5 / 16 | 0.6 / 18 |
| To a stop, opposite input, s / px | 0.33 / 15 | 0.4 / 16 | 0.47 / 16 | 0.33 / 11 | 0.43 / 13 |
| Turning circle at full speed, radius in px | 34 | 38 | 33 | 41 | 57 |

- **Hover tanks** (Wasp, Hornet, Bumblebee) start quickly and glide. **Tracked tanks** (Broadsword, Claymore) start slowly and stop quickly.
- **Dodging:** a bolt from 350 px passes after about 0.88 s. A Broadsword or Claymore that drives straight across the line of fire has to get 24 px to the side (R16), one that shows its front 22 px, one that stands diagonally up to 32 px. A Wasp needs 17 to 24 px. From a standstill a Wasp covers 56 px in that time, a Broadsword 25 px, a Claymore 15 px. The heavy tank has to be moving already, but then 27 px/s across the line of fire are enough, which every tank reaches even in reverse.
- **Run or reverse:** damage taken per distance under steady fire is rear factor / speed. Without a shield, running costs 2 / 1 = 2.0 and reversing 1 / 0.6 = 1.7. With a shield, running costs 1.0. So shields allow running, bare armour should back off.

### Walls and contact

| Value | Start | Reason |
| --- | --- | --- |
| Factor on the share left | 2 | the speed is limited from 60 degrees on, flat angles cost nothing |
| Lower bound while pushing | half the top speed | no tank slides at less than half the pace it would have without a limit |
| Body at walls (R17) | 44 x 44 px, before 64 x 64 | the length of the Claymore, 44 x 40 px. Head-on it touches the wall, instead of stopping 10 to 12 px before it. The smaller tanks stop a few px before it |
| Contact distance (R8) | 48 px, before 56 | a gap of about 4 px between two large tanks. The block starts up to one step too late (4.4 px), so head-on the pictures touch at most. If both stand diagonally, their corners can overlap by up to about 15 px |

**Why one body for all tanks:** the routes of the enemies end 32 px from the walls, and a target up to 16 px outside of them is still found. In a corner, a body of 44 px gets 14 px further than one of 64 px, for which the maps are made. Below about 42 px, enemies would find no route to a tank in any corner. In some corners of rooms 1 to 5 they never did, because the maps have gaps there (backlog). More than 32 px are needed anyway, or a tank would fit through gaps of a single tile.

Steady state while the player keeps pushing, speed along the hull / movement along the wall in px/s:

| Angle to the wall | 30 | 45 | 60 | 75 | 90 (head-on) |
| --- | --- | --- | --- | --- | --- |
| Claymore | 60 / 52 | 60 / 42 | 60 / 30 | 31 / 8 | 30 / 0 |
| Wasp | 90 / 78 | 90 / 64 | 90 / 45 | 47 / 12 | 45 / 0 |

After a head-on hit, a Claymore that lets go or reverses has lost its whole momentum (1.5 s to full speed), one that keeps pushing and turns away half of it (0.75 s). For the Wasp it is 0.5 and 0.25 s.

### Hit area

Length and width of every type are measured at its picture and live in the templates. The calculations in F-01 to F-03 use these (length x width): Broadsword and Claymore 38 x 34 px, Bumblebee 34 x 30, Wasp 26 x 24, light fighter 22 x 36, Bulwark 30 x 30.

Compared with the pixels of the pictures, about 2 % of the hits touch no pixel (before 34 to 49 %). Of the shots that touch the picture, 3 to 6 % miss a player tank, 10 % the light fighter and 13 % the Bulwark.

Half the thickness of the shot is added: bolt 4.5, bullet 3, missile 6. Before, the square body of 64 px counted, and a bolt could hit with a visible gap of 11 to 29 px.

A shot aimed at the centre of a target that stands still hits as before, so the times in the tables below stay right. What changes is everything that is not aimed at the centre: moving targets, and weapons that spread. All 5 pellets of the Laser Shotgun (Hornet) now only hit up to about 75 px, 3 of them up to about 115 px (before about 125 and 200 px), at an enemy that shows its front. A salvo of the heavy autocannon at a target that stands still (measured):

| | Bulwark | Light fighter |
| --- | --- | --- |
| well aimed, 300 px | 100 % | 100 % |
| well aimed, 400 px, its whole range | 93 % | 100 % |
| 2 degrees off, 300 px | 74 %, before 100 % | 83 %, before 100 % |

So one salvo from behind still destroys the Bulwark at every range if it is well aimed (16 of 20 bullets needed). 2 degrees off at 300 px, it falls short by about one bullet.

### Rear armour

| Value | Start | Reason |
| --- | --- | --- |
| Rear arc | 90 degrees | matches the visible back side of the tank |
| Rear factor on hull and structure | 2 | strong enough to notice; half the points |

F-04 replaces the factor and the numbers for the rear in this section and the next one.

Time for one light fighter (20 energy every 0.67 s, all shots hit, no shield recharge) to destroy a tank. Raw damage needed = shield / 1.25 + hull / 0.66 + structure, with hull and structure halved from the rear:

| Tank | Front or side | Rear |
| --- | --- | --- |
| Wasp (200 / 50 / 35) | 14 bolts, 8.7 s | 11 bolts, 6.7 s |
| Hornet (100 / 100 / 35) | 14 bolts, 8.7 s | 9 bolts, 5.3 s |
| Bumblebee (100 / 65 / 50, since F-03) | 12 bolts, 7.3 s | 8 bolts, 4.7 s |
| Broadsword (0 / 100 / 50) | 11 bolts, 6.7 s | 6 bolts, 3.3 s |
| Claymore (0 / 140 / 70) | 15 bolts, 9.3 s | 8 bolts, 4.7 s |

Friendly fire: bullets of a teammate's heavy autocannon that destroy an undamaged tank. One salvo has 20 bullets and takes 0.6 s.

| Tank | Front or side | Rear |
| --- | --- | --- |
| Broadsword | 27, survives a salvo | **14, destroyed by one salvo** |
| Claymore | 37, survives a salvo | **19, destroyed by one salvo** |

The three tanks with shields survive a full salvo from any side (41 bullets or more from the rear). So an unshielded tank should not drive in front of a teammate's heavy cannon: side by side, or a shielded tank in front, is the safer formation.

### Bulwark

| Value | Bulwark | Light fighter |
| --- | --- | --- |
| Shield / hull / structure | 0 / 450 / 100 | 40 / 20 / 10 |
| Speed, px/s | 60 | 175 |
| Turn rate, degrees/s | 30 | 120 |
| Backs off below | never | 300 px |
| Weapon, heat, cooling | Light Laser, 100, 10 | the same |
| Image | `spaceship_01` (already loaded) | `spaceship_02` |

Time to destroy it with one turret weapon, from the first shot, all shots hitting, heat included:

| Weapon (tank) | Front or side | Rear |
| --- | --- | --- |
| Heavy autocannon (Broadsword, Claymore) | 31 bullets, 2 salvos, 6.4 s | 16 bullets, 1 salvo, 0.5 s |
| Multi Laser (Wasp) | 14 triggers, 20 s | 7 triggers, 6.9 s |
| Laser Shotgun, all 5 pellets (Hornet) | 8 triggers, 4.7 s | 4 triggers, 2.0 s |
| SML-1 (Bumblebee) | 20 missiles, 28.5 s | 10 missiles, 13.5 s |

For comparison, a light fighter takes 4 bolts from the front and 3 from the rear.

Getting behind it: a tank circling at 100 px gains (speed / distance) minus 30 degrees/s. From the front to the rear arc (135 degrees) a Wasp needs about 6 s, a Hornet 9 s, a Broadsword 19 s. Light tanks can circle it, heavy tanks need cover or an ambush: a Bulwark that faces away needs 4.5 s to turn its rear out of the line of fire.

## Feedback

- **Aim against turret:** the mouse pointer shows where the player aims. A ring (radius 8 px, player colour with a thin dark outline, so that it stands out on an enemy of the same colour) shows where the turret points: on the turret's line, at the same distance from the tank as the pointer, but between 70 and 450 px. The ring is hollow while the turret is turning and filled when it is within 2 degrees of the aim. The existing turret line stays.
- **Where the rear is:** every player tank and every enemy has a bar at the rear edge of the hull (about 32 x 4 px, orange, dimmed). It turns with the hull and is hidden together with the enemy.
- **Rear hit:** if a rear hit damages hull or structure, the bar flashes white at full brightness for 200 ms and a burst appears at the point of impact. This applies to hits taken and hits scored, also between teammates. If the shield absorbs everything, neither appears. There is no burst on an enemy that the player cannot see. Front and side hits get no sign of their own.
- **Shield:** while a tank has shield points, it glows slightly in blue along the outline of its picture, only a few px wide. The strength follows the share of the shield, at 0 there is no glow. This applies to players and visible enemies and replaces the circle.
- Speed needs no display: the tank's movement shows it.

## Out of scope

- Pushing, ramming damage and enemies blocking each other (the rest of C6).
- Sideways drift for hover tanks, inertia for turning, tilting or track marks.
- Turrets or inertia for enemies, enemies that flank or lead their aim.
- Different strengths for front and side, and strengths per tank: F-04. F-01 only tells the sides apart (R10).
- Direction for shields.
- Gamepad input and the second player (F-02), the barrier (F-03), sound.
- Changes to weapons, heat, top speeds or other rooms.

### Size

This can be built in one go, in three steps that each leave the game playable: turret and ring (R1 to R3), driving and contact (R4 to R9), rear armour and Bulwark (R10 to R14). If it turns out too large, the third step becomes a feature of its own directly after this one.

R16 and R17 came after the first playtest. Both go through the small lane, one after the other. R17 needs one look at the passages and corners in the running game, because R7 and R8 took three QA rounds there. If tanks get caught or through each other again, it moves up to the normal lane.

## Acceptance criteria

Times may deviate by 0.05 s and distances by 2 px, unless stated otherwise.

- [ ] R1: with the hull still, the Claymore's turret needs 1.0 s for 90 degrees and 2.0 s for 180, the Wasp's 0.38 s and 0.75 s. It takes the shorter way, also across 180 / -180 degrees, and does not jitter on the target.
- [ ] R2: with the hull turning the same way, the Claymore's turret needs 1.2 s for 180 degrees. While the hull turns, a turret that has reached a fixed aim direction stays within 1 degree of it. Every tank's turret rate is at least 30 degrees/s above its hull rate.
- [ ] R3: a shot fired during a swing leaves along the turret, not towards the pointer.
- [ ] R4: from a standstill the Claymore reaches 60 px/s after 1.5 s and 45 px, the Wasp 90 px/s after 0.5 s and 23 px. Reverse ends at 36 and 54 px/s.
- [ ] R5: from full speed, letting go stops the Claymore after 0.6 s and 18 px and the Wasp after 1.0 s and 45 px. Opposite input stops them after 0.43 s and 0.33 s.
- [ ] R6: every tank turns on the spot at its hull rate, and its movement always points along the hull.
- [ ] R7, momentum: driving head-on into a wall and then reversing starts from speed 0. Letting go and then driving on does too.
- [ ] R7, long wall: with the input held, the tanks slide at the speeds of the table "Walls and contact" (10 % tolerance, with steps of 1/60 s). There is no jump at 60 degrees: the Claymore slides at 30.9 px/s at 59 degrees and at 28.2 px/s at 61.
- [ ] R7, end of a wall: a tank that arrives at full speed with the input held gets past. Counted from the first contact, with the heading measured from the straight way past the wall:

  | Overlap, heading | Claymore, calculated / at most | Wasp, calculated / at most |
  | --- | --- | --- |
  | 8 px, 30 degrees | 0.27 / 0.4 s | 0.18 / 0.3 s |
  | 1 px, 12 degrees | 0.16 / 0.3 s | 0.11 / 0.2 s |
  | 4 px, 5 degrees | 1.5 / 1.8 s | 1.0 / 1.2 s |

- [ ] R7 with R8: a Claymore driven at a standing tank, 10 px off its centre, slides around it and is beside it at most 3.5 s after the first contact (calculated 2.2 s, with 56 px it was 2.9 s).
- [ ] R8: a regular tank (not the test tank) driven at an enemy for 3 s does not get closer than 42 px to its centre and can always drive away. This also works when the two overlap at the start.
- [ ] R9: after a room change at full speed, the tank stands still in the new room, and again after returning to the first one.
- [ ] R10: with the hull facing 0 degrees, projectiles flying at 0, 45 and -45 degrees are rear hits, at 46, 90, -90 and 134 side hits, at 135, -135 and 180 front hits. The same holds relative to any other hull direction, also across 180 / -180 degrees. The turret angle does not change this.
- [ ] R11: 20 energy into the rear of a tank with 5 shield and 100 hull leaves 78.9 hull. The same hit from the front or the side leaves 89.4. A hit that the shield absorbs completely costs the same from every side.
- [ ] R12: a teammate's bullet (15 physical) takes 6.2 hull from an unshielded tank in the front and 12.4 in the rear. 14 of them in the rear destroy an undamaged Broadsword, 13 do not. A check is enough until F-02 exists.
- [ ] R13, R14: the Bulwark stands in room 1, turns 90 degrees in 3 s and does not back off at 150 px. 31 bullets from the front or 16 from the rear destroy it.
- [ ] R15: the checks for R1, R4 and R5 pass with steps of 1/30, 1/60 and 1/144 s.
- [ ] R16, rule check: a shot that passes the centre of a tank hits 0.5 px inside of these distances and misses 0.5 px outside, on both sides, for every direction of the hull and with steps of 1/30, 1/60 and 1/144 s. L and W are length and width of the hit area, t is half the thickness of the shot:

  | Direction of flight | Distance |
  | --- | --- |
  | along the hull | W / 2 + t |
  | across the hull | L / 2 + t |
  | at 45 degrees | 0.707 x (L / 2 + W / 2 + 2 t) |

- [ ] R16, in the game: for every type, at most 3 % of the shots that hit touch no pixel of the picture. A bolt that passes a Claymore or an enemy at 40 px on either side does not hit it. Aimed at the centre of a target that stands still, every bolt hits.
- [ ] R17: driven head-on against walls on all four sides, every tank stops with its centre 22 px from the wall. Turning on the spot there does not move it, also in a corner. The criteria for R7 hold with the new body.
- [ ] R17, passages: no tank fits through a gap of 32 px. In 64 px nobody gets past a standing tank. In 96 px a player tank gets past another one that stands at the wall, but not past an enemy in the middle. Every tank can always drive back out.
- [ ] R17, routes, rule check: in all rooms, every place that a body of 44 px can reach is at most 16 px away from a place that one of 64 px can reach. The walkable area itself is no measure, because it has gaps in rooms 1 to 5 (backlog).
- [ ] The ring shows the turret direction and fills within 2 degrees of the aim. The rear bar flashes for rear hits that damage hull or structure, on players and enemies, and only for those.
- [ ] Shield: Wasp, Hornet, Bumblebee and light fighter glow with a full shield, visibly less at half and not at all at 0. The glow follows the outline when the hull turns. Broadsword, Claymore and Bulwark never glow. No tank has a circle any more, and the distances of R16 are the same with a full shield and without one.
- [ ] Room 1 can be played with all five regular tanks without errors.

## Playtest questions

Play room 1 with the Wasp, the Broadsword and the Claymore (not the test tank).

| Question | If not, turn first |
| --- | --- |
| Does the tank feel heavy rather than sluggish? | acceleration of the Claymore, 40 to 60 |
| Do you wait for the turret, or turn the hull to help it, instead of fighting it? | turret rates, up by a third |
| Did you choose between running and reversing, and did it matter? | reverse factor 0.6: up if you never reverse, down if you always do |
| Did you notice hits in the rear, given and taken, and change your position because of them? | rear arc from 90 to 120 degrees, then the rear factor |
| Do the Wasp and the Claymore ask for a different way of playing? | hull rates |
| Is hitting a wall a mistake that you notice, without the tank getting caught on corners? | caught: lower bound while pushing, from half to three quarters. Not noticed: factor on the share left, from 2 to 1.5 (limits from 48 degrees on) |
| Do shots hit when they look like hits, and miss when they look like misses, with and without a shield? | length and width of that tank, by 4 px. Shots that go through the picture are most likely at the Bulwark |
| Can you see at a glance whether a shield is online, at your tank and at an enemy? | the strength of the glow, then its width |
| Does driving along walls and past each other look right, also when the corners of a tank reach over a wall? | the body, from 44 to 48 px |
| Do you still hit moving enemies often enough, also with the Hornet, whose shots spread? | the spread of the Laser Shotgun, from 15 to 10 degrees between two pellets |
| Once F-02 exists: does deadly friendly fire make you mind the line of fire, without two players constantly getting in each other's way? | friendly fire factor 0.33: up if nobody cares, down if driving one behind the other becomes impossible. Not the rear factor, because that also changes fights against enemies |

**Watch above all whether driving sideways at a distance avoids nearly every shot,** because enemies aim at the current position. With the smaller hit areas this is likely: 27 px/s across the line of fire are enough at 350 px. In fights with scripted players, enemies hit with 31 % of their shots instead of 42 %, and the players last 13.0 s instead of 9.6 s on average. Then facing hardly matters against enemies, and the rooms get too easy. The answer would be enemies that aim ahead of a moving tank, as the next feature, and not larger hit areas.

## Open questions

The answers of 27 Dec 2026 are in the rules and in the decision log of `features/README.md`. Still to be confirmed by the user:

1. **Pushing against a wall at a steep angle (R7, revised after QA-01-r1-1).** Assumed: the tank slides on, slowed to no less than half its top speed, and loses all its momentum only head-on, when the player lets go or reverses. Before, it stood still from 60 degrees on and got caught at the ends of walls. Suggestion: keep it and judge it in the playtest. The alternative is that walls cost no momentum at all, as before F-01. That slides even better, but driving into a wall is then hardly a mistake. This affects R7 and contact with tanks (R8).
2. Closed: the shield has the collision of the hull, and a glow replaces the circle (R16, Feedback).
3. **One body for all tanks (R17).** The user asked for square collision shapes. For hits they turn with the tank (R16). For driving, Phaser only offers squares that do not turn. Assumed: one square of 44 px for all, and the corners of a turned tank may reach over a wall. Suggestion: keep it and judge it in the playtest. A body that turns with the tank would need our own wall collisions, and tanks could get stuck while turning in a passage.
