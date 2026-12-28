# F-08 Recoil: the tank is pushed, the turret jumps

- **Lane:** normal
- **Depends on:** F-01, F-04, F-07 (heavy cannon of the Lance)
- **Status of the design:** agreed

## Goal

Big guns get a weight that one can feel: a push along the hull, and for single heavy shots a random jump of the turret to the side. The decisions:

- **In which direction do I drive while I fire?** Firing ahead costs a tank its speed when it advances, and helps it when it backs off.
- **Second shell now or in a moment?** The cannon kicks the turret away. Whoever fires again at once mostly misses, except from close by.

Firing to the side only shows its weight: the picture of the tank rocks, and nothing else changes.

## What exists

| Now | Source |
| --- | --- |
| No weapon has recoil. Autocannons scatter by a random angle per shot (heavy 6 degrees in total) | `spread` in `src/entities/templates/Weapons.ts` |
| Every shot of a salvo asks for the direction of the turret again, so a turret that moves already moves the shots | `internalTrigger` in `src/entities/Weapon.ts` |
| A tank has one speed along its hull and nothing sideways. The turret returns to the aim at its own rate | `drive` in `src/rules/movement.ts` (F-01 R1, R4 to R6) |

## Rules

- **R1** Every weapon has two values: the **jump** in degrees and the **push** in px/s. Both are 0 unless stated. They act once per shot, right after it has left, so a shot is never affected by its own recoil. Several projectiles in one shot count as one.
- **R2 Jump.** After every shot of a weapon on the turret, the turret jumps to a random side (left and right equally likely), by a random angle between half of the jump and all of it, wherever the gun points. Jumps add up.
- **R3** The turret turns back to the aim at its normal rate (F-01 R1), nothing else. The aim of the player does not move.
- **R4** Weapons on the hull have no jump, and the jump of the turret does not move them. The hull never turns because of recoil.
- **R5 Push.** It acts against the direction of the weapon, and only its part along the hull counts: the speed along the hull changes by **-push x cosine of the angle between weapon and hull.** Firing ahead pushes the tank back, firing to the rear pushes it forwards, firing sideways does not move it. The spread of a shot does not matter. Weapons on the turret and on the hull push alike.
- **R6** After that, the tank drives as always (F-01 R4, R5): without input it brakes, with input it accelerates again. So brakes and engine work against the push all the time.
- **R7** The push never makes a tank faster than its top speed forwards, in either direction. It never slows down a tank that already is.
- **R8 Walls and other tanks** stop a push like any other movement (F-01 R7, R8): no damage, nobody else is pushed, and the tank loses that speed. The push itself must not be taken for an obstacle: a tank that stands free is really moved.
- **R9** The recoil goes on for as long as the salvo does, also if the trigger or the gamepad is gone. It ends with the tank and with a room change (F-01 R9).
- **R10** Enemies have no recoil: they have no turret and their own way of moving.
- **R11** R2, R3 and R5 to R7 can be calculated without Phaser. The random number is handed in.
- **R12 to R14** Dropped for now (a larger jump and a slip to the side when firing sideways): the user fears that this might be too much to handle, and the visual feedback is enough.
- **R15 Rocking.** Every shot of a weapon with a push makes the picture of the tank lean sideways, away from the gun: the values below x sine of the angle between weapon and hull. So a shot straight ahead or to the rear does not rock it. During a salvo the picture stays leaning. After the last shot it swings back, once a little over the middle (about a third as far), and is still again after 0.5 s. This is only drawn: hit area, muzzle, bars and the direction of the hull stay as they are. The picture never turns, because its direction shows which armour faces the enemy.

## Starting values

All values are hypotheses, at the strong end on purpose.

| Weapon | Tank, place | Jump | Push per shot | Spread |
| --- | --- | --- | --- | --- |
| Heavy cannon, two shells | Lance, turret (F-07 R11) | 40 degrees, so 20 to 40 | 50 px/s | none |
| Heavy autocannon, 20 shots | Claymore, Broadsword, turret | 0 | 4 px/s | 6 degrees, unchanged |
| Medium autocannon, 10 shots | Claymore, hull, two of them | 0 | 2 px/s | 5, unchanged |
| Light autocannon, 5 shots | Broadsword, hull, two of them | 0 | 2 px/s | 4, unchanged |
| Lasers, missiles, rockets | all others | 0 | 0 | unchanged |

| Rocking (R15), gun at a right angle | Hull shifts by | Turret shifts by |
| --- | --- | --- |
| Heavy cannon, per shell | 3 px | 6 px |
| Heavy autocannon, during the salvo | 2 px | 4 px |
| At most, however many shots | 3 px | 6 px |

The weapons on the hull point straight ahead, so they never rock it.

**Autocannons lose no hits:** their spread is their recoil (measured with all guns, 250 to 390 px, before and after: Claymore 56.9 and 56.0 %, Broadsword 63.4 and 62.9 %). A rocket pushes itself, so its launcher does not kick.
Accepted exception (QA-08-r1-1): at the end of their range, at 410 to 425 px, they lose hits because the tank rolls out of reach, at worst from 24 to 12 % (Claymore in reverse, all guns, 425 px).

**Jump of the cannon.** The Lance turns its turret back by 75 degrees/s, so it needs 0.27 to 0.53 s. The second shell is ready after 0.3 s. How often does it hit a standing light fighter (36 px wide), whether the gun points ahead or to the side?

