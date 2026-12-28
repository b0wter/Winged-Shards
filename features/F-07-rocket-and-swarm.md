# F-07 Rocket and swarm: two weapons with an engine

- **Lane:** normal
- **Depends on:** [ADR-003](../architect/ADR-003-projectile-flight.md) (steps 1 and 2), F-03, F-04
- **Status of the design:** agreed

## Goal

Two weapons that ask for a position instead of a quick aim. The rocket brings a new tank with it, the **Lance**, the first one that is made to fight from far away.

- **Rocket (Lance):** strong and far, but fixed to the hull and slow to start. The decision: **do I turn my front straight at the enemy for this shot,** although turning a corner (F-04 R12) or driving to and fro (F-06) would protect me?
- **Lance:** strongest from far away, the weakest armour of the tracked tanks, slow to turn, no shield. The decision: **where do I stand so that I have a long, free line of fire,** with teammates between me and the enemies, but not in that line?
- **Swarm (Bumblebee):** twelve small missiles that share out all enemies they see. The decision: **fire now and take the shields off a group, or find a place where only one enemy is in sight and destroy it?** And: does the heat go into the swarm or into the barrier?

## What exists

| Now | Source |
| --- | --- |
| Only missiles turn, nothing changes its speed. Stages with an engine and `spread` are designed, not built | `src/entities/Projectile.ts`, ADR-003 |
| No tank hits anything beyond 500 px, except the Bumblebee with its missile. Autocannons reach 400 px, lasers 300 or 500 | `src/entities/templates/Projectiles.ts` |
| On neither of the two tracked tanks (Broadsword, Claymore) does heat ever matter | `src/entities/templates/PrefitTanks.ts` |
| A yellow tracked tank and its turret are loaded, but not used | `yellow_tank` in `src/scenes/PreloadRessourcePair.ts` |
| Weapons with a magazine exist, but no tank carries one | `MagazineProjectileWeapon` in `src/entities/Weapon.ts` |
| Bumblebee: one missile (30 damage) every 1.5 s without heat, 36 in total, and the barrier (group 1) | `SupportHoverTank` in `src/entities/templates/PrefitTanks.ts` |
| Light fighters hold 300 to 400 px and stand still there. Closer than that they back off at 45 px/s | `src/ai/DefaultEnemyAi.ts` |

## Rules

### Rocket

- **R1** The Lance (R10) carries two rocket launchers on its hull, in trigger group 1 (right mouse button, LT). One press fires one rocket from each, side by side, 26 px apart. Broadsword and Claymore keep all their weapons.
- **R2** A rocket flies straight along the hull and never steers. It glides out slowly, then its engine starts and accelerates it (values below). Its damage is always the same, also before the engine starts.
- **R3** Heat and cooldown count per launcher, as for all weapons. If there is only heat left for one, one rocket fires.

### Swarm

- **R4** The Bumblebee carries the swarm launcher in its turret in place of the single missiles (group 0), which then belong to no tank until equipment can be chosen. One press fires 12 missiles one after the other, in a random fan around the direction of the turret.
- **R5** When its engine starts, every missile chooses its target: of all enemies that it can see itself, **the one that the fewest missiles of its salvo have chosen,** and among those the nearest. Missiles that have already hit count too. So a single enemy gets all twelve, two get six each.
- **R6** If the target is destroyed, or the team does not see it any more, the missile chooses again by R5. Without a target it flies on straight.
- **R7** The swarm goes into the same heat as the barrier (F-03 R4). It can be fired from behind the raised barrier. If it brings the heat to the maximum, the barrier collapses (F-03 R5).

### Both

- **R8** Everything else is as for other shots: sides and angle (F-04), barriers, walls, friendly fire with a factor of 0.33, no damage with a radius. Missiles never choose a teammate as a target, but hit whoever is in the way.
- **R9** Enemies carry neither.

### Lance

- **R10** A new tracked tank in the selection, chosen like the others. It has no shield and three hardpoints: turret (large), and two on the hull (small) where a Broadsword has them.
- **R11** Its turret carries the **heavy cannon** (group 0): a magazine of two shells. Every press fires one, a held trigger the second one as soon as possible. Reloading starts when both are fired, and always takes as long.
- **R12** The cannon has the recoil of F-08, which is built later. Until then it fires without.

## Starting values

All values are hypotheses.

**The Lance** next to the other tracked tanks:

| Value | Lance | Broadsword | Claymore |
| --- | --- | --- | --- |
| Hull front / left and right / rear | 80 / 45 / 15 | 100 / 75 / 20 | 140 / 85 / 30 |
| Structure | 45 | 50 | 70 |
| Top speed, acceleration, braking | 55 px/s, 50, 100 px/s² | 65, 65, 130 | 60, 40, 100 |
| Hull, turret | 45, 75 degrees/s | 90, 120 | 60, 90 |
| Heat, cooling | 100, 5 per s | 100, 5 | 135, 7 |
| Hit area | 38 x 34 px | the same | the same |
| Bolts of one light fighter from front / side / rear until destroyed | 9 / 6 / 4 | 11 / 9 / 5 | 15 / 10 / 6 |
| Reach | cannon 700 px, rocket 1200 px | 400 px | 400 px |
| Raw damage per second, everything hits | about 80 until it gets hot | about 90 | about 110 |

