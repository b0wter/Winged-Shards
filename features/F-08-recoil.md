# F-08 Recoil: the tank is pushed, the turret jumps

- **Lane:** normal
- **Depends on:** F-01, F-04, F-07 (heavy cannon of the Lance)
- **Status of the design:** R1 to R11 agreed. Shots to the side (R12 to R15) are open, see the questions at the end

## Goal

Big guns get a weight that one can feel: a push along the hull, and for single heavy shots a random jump of the turret to the side. The decisions:

- **In which direction do I drive while I fire?** Firing ahead costs a tank its speed when it advances, and helps it when it backs off.
- **Second shell now or in a moment?** The cannon kicks the turret away. Whoever fires again at once mostly misses, except from close by.
- **Do I turn my hull to the target first?** (open, R12 to R15) Firing to the side makes a tank unstable: it slips and rocks, and the cannon jumps further.

## What exists

| Now | Source |
| --- | --- |
| No weapon has recoil. Autocannons scatter by a random angle per shot (heavy 6 degrees in total) | `spread` in `src/entities/templates/Weapons.ts` |
| Every shot of a salvo asks for the direction of the turret again, so a turret that moves already moves the shots | `internalTrigger` in `src/entities/Weapon.ts` |
| A tank has one speed along its hull and nothing sideways. The turret returns to the aim at its own rate | `drive` in `src/rules/movement.ts` (F-01 R1, R4 to R6) |

## Rules

- **R1** Every weapon has two values: the **jump** in degrees and the **push** in px/s. Both are 0 unless stated. They act once per shot, right after it has left, so a shot is never affected by its own recoil. Several projectiles in one shot count as one.
- **R2 Jump.** After every shot of a weapon on the turret, the turret jumps to a random side (left and right equally likely), by a random angle between half of the jump and all of it. Jumps add up.
- **R3** The turret turns back to the aim at its normal rate (F-01 R1), nothing else. The aim of the player does not move.
- **R4** Weapons on the hull have no jump, and the jump of the turret does not move them. The hull never turns because of recoil.
- **R5 Push.** It acts against the direction of the weapon. The speed along the hull changes by **-push x cosine of the angle between weapon and hull.** Firing ahead pushes the tank back, firing to the rear pushes it forwards. What is left of a shot to the side is R13. The spread of a shot does not matter. Weapons on the turret and on the hull push alike.
- **R6** After that, the tank drives as always (F-01 R4, R5): without input it brakes, with input it accelerates again. So brakes and engine work against the push all the time.
- **R7** The push never makes a tank faster than its top speed forwards, in either direction. It never slows down a tank that already is.
- **R8 Walls and other tanks** stop a push like any other movement (F-01 R7, R8): no damage, nobody else is pushed, and the tank loses that speed. The push itself must not be taken for an obstacle: a tank that stands free is really moved.
- **R9** The recoil goes on for as long as the salvo does, also if the trigger or the gamepad is gone. It ends with the tank and with a room change (F-01 R9).
- **R10** Enemies have no recoil: they have no turret and their own way of moving.
- **R11** R2, R3, R5 to R7, R12 and R13 can be calculated without Phaser. The random number is handed in.

### Shots to the side (open)

- **R12 Shaky broadside.** The jump is larger the further the gun points to the side: **jump x (1 + 0.3 x sine of the angle between weapon and hull),** 1.3 times at a right angle, 1.17 times at 35 degrees. It only matters for weapons with a jump, so not for autocannons.
- **R13 Slip.** Every shot also pushes the tank sideways, away from the gun: its sideways speed changes by **push x sine of the angle between weapon and hull.** The tracks grip again by themselves: the sideways speed falls to 37 % within every 0.15 s (exponentially), whatever the player does. This is the only exception to "without drifting sideways" (F-01 R6).
- **R14** Walls and tanks in contact stop the slip as in R8. **Slip and speed along the hull are judged separately:** slipping into a wall costs no speed along the hull, and a slip does not hide an obstacle in front. A room change ends the slip.
- **R15 Rocking.** The picture of the tank leans away from the shot: per 10 px/s of slip the hull shifts by 1 px and the turret by 2 px, at most 3 and 6 px. After the last shot it swings back, once a little over the middle (about a third as far), and is still again after 0.5 s. This is only drawn: hit area, muzzle, bars and the direction of the hull stay as they are. The picture never turns, because its direction shows which armour faces the enemy.

