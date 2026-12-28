# QA F-07 Rocket and swarm, the Lance with rocket and heavy cannon - round 1

- **Date:** 2026-12-28
- **Verdict:** ready. No Blocker or Major. One Minor finding and one question, both for the designer. QA-07-r1-1 of the swarm is fixed.
- **Inputs:** `features/F-07-rocket-and-swarm.md` (R1 to R3, R8 to R12), `architect/ADR-003-projectile-flight.md`, branch `f-07-rocket` at 1405da7 (code of 6c8dcd3). Compared with `master` on port 8000 (swarm, no Lance). The recoil (R12, F-08) is not built on purpose.

## Checks and measurements

- `npm run check`: passes.
- Complete browser suite (`npx playwright test`, all projects, 2 workers): **213 passed, 20 skipped, 0 failed**, 7.7 min.
- My own probes ran in Firefox (headless, so Canvas).

**Magazine.** I compared the game in every frame with my own model of R11, under random use: quick presses, holding, one shell left, heat of 80 to 100, gamepad lost and back, room changes to and fro, ammunition that runs out from odd and even numbers.

| Steps | Shells | Room changes | Deviations |
| --- | --- | --- | --- |
| 30 per second | 340 | 323 | 0 |
| 60 per second | 340 | 359 | 0 |
| 144 per second | 339 | 396 | 0 |
| uneven, 5 to 45 ms and single frames of 700 ms | 341 | 345 | 0 |

- Compared were: whether a shell fires, the text, the yellow colour and the share of the bar while it reloads and while it cools down. The last shells are fired, then the bar shows "0 / 0" and nothing reloads.
- Cannon destroyed while it reloads: "DESTROYED" at once and in the next room, no shot any more. Tank destroyed while it reloads: the bar stands still under "TANK DESTROYED", no error in the next room.
- The game has no pause. A hidden window counts as one long frame, which the uneven steps cover.

**Rocket and shell**

| What | Result |
| --- | --- |
| Way of a rocket after 0.4 / 1.01 s, with 30, 60 and 144 steps | 60 px / 312, 324, 317 px. The steps next to 1.01 s explain the differences, `flight.check.js` compares at exact times |
| End of range | Rocket 1202 to 1222 px, shell 700 to 712 px |
| Muzzle at a wall | Rockets explode at once, none gets through the wall. Along the wall both fly their whole way |
| Bulwark 42, 60, 80, 110 and 200 px away | Both rockets hit with full damage, also before the engine starts |
| One launcher destroyed | One rocket, heat of one |
| Two light fighters in line | The first rocket destroys the first one, the second flies on and hits the one behind |
| Teammate in front | Gets both. Two shells or two rockets into the rear destroy a Broadsword |
| Raised barrier of a teammate, from both sides | Rockets pass, no heat for the teammate |
| 30 room changes with rockets and shells in the air | Objects, flames, flashes, tweens and bodies do not grow |

**Damage by direction** (11 directions of the target, 350 px): two rockets destroy a light fighter from all of them, one is enough unless it hits at 30 degrees. One shell destroys it except at 45 degrees from the front, where 2 structure are left, as the feature file says ("from 46 degrees on"). A Bulwark from behind is destroyed by two rockets. One shell leaves 10 of 160 at its rear.

**Lance**

| What | Result |
| --- | --- |
| Turning, with 30, 60 and 144 steps | Hull 45.0, turret 75.0 degrees/s. The turret stays on a standing aim while the hull turns |
| Driving | 55 px/s, 134 px in the first 3 s, the same at all rates |
| Selection | With keyboard and gamepad, one to three players. By touch in `touch.spec.js`. All seven tanks fully visible |
| Picture | Hull, turret, hardpoints and hit area have the same measures as on Broadsword and Claymore. Shells leave from the barrel, rockets from both sides of the hull. No shield, no glow |
| Bars and armour drawing | Correct with one and three players |

**Unchanged:** 13 other tanks and weapons against `master`, 45 s each: 11,451 launches and 5,393 hits identical (3 Shotgun pellets more belong to the last trigger of the recording).