**Hull and turret** are the slowest of all tanks, slower than on a Claymore: turning round takes 4 s, so whoever gets behind a Lance has it. The turret still turns 30 degrees/s faster than the hull (F-01 R2).

Description in the selection: "Long range". Pictures: `yellow_tank`, `yellow_tank_turret`.

**Heavy cannon:** 120 physical per shell, 700 px/s, range 700 px, no spread, picture and size of the medium bullet (16 x 8 px). 10 heat per shell, at least 0.3 s between the two, 5.5 s for reloading, 60 shells, large, with ammunition.

- One shell destroys a light fighter from the front (87 raw needed) at angles from 46 degrees on. Two straight into the rear destroy a Bulwark (228), from the front it takes 4.
- Per second 39 raw damage, less than the heavy autocannon (49), but from nearly twice as far.
- **Heat decides between its weapons:** from cold it can fire everything twice. After that, either shells all the time and a pair of rockets every 22 s, or a pair every 8 s and no shells.
- **Alone it is weak on purpose:** light fighters come up to 300 to 400 px, and there it has neither armour nor speed. That is what its teammates are for.

**Rocket and swarm:**

| Value | Rocket, each | Swarm missile | For comparison |
| --- | --- | --- | --- |
| Launch speed | 150 px/s | 200 px/s | tanks drive up to 90 |
| Engine starts after | 0.4 s | 0.25 s | |
| Acceleration, top speed | 900 px/s², 700 px/s | 800 px/s², 450 px/s | bolt 400, bullet 500 px/s |
| Turning | none | 140 degrees/s | small missile 80 |
| Damage | 125 explosion | 10 explosion | small missile 30 in total |
| Range | 1200 px | 800 px | bolt 500, bullet 400 |
| Chooses targets up to | never | 750 px away, so that it reaches them (QA-07-r1-1) | small missile 1000 |
| Size | 24 x 12 px, like the small missile | 14 x 7 px, the same picture | |

| Value | Rocket launcher, each | Swarm launcher |
| --- | --- | --- |
| Per press | 1 rocket | 12 missiles, 60 ms apart, fan of 50 degrees in total |
| Pause until the next press | 6 s | 6 s, the salvo included |
| Heat | 20 (pair 40) | 40 |
| Ammunition | 20 | 24 salvos |
| Hardpoint, type | small, with ammunition | small, with ammunition |

**Rocket.** Time to 200 / 350 / 500 / 800 px: 0.8 / 1.05 / 1.3 / 1.7 s. So it is slower than a bolt up to 500 px and faster beyond.

- One hit destroys a light fighter from any side, unless it is flatter than about 40 degrees (78 raw damage needed from the front). Both together, nearly straight into the rear, destroy a Bulwark (240 needed). From the front that takes 5 rockets.
- Per second it does what the two light autocannons of a Broadsword do (250 / 6 = 42 raw damage, 41), but in one blow and at three times the range.
- **Aiming with the hull.** At a standing light fighter, the hull may be off by this much (measured):

  | Distance | Both hit | One hits | Lead for one that crosses at 175 px/s |
  | --- | --- | --- | --- |
  | 300 px | 2 degrees | 7.25 | about 30 degrees |
  | 600 px | 1 degree | 3.5 | about 22 degrees |
  | 900 px | 0.5 degrees | 2.25 | about 20 degrees |

  At 45 degrees/s, a short tap on a key (about 0.05 s, estimated) turns the hull by 2.25 degrees, so short taps bring it to within about 1.1 degrees of any direction: enough for both up to about 550 px, and for one up to 900 px and more. A lead of 20 to 30 degrees takes about half a second of turning. Rockets are meant for enemies that stand, come straight closer or turn slowly: light fighters drive straight at a standing Lance.

**Swarm.** About 1.0 s to 350 px, the last missile 0.7 s later. What twelve missiles (120 raw damage) do to light fighters from the front:

| In sight | Each gets | Result |
| --- | --- | --- |
| 1 | 12 | destroyed, 8 are enough |
| 2 | 6 | shield gone, half of the hull too |
| 3 | 4 | 32 of 40 shield points gone |
| 4 | 3 | 24 of 40 shield points gone |

- **That makes it a support weapon:** without its shield, a light fighter needs 2 bullets instead of 6.
- Per second it is as strong as the single missiles (20 raw damage), and its ammunition lasts for 2.7 times the damage. That eases the problem of the empty Bumblebee (backlog), but does not solve it.
- **Swarm or barrier:** 40 heat are 2.5 s of barrier under fire from one light fighter, out of 6.6 s.

**For the team:**

| All hit a teammate | Broadsword from behind (60 raw needed) | Claymore from behind (86) | Tanks with a shield |
| --- | --- | --- | --- |
| both rockets, 82 | destroyed | almost destroyed | survive |
| both shells, 79 | destroyed (66 needed) | survives with about 15 structure (94 needed) | survive |
| all 12 missiles, 40 | rear gone, half of the structure too | rear gone, a sixth of the structure | survive |