## Starting values

All values are hypotheses, at the strong end on purpose.

| Weapon | Tank, place | Jump | Push per shot | Spread |
| --- | --- | --- | --- | --- |
| Heavy cannon, two shells | Lance, turret (F-07 R11) | 30 degrees, so 15 to 30 | 50 px/s | none |
| Heavy autocannon, 20 shots | Claymore, Broadsword, turret | 0 | 4 px/s | 6 degrees, unchanged |
| Medium autocannon, 10 shots | Claymore, hull, two of them | 0 | 2 px/s | 5, unchanged |
| Light autocannon, 5 shots | Broadsword, hull, two of them | 0 | 2 px/s | 4, unchanged |
| Lasers, missiles, rockets | all others | 0 | 0 | unchanged |

**Autocannons lose no hits:** their spread is their recoil. A rocket pushes itself, so its launcher does not kick.

**Jump of the cannon.** The Lance turns its turret back by 60 degrees/s, so it needs 0.25 to 0.5 s. The second shell is ready after 0.3 s. How often does it hit a standing light fighter (36 px wide)?

| Second shell | 150 px | 300 px | 500 px |
| --- | --- | --- | --- |
| at once, gun straight ahead | 70 % | 45 % | 35 % |
| at once, hull at 35 degrees (corner, F-04), with R12 | 45 % | 25 % | 15 % |
| at once, to the side (evading, F-06), with R12 | 30 % | 10 % | 3 % |
| after waiting, 0.5 s at most, 0.65 s to the side | 100 % | 100 % | 100 % |

So waiting is nearly always right from far away, and it is short. This is a rhythm to learn more than a hard choice. It becomes a choice when the target is about to disappear, or is close. Without the first shell, nothing changes: it always goes where the turret points.

**Push along the hull,** firing ahead:

| Situation | Claymore, salvo of the heavy autocannon | Broadsword, the same | Lance, one shell / two at once |
| --- | --- | --- | --- |
| standing, no input | moves back about 10 px | 2 px | 13 / 26 px |
| at top speed, still pushing forwards | from 60 to about 3 px/s, 1.4 s until it is fast again | from 65 to about 22 px/s, 0.7 s | from 55 to 5 px/s, 1.0 s / rolls back for a moment, 1.6 s |
| in reverse | from 36 to about 59 px/s for a moment | from 39 to about 45 px/s | from 33 to 55 px/s |

With the turret to the rear, a salvo brings a starting Claymore to its top speed after 0.35 s instead of 1.5. All three guns of a standing Claymore at once move it back by about 40 px, its own length.

**Slip (R13),** firing at a right angle: way = sum of the pushes x 0.15 s, the same for every tank.

| | Way to the side | Fastest |
| --- | --- | --- |
| Salvo of the heavy autocannon | 12 px, a third of the width of the tank | 22 px/s |
| One shell / two at once | 7.5 / 15 px | 50 px/s for a moment |

The tank slips straight away from its target, so its aim stays right and slipping costs no hits. In a narrow place, a tank ends up at the wall. All of this is calculated.

## Feedback

- **Jump:** turret, line and ring jump visibly, and the ring is hollow while the turret is off by more than 2 degrees (F-01). **A full ring means: fire again.** Pointer and aim cross stay still.
- **Push and slip:** the movement of the tank is the sign, for shots to the side also the rocking (R15).

## Out of scope

Recoil that turns the hull (it would move the weapons on the hull too), recoil when hit, recoil for enemies, weight of tanks, holding against it by hand or standing still to reduce it, recoil for lasers, muzzle flash, shaking the whole picture (three players share it).

### Size

