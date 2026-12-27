# QA F-06 Enemies aim ahead - round 1

- **Date:** 2026-12-27
- **Verdict:** ready. No Blocker, no Major, one Minor (outdated sentences in two older feature files).
- **Inputs:** `features/F-06-enemies-aim-ahead.md`, `architect/F-06-enemies-aim-ahead.md`, branch `f-06-aim-ahead` at 16cbcf1 (with F-04 and the bigger shield, 4c4999e). While I worked, 691fc51 arrived; it changes only documents, so all results hold for it. Compared with port 8002 (F-04 without F-06).

## Checks and measurements

- `npm run check`: passes.
- Complete browser suite (`npx playwright test`, all projects, 3 workers) on the combined code: **192 passed, 19 skipped, 0 failed**, 5.3 min.
- My own probes ran in Firefox (Canvas), outside the project.

| What | Result |
| --- | --- |
| Aim against an independent calculation (meeting point found by stepping through time, not with the formula of the game): 100 combinations of distance (150, 250, 350, 450 px), speed (0, 27, 65, 90 px/s) and 8 directions, each with 30, 60 and 144 steps per second | The enemy looks at the meeting point within 1.3 degrees (30 steps), 0.7 (60) and 0.8 (144), while the point is up to 13 degrees ahead of the tank. The bolt passes the centre of a tank that keeps going by at most 1.3 px |
| Random driving with one, two and three players at 60, 144 and 30 steps, moving enemies, walls and contact, 78,637 decisions of light fighters with a target. Memory recalculated from the recorded positions | Largest difference 0.012 px/s in the memory and 0.0012 degrees in the direction. Includes 22 changes of target, 12 losses of sight with a later new sighting, 1,278 decisions with a wall in front of the point ahead (R4), and backing off, which always goes straight away from the tank itself |
| Three targets destroyed by real bolts, one after another | Nobody follows a destroyed tank, the next target starts at 0, no invalid angle. 85 steps in which the target was already destroyed: no error |
| Return to a room after 82 px/s, with one player destroyed elsewhere | First frame 0, then 0.02, 0.05, 0.11 px/s: it learns anew |
| Same input on 8002 and 8003: rooms 1 and 2 and back, one to three players, five runs each. Compared: place, velocity and target of every enemy in every frame, including searching and backing off | **Identical.** The first 2,530 frames are the same in all runs. After a room change there are two variants, one frame apart, and both occur with and without F-06. Only the direction differs, by up to 11 degrees; once the enemies turned round the other way, because their target had jumped behind them |
| Bulwark in the random fights, 26,118 decisions with a target | Always exactly at the tank |
| Pushing against a wall: head-on, at 45 and at 20 degrees | Real 0, 48.9 and 66.5 px/s, remembered 0.4, 45.5 and 62.8 along the wall: only the real way counts |
| Pushing against a teammate: standing, a little beside, driving away | Real 0, 65.8 and 59.4 px/s, remembered 3.2, 55.6 and 57.1 |
| Bumblebee with its barrier up, driving across | Real 42.5, remembered 42.1 px/s |
| Time per frame, 30 light fighters with a target, three players, without drawing, two runs each | 1.51 and 1.44 ms, before 1.45 and 1.37: about 0.07 ms more, less than the spread |

Share of the bolts that hit at 350 px, 119 bolts each, before -> with F-06:

| Each way | Broadsword | Wasp |
| --- | --- | --- |
| stands | 99 -> 99 % | 99 -> 99 % |
| 0.5 s | 98 -> 98 % | not measured |
| 1 s | 94 -> 74 % | 36 -> 25 % |
| 2 s | 43 -> 32 % | 17 -> 16 % |
| 3 s | 29 -> 40 % | 11 -> 15 % |
| 6 s | 15 -> 59 % | not measured |

This confirms the pattern in the feature file, including the best rhythm of about 2 s for the Broadsword. My values for 1 s are higher (74 instead of 55 %, before 94 instead of 82 %). It is one run with a script of my own, so I do not count that as a contradiction.

**Broken rules,** changed only in the files that the test browser received. All three were noticed by `aim.spec.js`: shot speed 30 % too high (2 tests), the Bulwark aims ahead too (1), wanted instead of real velocity (1). The crossing test alone does not notice the wrong shot speed, the tests for a new target and for the wall do.

## Findings

No Blocker, no Major.

### Minor

- **ID:** QA-06-r1-1
- **Severity / kind:** Minor / documentation (risk)
- **Route:** designer
- **Where:** `features/F-01-movement.md:132` and `:280`, `features/F-03-barrier.md:21`
- **Relates to:** F-06 R2, "one home per fact"
- **Evidence:** F-01 says about dodging that "27 px/s across the line of fire are enough", and in its playtest part that enemies aim at the current position and that aiming ahead would be the answer. F-03 says that enemies "aim at the centre of their target". With F-06 a light fighter hits a tank that drives straight on with 100 % of its bolts.
- **Consequence:** whoever plays or changes F-01 with its own text expects the opposite of what happens. A half sentence with a link to F-06 is enough.

## Previous findings

None, first round.

## Questions

None that hold up the feature.

## Coverage

| Rule or criterion | Code | Seen in |
| --- | --- | --- |
| R1 memory, real way | `rememberedVelocity`, `PhysicalEntity.realVelocity`, `DefaultEnemyAi.step` | rule check, `aim.spec.js`, random driving, pushing |
| R2 meeting point | `pointAhead` | rule check, 300 combinations in the game |
| R3 starts at 0 | `DefaultEnemyAi.compute`, `GameplayScene.resume` | `aim.spec.js`, random driving, destroyed targets, return |
| R4 wall in front | `DefaultEnemyAi.aimPoint` | `aim.spec.js`, 1,278 random cases |
| R5 only the direction | `DefaultEnemyAi.compute` | same input on 8002 and 8003 |
| R6 light fighters only | `src/entities/templates/Enemies.ts` | `aim.spec.js` (10 of 10 miss), random fights |
| R7 without Phaser, any step rate | `src/rules/targeting.ts` | rule check, 30, 60 and 144 steps |
| Barrier | unchanged | `aim.spec.js`, remembered velocity |

- **Difficulty (decision 2):** the developer measured 110 of 156 destroyed tanks (71 %). That lies between the 67 % before F-06 and the 85 % before F-04. I did not repeat these fights, nor the 23.9 hits at 30 degrees.
- **Not run:** my probes in Chromium or WebGL (the feature draws nothing, and the suite covers both), real gamepads, F-06 together with the touch controls.
- **To look at in the playtest:** whether you notice that driving straight on no longer protects, and find the rhythm of about 2 s with a heavy tank; whether light fighters still feel fair with several of them at once; whether the pillars in room 6 give a noticeable pause.