So nobody should stand in front of a Lance. The swarm is less dangerous, but its fan is wide: it wants free space in front, which the carrier of the barrier has anyway.

## Feedback

- **Rocket:** glides without a flame. When the engine starts, a short flash, then a flame until the end. The large explosion at the hit.
- **Swarm:** every missile has a small flame while its engine runs, and a small explosion.
- **Cannon:** one large bullet per shot.
- **Bars:** both launchers with their cooldown and ammunition, as today for other weapons. The cannon shows the shells in the magazine, the rest and the time until it is reloaded (`MiniCooldownBar` can do that already).
- No mark on the enemies that a swarm has chosen: the missiles show it.

## Out of scope

Rockets that steer or are steered, damage with a radius, locking on to a target by hand, enemies with missiles or defence against them, supply of ammunition, choice of equipment, sound.

### Size

Two steps that can each be played: 1. `engine`, the rocket and the Lance (R1 to R3, R10, R11), 2. `spread` and the swarm (R4 to R7). Tests that use the missile of the Bumblebee need new numbers. With the Lance, seven tanks fill the one row of the selection.

## Acceptance criteria

- [ ] R2, rule check: a rocket is 60 px away after 0.4 s and 320 px (within 5) after 1.01 s, with 700 px/s from then on. The same with 30, 60 and 144 steps per second.
- [ ] R2: fired at a standing light fighter 350 px away, straight ahead, both rockets hit after 1.05 s (within 0.1). They fly along the hull, wherever the turret points.
- [ ] R3: with 25 heat left, one press fires one rocket, with 45 two, with 15 none.
- [ ] One rocket destroys a light fighter from the front at a right angle. Two destroy a Bulwark from behind, and 5 are needed from the front.
- [ ] R5: a salvo at one standing light fighter, 350 px away: at least 10 of 12 missiles hit, and it is destroyed. The same at 150 px, number to be reported. With two, three and four in sight, the targets chosen differ by at most one missile.
- [ ] R5: an enemy behind a wall gets no missile.
- [ ] R6: when one of two targets is destroyed in flight, its missiles turn to the other one.
- [ ] R7: a swarm costs 40 heat and leaves the raised barrier without extra heat. Just below 80 heat it makes the barrier collapse, at 81 it does not fire (QA-07-r1-2: the barrier adds its heat first).
- [ ] R8: both rockets into the rear of a standing Broadsword of a teammate destroy it.
- [ ] A Bumblebee fires with three players and 7 enemies in the room, once with targets and once without: the time per drawn frame in Firefox, before and after, to be reported (ADR-003, limits).
- [ ] R10: the Lance can be chosen with keyboard, gamepad and touch, all seven tanks are fully visible in the selection. 9, 6 and 4 bolts at a right angle into front, side and rear destroy it. Its hull turns at 45 and its turret at 75 degrees/s, and it passes the check of F-01 R2 without an exception.
- [ ] R11: a held trigger fires two shells 0.3 s apart (within 0.05), then nothing for 5.5 s (within 0.1). With one shell fired and the trigger let go, the second one is ready for as long as the player likes. The same after a room change.
- [ ] R11: one shell destroys a light fighter 600 px away from the front at a right angle, two destroy a Bulwark from straight behind.
- [ ] Broadsword and Claymore fire, hit and heat up as before.
- [ ] Rooms 1 to 3 can be played with Lance and Bumblebee without errors in the browser.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Did you turn your front to an enemy for the rocket, and was it a risk? | damage of the rocket, 125 to 150. If it was no risk: pause, 6 to 8 s |
| Does the late start of the engine feel right, and can you still hit? | start of the engine, 0.4 to 0.25 s |
| Did you look for long lines of fire? | top speed of the rocket, 700 to 850 px/s |
| Lance alone: hard, but possible? | hull in front, 80 to 100 |
| Lance with a teammate: did you stay behind, and did you care about the line of fire between you? | if you fought at the front: top speed, 55 to 45 px/s |
| Could you bring the hull onto a target for the rocket, without waiting for it too long? | too slow: hull 45 to 60 and turret 75 to 90 degrees/s (always both, F-01 R2). Not fine enough: a line along the hull of the Lance that shows where the rockets go |
| A rocket can hit an enemy that the team does not see at that moment, for example after the Lance has moved behind a wall. Did that feel right? | nothing to turn: a rocket would have to end when nobody sees its way, a new rule |
| Did you wait for the right moment for the swarm, instead of firing whenever it was ready? | heat, 40 to 60 |
| Did you ever have to choose between swarm and barrier? | heat, 40 to 60 |
| With two: did the swarm help the other one noticeably? | damage per missile, 10 to 13: four then take the shield off |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | The rocket does not steer (R2) | slight steering: easier, but the direction of the hull then hardly matters |
| 2 | It is fixed to the hull (R1) | on the turret: easier to aim, no commitment |
| 3 | The swarm shares out all enemies by itself (R5) | only enemies in front of the turret: more control, less to look at the room for |
| 4 | The swarm has ammunition and heat | heat only: the Bumblebee never runs dry |
