# F-08 Recoil: the turret jumps, the tank is pushed

- **Lane:** normal
- **Depends on:** F-01, F-04
- **Status of the design:** draft, one question open

## Goal

Big guns get a weight that one can feel, in two ways that the user has decided on: a random jump of the turret to the side, and a push along the hull. The decisions:

- **How close do I go?** From far away, a salvo from the turret scatters, from close by it hits as a whole.
- **In which direction do I drive while I fire?** Firing ahead costs a tank its speed when it advances, and helps it when it backs off.
- **Turret or hull?** Weapons on the hull are steady, but the tank has to face its target for them.

## What exists

| Now | Source |
| --- | --- |
| No weapon has recoil. A salvo scatters by a fixed random angle per shot (heavy autocannon 6 degrees in total) | `spread` in `src/entities/templates/Weapons.ts` |
| Every shot of a salvo asks for the direction of the turret again, so a turret that moves already moves the shots | `internalTrigger` in `src/entities/Weapon.ts` |
| A tank has one speed along its hull and nothing sideways. The turret returns to the aim at its own rate | `drive` in `src/rules/movement.ts` (F-01 R1, R4 to R6) |

## Rules

- **R1** Every weapon has two values: the **jump** in degrees and the **push** in px/s. Both are 0 unless stated. They act once per shot, right after it has left, so the first shot of a salvo is never affected by its own recoil. Several projectiles in one shot count as one.
- **R2 Jump.** After every shot of a weapon on the turret, the turret jumps by a random angle between -jump and +jump. Every angle is equally likely, and jumps add up.
- **R3** The turret turns back to the aim at its normal rate (F-01 R1), nothing else. So a tank with a quick turret holds the same gun more steadily. The aim of the player does not move.
- **R4** Weapons on the hull have no jump, and the jump of the turret does not move them. The hull never turns because of recoil.
- **R5 Push.** It acts against the direction of the weapon, and only its part along the hull counts: the speed along the hull changes by **-push x cosine of the angle between weapon and hull.** Firing ahead pushes the tank back, firing to the rear pushes it forwards, firing sideways does nothing. The spread of a shot does not matter. Weapons on the turret and on the hull push alike.
- **R6** After that, the tank drives as always (F-01 R4, R5): without input it brakes, with input it accelerates again. So brakes and engine work against the push all the time.
- **R7** The push never makes a tank faster than its top speed forwards, in either direction. It never slows down a tank that already is.
- **R8 Walls and other tanks** stop a push like any other movement (F-01 R7, R8): no damage, nobody else is pushed, and the tank loses that speed. The push itself must not be taken for an obstacle: a tank that stands free is really moved.
- **R9** The recoil goes on for as long as the salvo does, also if the trigger or the gamepad is gone. It ends with the tank and with a room change (F-01 R9).
- **R10** Enemies have no recoil: they have no turret and their own way of moving.
- **R11** R2, R3 and R5 to R7 can be calculated without Phaser. The random number is handed in.

## Starting values

All values are hypotheses, at the strong end on purpose.

| Weapon | Tank, place | Jump | Push | Spread, before -> new |
| --- | --- | --- | --- | --- |
| Heavy autocannon, 20 shots | Claymore, Broadsword, turret | 6 degrees | 4 px/s | 6 -> 3 degrees |
| Medium autocannon, 10 shots | Claymore, hull, two of them | (3, unused on the hull) | 2 px/s | 5, the same |
| Light autocannon, 5 shots | no tank after F-07 | 2 degrees | 2 px/s | 4, the same |
| Lasers, missiles, rockets | all others | 0 | 0 | the same |

A rocket pushes itself, so its launcher does not kick. Recoil becomes something that belongs to the two tracked tanks.

**Jump: only what the turret cannot make up for stays.** Between two shots of the heavy autocannon (30 ms), the turret of a Claymore turns back 2.7 degrees, that of a Broadsword 3.6. Every jump below that has no effect at all, and above it every degree counts. Average deviation = root of ((jump - turned back)³ / (3 x turned back)):

| Jump | Claymore, deviation | Bullets that hit a Bulwark at 300 px, well aimed | Broadsword, deviation |
| --- | --- | --- | --- |
| 5 | 1.2 degrees | about 95 % | 0.5 |
| **6** | 2.1 degrees | about 85 % | 1.1 |
| 7 | 3.1 degrees | about 70 % | 1.9 |