| Second shell | 150 px | 300 px | 500 px |
| --- | --- | --- | --- |
| at once (measured) | 65 % | 43 % | 27 % |
| after waiting, 0.53 s at most | 100 % | 100 % | 100 % |

That holds while the hull is still. If the hull turns away from the target at the same time, for example to aim a rocket at another one, only 30 degrees/s are left and the wait grows to 1.3 s at most.

So waiting is nearly always right from far away, and it is short. This is a rhythm to learn more than a hard choice. It becomes a choice when the target is about to disappear, or is close. Without the first shell, nothing changes: it always goes where the turret points.

**Push along the hull,** firing ahead:

| Situation | Claymore, salvo of the heavy autocannon | Broadsword, the same | Lance, one shell / two at once |
| --- | --- | --- | --- |
| standing, no input | moves back about 10 px | 2 px | 13 / 26 px |
| at top speed, still pushing forwards | from 60 to about 3 px/s, 1.4 s until it is fast again | from 65 to about 22 px/s, 0.7 s | from 55 to 5 px/s, 1.0 s / rolls back for a moment, 1.6 s |
| in reverse | from 36 to about 59 px/s for a moment | from 39 to about 45 px/s | from 33 to 55 px/s |

With the turret to the rear, a salvo brings a starting Claymore to its top speed after 0.35 s instead of 1.5. All three guns of a standing Claymore at once move it back by about 40 px, its own length. All of this is calculated.

## Feedback

- **Jump:** turret, line and ring jump visibly, and the ring is hollow while the turret is off by more than 2 degrees (F-01). **A full ring means: fire again.** Pointer and aim cross stay still.
- **Push:** the movement of the tank is the sign.
- **Shots to the side:** the rocking (R15).

## Out of scope

Recoil that moves the tank sideways or turns the hull, recoil when hit, recoil for enemies, weight of tanks, holding against it by hand or standing still to reduce it, recoil for lasers, muzzle flash, shaking the whole picture (three players share it).

## Acceptance criteria

- [ ] R2, R3, rule check: with random numbers handed in, a jump of +40 degrees on a Lance (75 degrees/s) is back to 17.5 after 0.3 s and to 0 after 0.54 s. Two jumps of +40 with 0.3 s between them add up to 57.5.
- [ ] R1, R2: 100 single shells with a still aim: every one leaves exactly in the direction of the turret, every jump is between 20 and 40 degrees, 35 to 65 of them to the left. The same limits with the gun at 90 degrees to the hull.
- [ ] R4: a shell changes neither direction nor place of the rockets on the hull, except by the movement of the tank.
- [ ] Heavy autocannon: the turret does not move while it fires, and over 20 salvos as many bullets hit a standing Bulwark at 300 px as before (within 5 points).
- [ ] R5, R6, in the running game: a standing Claymore moves back 10 px in a salvo straight ahead (within 3), a Lance 13 px per shell (within 3). At top speed, a Claymore is down to 3 px/s at the end of the salvo (within 5). With the turret at 90 degrees to the hull, both stay where they are (within 1 px).
- [ ] R7: no tank gets faster than its top speed because of recoil.
- [ ] R8: with a wall or a tank directly behind it, a standing Claymore does not move, damages nothing, and drives off normally afterwards. Without an obstacle it does move.
- [ ] R8, corners: 100 salvos of all guns next to walls and corners, with the turret in all directions, never leave a tank stuck or inside a wall.
- [ ] R10: enemies fire and move as before. Wasp, Hornet and Bumblebee drive and hit as before.
- [ ] R15: with the turret at 90 degrees, the pictures of a Claymore are shifted by 2 px (hull) and 4 px (turret) away from the target during a salvo, those of a Lance by 3 and 6 px at the peak after a shell (within 1 px each), and back in their place 0.6 s after the last shot (within 0.5 px). With the turret straight ahead they do not shift. Hits on the tank and the place of its own shots are the same with and without the rocking.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Does the cannon feel heavy, rather than broken? | jump, 40 to 30 degrees |
| Did you wait for the ring before the second shell from far away, and fire at once from close by? | if you never waited: jump, 40 to 50 degrees |
| Did the push change when you fired, or in which direction you drove? | push of the heavy autocannon, 4 to 5 px/s |
| Did you ever lose control of the tank? If so: | push of the medium autocannons, 2 to 1 px/s |
| Broadside: did you see that big guns shake the tank? | rocking, at most 6 to 8 px |
| Recoil can push a tank through an exit, for example a lone Claymore with its rear to the door that fires all guns. Accepted for now, because moving is moving (R8, QA-08-r1-2). Is that all right for you? | no value: an exit would only count for a tank that drives into it by itself, a new rule for F-02 R16 |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | "Vertical recoil along the hull" means that only the part along the hull pushes (R5) | always the full push to the rear: simpler, but wrong for a shot to the side |
| 2 | Weapons on the hull push too (R5) | only the turret: hull guns then have no recoil at all |
| 3 | The turret comes back at its normal rate (R3) | slower: more weight with smaller jumps, but one more value per weapon |
| 4 | No recoil for enemies (R10) | their shots scatter: easier to dodge, but it works against F-06 |
| 5 | A jump is never smaller than half of its value (R2) | from 0 on: then some shots have no recoil that one can see |
