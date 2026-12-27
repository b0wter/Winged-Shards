# F-07 Rocket and swarm: two weapons with an engine

- **Lane:** normal
- **Depends on:** [ADR-003](../architect/ADR-003-projectile-flight.md) (steps 1 and 2), F-03, F-04
- **Status of the design:** draft, one question open

## Goal

Two weapons that ask for a position instead of a quick aim, on the two tanks that need a clearer role.

- **Rocket (Broadsword):** strong and far, but fixed to the hull and slow to start. The decision: **do I turn my front straight at the enemy for this shot,** although turning a corner (F-04 R12) or driving to and fro (F-06) would protect me?
- **Swarm (Bumblebee):** twelve small missiles that share out all enemies they see. The decision: **fire now and take the shields off a group, or find a place where only one enemy is in sight and destroy it?** And: does the heat go into the swarm or into the barrier?

## What exists

| Now | Source |
| --- | --- |
| Only missiles turn, nothing changes its speed. Stages with an engine and `spread` are designed, not built | `src/entities/Missile.ts`, ADR-003 |
| Broadsword: heavy autocannon in the turret, two light autocannons on the hull (group 1). All fire the same bullets, up to 400 px. Its heat never matters | `MediumTank` in `src/entities/templates/PrefitTanks.ts` |
| Bumblebee: one missile (30 damage) every 1.5 s without heat, 36 in total, and the barrier (group 1) | `SupportHoverTank`, same file |
| Light fighters hold 300 to 400 px and stand still there. Closer than that they back off at 45 px/s | `src/ai/DefaultEnemyAi.ts` |

## Rules

### Rocket

- **R1** The Broadsword carries two rocket launchers in place of its two light autocannons, on the same hardpoints and in the same trigger group (1: right mouse button, LT). One press fires one rocket from each, side by side, 26 px apart.
- **R2** A rocket flies straight along the hull and never steers. It glides out slowly, then its engine starts and accelerates it (values below). Its damage is always the same, also before the engine starts.
- **R3** Heat and cooldown count per launcher, as for all weapons. If there is only heat left for one, one rocket fires.

### Swarm

- **R4** The Bumblebee carries the swarm launcher in its turret in place of the single missiles (group 0). One press fires 12 missiles one after the other, in a random fan around the direction of the turret.
- **R5** When its engine starts, every missile chooses its target: of all enemies that it can see itself, **the one that the fewest missiles of its salvo have chosen,** and among those the nearest. Missiles that have already hit count too. So a single enemy gets all twelve, two get six each.
- **R6** If the target is destroyed, or the team does not see it any more, the missile chooses again by R5. Without a target it flies on straight.
- **R7** The swarm goes into the same heat as the barrier (F-03 R4). It can be fired from behind the raised barrier. If it brings the heat to the maximum, the barrier collapses (F-03 R5).

### Both

- **R8** Everything else is as for other shots: sides and angle (F-04), barriers, walls, friendly fire with a factor of 0.33, no damage with a radius. Missiles never choose a teammate as a target, but hit whoever is in the way.
- **R9** Enemies carry neither.

## Starting values

All values are hypotheses.

| Value | Rocket, each | Swarm missile | For comparison |
| --- | --- | --- | --- |
| Launch speed | 150 px/s | 200 px/s | tanks drive up to 90 |
| Engine starts after | 0.4 s | 0.25 s | |
| Acceleration, top speed | 900 px/s², 700 px/s | 800 px/s², 450 px/s | bolt 400, bullet 500 px/s |
| Turning | none | 140 degrees/s | small missile 80 |
| Damage | 125 explosion | 10 explosion | small missile 30 in total |
| Range | 1200 px | 800 px | bolt 500, bullet 400 |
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
- Per second it is what the light autocannons did (250 / 6 = 42 raw damage, before 41), but in one blow and at three times the range. A Broadsword loses its second weapon for a moving fight at close range.
- **Heat matters for the first time on this tank** (100, cools 5 per s): together with the heavy autocannon, three pairs in a row from cold, then one pair every 10 s.
- With the pair, an aim that is up to about 10 px off still hits with both, one that is up to about 35 px off with one.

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
| all 12 missiles, 40 | rear gone, half of the structure too | rear gone, a sixth of the structure | survive |

So nobody should stand in front of a Broadsword. The swarm is less dangerous, but its fan is wide: it wants free space in front, which the carrier of the barrier has anyway.

## Feedback

- **Rocket:** glides without a flame. When the engine starts, a short flash, then a flame until the end. The large explosion at the hit.
- **Swarm:** every missile has a small flame while its engine runs, and a small explosion.
- **Bars:** both launchers with their cooldown and ammunition, as today for other weapons.
- No mark on the enemies that a swarm has chosen: the missiles show it.

## Out of scope

Rockets that steer or are steered, damage with a radius, locking on to a target by hand, enemies with missiles or defence against them, supply of ammunition, choice of equipment, sound.

### Size

Two steps that can each be played: 1. `engine` and the rocket (R1 to R3), 2. `spread` and the swarm (R4 to R7). Tests that use the hull cannons of the Broadsword or the missile of the Bumblebee need another tank or new numbers.

## Acceptance criteria

- [ ] R2, rule check: a rocket is 60 px away after 0.4 s and 320 px (within 5) after 1.01 s, with 700 px/s from then on. The same with 30, 60 and 144 steps per second.
- [ ] R2: fired at a standing light fighter 350 px away, straight ahead, both rockets hit after 1.05 s (within 0.1). They fly along the hull, wherever the turret points.
- [ ] R3: with 25 heat left, one press fires one rocket, with 45 two, with 15 none.
- [ ] One rocket destroys a light fighter from the front at a right angle. Two destroy a Bulwark from behind, and 5 are needed from the front.
- [ ] R5: a salvo at one standing light fighter, 350 px away: at least 10 of 12 missiles hit, and it is destroyed. The same at 150 px, number to be reported. With two, three and four in sight, the targets chosen differ by at most one missile.
- [ ] R5: an enemy behind a wall gets no missile.
- [ ] R6: when one of two targets is destroyed in flight, its missiles turn to the other one.
- [ ] R7: a swarm costs 40 heat and leaves the raised barrier without extra heat. At 80 heat it makes the barrier collapse, at 81 it does not fire.
- [ ] R8: both rockets into the rear of a standing Broadsword of a teammate destroy it.
- [ ] A Bumblebee fires with three players and 7 enemies in the room, once with targets and once without: the time per drawn frame in Firefox, before and after, to be reported (ADR-003, limits).
- [ ] Rooms 1 to 3 can be played with both tanks without errors in the browser.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Did you turn your front to an enemy for the rocket, and was it a risk? | damage of the rocket, 125 to 150. If it was no risk: pause, 6 to 8 s |
| Does the late start of the engine feel right, and can you still hit? | start of the engine, 0.4 to 0.25 s |
| Did you look for long lines of fire? | top speed, 700 to 850 px/s |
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

## Open questions

1. **May the new weapons replace the old ones?** Suggestion: yes. The light autocannons and the single missiles then belong to no tank until there is a choice of equipment. The alternative is two more tanks in the selection: nothing is lost, but the old ones keep their weak roles. It also applies to F-09.