**Swarm fix (QA-07-r1-1):** one enemy at 300 px, a second one at 650 to 950 px: no missile is lost any more. From 850 px on, all 12 go to the near one.

**Time per frame,** 7 enemies, three tanks, median: nobody fires 15.1 ms drawn and 1.13 ms for the rules alone, the Lance 15.3 and 1.27, a Broadsword 14.9 and 1.20, all three 15.4 and 1.75. The Lance costs nothing that can be told from noise.

**Broken rules:** 17 different faults in copies, all noticed by a rule check or a browser test: turning rates, armour, swarm range, damage, steering, range of the shell, six faults in the magazine and its bar, flash, heat, places and trigger group of the launchers.

## Findings

### Minor

**QA-07-r1-5: the aiming marks end long before the range of the cannon**
- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/entities/Player.ts` (`showAim`), `AimDistance` in `src/rules/`
- **Relates to:** R11, goal ("a long, free line of fire")
- **Evidence:** read in the code and seen in screenshots, not tried by a person. The cross of a gamepad is always 300 px away, the ring of the turret at most 450 px. The shell flies 700 px. The ring is filled when the turret is within 2 degrees of the aim. At 700 px that is 24 px, and a light fighter is hit up to about 22 px beside its centre.
- **Consequence:** with a gamepad, the player has to extend the line by eye to more than twice its length, and a filled ring no longer promises a hit at the end of the range. It was made for tanks that reach 400 px. Suggestion: decide after the playtest, for example with a mark at the range of the weapon.

### Question

**QA-07-r1-6: a Lance destroys an approaching Bulwark without being hit once**
- **Route:** designer
- **Relates to:** R10, "alone it is weak on purpose"
- **Evidence:** both start 950 px apart, the Lance stands still and fires everything. The Bulwark comes straight closer at 60 px/s, fires more than ten bolts that all end after 500 px, and is destroyed after 7.3 s. The Lance has all its points.
- **Consequence:** in front of a long line of fire, the sturdiest enemy is no danger for this tank. Light fighters are: they see at any distance, fire at once and are within 400 px after 1 to 3 s. Settled by the playtest: is that the reward for the position, or too easy?

## Previous findings

- QA-07-r1-1 (swarm): fixed.
- QA-07-r1-2: the criterion is corrected. The missing sign is still a matter for the designer.
- QA-07-r1-3 and QA-07-r1-4: open for the playtest and the designer, not part of this round.

## Questions

QA-07-r1-6, for the user after the playtest.

## Coverage

| Rule or criterion | Traced to |
| --- | --- |
| R1, R2, way and time of the rockets, along the hull | `flight.check.js`, `lance.spec.js`, own probes |
| R3, heat for none, one or two | `lance.spec.js` |
| What rockets and shells destroy, R8 | `damage.check.js`, `lance.spec.js`, own probes |
| R9 | No enemy template has them |
| R10, selection, bolts until destroyed, turning rates | `lance.spec.js`, `touch.spec.js`, `damage.check.js`, `movement.check.js`, own probes |
| R11 | `gameplay.check.js`, `lance.spec.js`, own model |
| Broadsword and Claymore as before | Recordings against `master` |
| Rooms 1 to 3 without errors | Scripted fights in all three |

- **Not checked:** a real gamepad and a real screen, time per frame with WebGL, the Lance on a phone beyond choosing it (its driving with the stick is covered by `touch.check.js` as the slowest tank).
- The exact turning rates have no check of their own. `movement.check.js` only wants 30 degrees/s between hull and turret, so 40 and 75 would pass.
- **For the playtest, noticeable:**
  - Standing in the open, in sight of four light fighters, the Lance lasts 6 s, a Broadsword 6 s, a Claymore 7 s. In room 3 it is 4, 4 and 5 s.
  - With one shell left, there is no way to reload except to fire it (R11). Does that annoy between fights?
  - Two shells or both rockets destroy a Broadsword from behind in one press or hold. Did that happen, and was it clear why?
  - Do you notice that enemies fire at you from far away although their bolts never arrive?