R1 to R11 can be built and played without R12 to R15. If those are dropped, a shot to the side does nothing, as in R5.

## Acceptance criteria

- [ ] R2, R3, rule check: with random numbers handed in, a jump of +30 degrees on a Lance (60 degrees/s) is back to 12 after 0.3 s and to 0 after 0.5 s. Two jumps of +30 with 0.3 s between them add up to 42.
- [ ] R1, R2: 100 single shells with a still aim: every one leaves exactly in the direction of the turret, every jump is between 15 and 30 degrees, 35 to 65 of them to the left.
- [ ] R4: a shell changes neither direction nor place of the rockets on the hull, except by the movement of the tank.
- [ ] Heavy autocannon: the turret does not move while it fires, and over 20 salvos as many bullets hit a standing Bulwark at 300 px as before (within 5 points).
- [ ] R5, R6, in the running game: a standing Claymore moves back 10 px in a salvo straight ahead (within 3), a Lance 13 px per shell (within 3). At top speed, a Claymore is down to 3 px/s at the end of the salvo (within 5).
- [ ] R7: no tank gets faster than its top speed along the hull because of recoil.
- [ ] R8: with a wall or a tank directly behind it, a standing Claymore does not move, damages nothing, and drives off normally afterwards. Without an obstacle it does move.
- [ ] R8, R14, corners: 100 salvos of all guns next to walls and corners, with the turret in all directions, never leave a tank stuck or inside a wall.
- [ ] R10: enemies fire and move as before. Wasp, Hornet and Bumblebee drive and hit as before.

If R12 to R15 are accepted:

- [ ] R12, rule check: with the same random number, 30 degrees become 39 at 90 and at -90 degrees, 35.2 at 35, 30 at 0 and at 180.
- [ ] R13: with the turret at 90 degrees, a salvo moves a standing Claymore 12 px away from the target (within 2), one shell a Lance 7.5 px (within 1.5), and less than 1 px along the hull. The direction of the hull does not change. The same with 30, 60 and 144 steps per second (within 15 %).
- [ ] R14: a Claymore that drives along a wall at top speed and slips into it keeps its speed (within 2 px/s). One that drives into a wall while it slips is slowed down as without the slip. A tank in contact is not pushed.
- [ ] R15: during a salvo to the side, the pictures of hull and turret are visibly shifted, and back in their place 0.6 s after the last shot (within 0.5 px). Hits on the tank and the place of its own shots are the same with and without the rocking.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Does the cannon feel heavy, rather than broken? | jump, 30 to 20 degrees |
| Did you wait for the ring before the second shell from far away, and fire at once from close by? | if you never waited: jump, 30 to 40 degrees |
| Did the push change when you fired, or in which direction you drove? | push of the heavy autocannon, 4 to 5 px/s |
| Did you ever lose control of the tank? | push of the medium autocannons, 2 to 1 px/s |
| Broadside: was the slip funny, and not annoying? | grip, 0.15 to 0.1 s. If you hardly saw it: 0.2 s |
| Broadside: did you see that the tank is unstable, without thinking about it? | rocking, at most 6 to 8 px |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | "Vertical recoil along the hull" means that only the part along the hull pushes there (R5) | always the full push to the rear: simpler, but wrong for a shot to the side |
| 2 | Weapons on the hull push too (R5) | only the turret: hull guns then have no recoil at all |
| 3 | The turret comes back at its normal rate (R3) | slower: more weight with smaller jumps, but one more value per weapon |
| 4 | No recoil for enemies (R10) | their shots scatter: easier to dodge, but it works against F-06 |
| 5 | A jump is never smaller than half of its value (R2) | from 0 on: then some shots have no recoil that one can see |

## Open questions

1. **Should firing to the side make a tank unstable like this (R12 to R15)?** Suggestion: yes, all of it. Claymore and Broadsword slip by a third of their width and rock, which costs no hits. Only the cannon of the Lance also jumps further. The alternative is the rocking alone (R15, then following the shots instead of the slip): cheaper, only for the eye, and no tank gets pushed to a wall.