(calculated, roughly.) With 6 degrees, a Claymore hits with about 95 % at 200 px and 75 % at 400 px, before 100 and 93 %. **One salvo from behind destroys a Bulwark (16 of 20) reliably only up to about 250 px,** before at every range. The front still takes two salvos. The smaller spread keeps the start of a salvo exact, so one sees that the recoil makes it scatter. Stray bullets make the line of fire of a teammate wider.

**Push:** the brakes hold most of it, too (Claymore 3 px/s between two shots, Broadsword 3.9).

| Salvo of the heavy autocannon, firing ahead | Claymore | Broadsword |
| --- | --- | --- |
| standing, no input | moves back about 10 px | 2 px |
| at top speed, still pushing forwards | from 60 to about 3 px/s, 1.4 s until it is fast again | from 65 to about 22 px/s, 0.7 s |
| in reverse | from 36 to about 59 px/s for a moment | from 39 to about 45 px/s |
| turret to the rear, starting to drive | at top speed after 0.35 s instead of 1.5 | after 0.3 s instead of 1.0 |

All three guns of a standing Claymore at once move it back by about 40 px, its own length. All of this is calculated.

## Feedback

- **Jump:** turret, line and ring jump visibly, and the ring is hollow while the turret is off by more than 2 degrees (F-01). Pointer and aim cross stay still.
- **Push:** the movement of the tank is the sign.

## Out of scope

Recoil that turns the hull or pushes sideways, recoil when hit, recoil for enemies, weight of tanks, holding against it by hand or standing still to reduce it, recoil for lasers, muzzle flash, shaking the picture (three players share it).

## Acceptance criteria

- [ ] R2, R3, rule check: with random numbers handed in, a jump of +6 degrees is back to 3.3 after 30 ms on a Claymore (90 degrees/s) and to 0 after 67 ms. Two jumps of +6 with 30 ms between them add up to 9.3.
- [ ] R1: the first bullet of every salvo leaves within half of the spread (1.5 degrees) of the direction of the turret before the shot.
- [ ] R2: over 50 salvos with a still aim, the turret of a Claymore deviates by 2.0 degrees on average when a shot leaves (root mean square, within 25 %), that of a Broadsword by 1.1, and equally often to both sides (45 to 55 %).
- [ ] R4: a salvo of the turret changes neither direction nor place of the shots of the hull guns, except by the movement of the tank.
- [ ] R5, R6: the first two lines of the table for the Claymore, in the running game: 10 px (within 3), and 3 px/s (within 5) at the end of the salvo. With the turret at 90 degrees to the hull, a standing Claymore stays where it is (within 1 px).
- [ ] R7: no tank gets faster than its top speed because of recoil.
- [ ] R8: with a wall or a tank directly behind it, a standing Claymore does not move, damages nothing, and drives off normally afterwards. Without an obstacle it does move.
- [ ] R8, corners: 100 salvos of all three guns next to walls and corners never leave a tank stuck or inside a wall.
- [ ] R10: enemies fire and move as before. Wasp, Hornet and Bumblebee drive and hit as before.
- [ ] Hits of a Claymore on a standing Bulwark at 200, 300 and 400 px, 20 salvos each, before and after: to be reported, expected 95, 85 and 75 %.

## Playtest questions

| Question | If not, turn first |
| --- | --- |
| Does the heavy autocannon feel heavy, rather than broken? | jump, 6 to 5 degrees, only in steps of one |
| Did you go closer before you fired? | jump, 6 to 7 degrees |
| Did the push change when you fired, or in which direction you drove? | push of the heavy autocannon, 4 to 5 px/s |
| Did you ever lose control of the tank? | push of the medium autocannons, 2 to 1 px/s |
| Do Broadsword and Claymore feel different with the same gun? | nothing to turn at first: it comes from the turret rates (F-01) |

## Assumptions

| # | Assumption | Alternative |
| --- | --- | --- |
| 1 | Only the part along the hull pushes (R5). "Vertical recoil along the hull" is read like that | always the full push to the rear: simpler, but wrong for a shot to the side |
| 2 | Weapons on the hull push too (R5) | only the turret: hull guns then have no recoil at all |
| 3 | The turret comes back at its normal rate (R3) | slower: more scatter with smaller jumps, but one more value per weapon |
| 4 | No recoil for enemies (R10) | their shots scatter: easier to dodge, but it works against F-06 |

## Open questions

1. **May recoil cost damage?** Suggestion: yes, as above: about one bullet in six at 300 px, hardly any close by. Then distance is a decision. The alternative is a recoil that one sees but that hardly changes the hits (jump 5): it feels heavy and decides nothing.
