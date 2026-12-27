# QA F-01 Movement - round 2

- **Date:** 2026-12-27
- **Verdict:** not ready, because of one Major finding: next to a wall, a tank now drives straight through another tank (QA-01-r2-1, R8). The revised R7 is built as written, no tank gets caught at corners any more, and all five findings of round 1 are fixed.
- **Inputs:** `git diff 131fbfd..HEAD` (HEAD is 6732978), `features/F-01-movement.md` with the revised R7, `architect/F-01-movement.md`, [round 1](F-01-movement-r1.md)

## Checks and measurements

| Command | Result |
| --- | --- |
| `npm run check` | passes |
| `npm run test:browser` | 62 passed, 1 skipped (Firefox WebGL without a window), 2.0 min |

All other numbers come from throwaway Playwright tests in Firefox (Canvas) that step the game frame by frame, at 60 frames per second unless stated otherwise.

### Ends of walls

Seconds from the first contact until the tank is past the wall end at (448, 544) in room 1, input held.

| Overlap, heading | Claymore r1 | Claymore now | Wasp r1 | Wasp now | Allowed (Claymore / Wasp) |
| --- | --- | --- | --- | --- | --- |
| 1 px, 12 degrees | 6.3 | 0.15 | 1.6 | 0.12 | 0.3 / 0.2 |
| 2 px, 12 degrees (reproduction of r1) | over 12 | 0.32 | 3.2 | 0.22 | |
| 4 px, 20 degrees | over 12 | 0.30 | 4.0 | 0.18 | |
| 8 px, 29 degrees | over 12 | 0.28 | 5.7 | 0.18 | |
| 8 px, 30 degrees | | 0.28 | | 0.18 | 0.4 / 0.3 |
| 4 px, 5 degrees | | 1.52 | | 0.95 | 1.8 / 1.2 |
| 2 px, 1 degree | | 3.75 | | 2.40 | |
| 2 px, exactly head-on | | stands still | | stands still | as R7 says |

- The Broadsword, Hornet and Bumblebee need 0.12 to 0.32 s for the first five rows and 1.1 to 1.4 s at 5 degrees.
- In reverse all five tanks get past as well: 0.17 to 0.55 s for the first five rows, 1.6 to 2.5 s at 5 degrees.
- The scripted Hornet drives from the spawn point to the exit of room 1 in 24.1 s (29.1 s in round 1). It no longer stops for 4.6 s; the longest standstill is 0.2 s.
- All five tanks again drove from room 1 to 2 and back twice by script, without errors.

### Long walls

Speed along the hull / movement along the wall in px/s, input held, after 3 s. The top and the left wall give the same values.

| Angle | Claymore (expected) | Wasp (expected) | Claymore in reverse | Wasp in reverse |
| --- | --- | --- | --- | --- |
| 30 | 60 / 52.0 (60 / 52) | 90 / 77.9 (90 / 78) | 36 / 31.2 | 54 / 46.8 |
| 45 | 60 / 42.4 (60 / 42) | 90 / 63.6 (90 / 64) | 36 / 25.5 | 54 / 38.2 |
| 59 | 60 / 30.9 (30.9 along the wall) | 90 / 46.4 | 36 / 18.5 | 54 / 27.8 |
| 61 | 58.8 / 28.5 (28.2 along the wall) | 90 / 43.6 | 35.6 / 17.2 | 54 / 26.2 |
| 75 | 31.7 / 8.2 (31 / 8) | 49.6 / 12.8 (47 / 12) | 19.3 / 5.0 | 31.0 / 8.0 |
| 90 | 30.7 / 0 (30 / 0) | 48.0 / 0 (45 / 0) | 18.7 / 0 | 30.0 / 0 |

- What lies above the calculated values is the acceleration of one step, which R7 allows. Everything is within the 10 % tolerance.
- The other three tanks behave the same way. No speed changed during the measured second.
- After a head-on hit, letting go gives speed 0 in the next step, and reversing starts from 0, for all five tanks.

### Does a tank still stand still when it is pushed at an angle?

Not at walls. 800 random attempts (five tanks, rooms 1, 4, 5 and 6, any heading, forwards and in reverse) ended 446 times at a wall. None of these tanks moved slower than R7 allows. Only two cases stand still: exactly head-on, and in inner corners, where both directions are blocked (46 attempts).

### Contact in the open

| Case | Result |
| --- | --- |
| Driving at a standing enemy, eight directions | closest 54.8 to 56.0 px |
| The same with the enemy charging | closest 51.6 to 55.0 px (at least 50 required) |
| 10 px off the centre of a standing Bulwark or teammate | past after 2.82 s (Claymore, at most 4 allowed), 1.83 s (Wasp), 2.07 to 2.58 s (others); closest 54.9 px |
| The same in reverse | past after 2.98 to 4.68 s |
| Bulwark coming closer, 10 px off | past after 2.23 to 3.90 s; closest 53.8 px |
| Exactly head-on at the Bulwark | blocked at 55.3 to 55.9 px |
| Two player tanks: one standing, driving at each other, reversing into each other | closest 55.1 px, nobody is pushed, both can leave |

The first two rows cover all five tanks at 30 frames per second, and the three hover tanks also at 60 and 144.

## Findings

### Major

**QA-01-r2-1: next to a wall, a tank drives through another tank**

- **Severity / kind:** Major / defect
- **Route:** developer; architect if the order of contact and walls has to change
- **Where:** `src/rules/movement.ts`, `velocityInContact`; `src/entities/PhysicalEntity.ts:200`, `moveAround`
- **Relates to:** R8 ("neither can move closer") and its criterion of 50 px
- **Reproduce:** room 6, passage of 96 px at columns 12 to 14 (top at y = 128). An enemy stands in the middle at (432, 192), the tank starts above it at (432, 108). Heading 5 to 45 degrees off the direction of the passage, forwards held.

  | Passage of 96 px, 12 attempts per tank | Round 1 (131fbfd) | Now |
  | --- | --- | --- |
  | Wasp | always blocked, closest 45.6 px | 10 times through, closest 16 px |
  | Claymore | always blocked, closest 53.6 px | 8 times through, closest 16 px |

  Only the attempts exactly along the passage were always blocked. At 45 degrees the Wasp is through after 3.4 s, the Claymore after 5.5 s.

  Along the top wall of room 1, with a Bulwark standing 38 to 93 px below the edge of the wall (36 attempts per tank):

  | | Round 1 | Now |
  | --- | --- | --- |
  | Wasp, closer than 50 px | 14 | 24 |
  | Claymore, closer than 50 px | 8 | 22 |
  | Closest distance | 31 px | 6 px |

  A teammate next to the wall is no obstacle either (three of three attempts, closest 21 px). Four charging enemies and random input: closest 36.8 px, 51.0 px in round 1.
- **Cause (from reading the code, consistent with the measurements):** The contact rule turns the movement so that it leads past the other tank. If that way leads into the wall, Phaser then drops the part into the wall. What remains leads towards the other tank again, and nobody checks it a second time. In round 1 the tank lost its speed at that moment and mostly stopped. The new lower bound of half the top speed keeps it moving.
- **Consequence:** Rooms 4, 5 and 6 have passages of 64 to 96 px. An enemy there can be driven through by steering slightly towards the wall, which leads behind it and to its weak rear. R8 exists to prevent exactly that. The new test "gets past the end of a wall and around a tank" only covers the open room.
- **What would settle it:** the remaining movement must not lead towards a tank in contact after the wall has taken its part either; if nothing is left, the tank stands still. A browser test in a passage of 96 px, at a few angles, would cover it.
- **Missed in round 1:** the defect was already there in a weaker form (31 px along the wall). Round 1 only measured contact in the open.

### Minor

None.

## Previous findings

| Finding | Status |
| --- | --- |
| QA-01-r1-1, caught at the ends of walls | fixed, see the tables above. QA-01-r2-1 is a side effect. |
| QA-01-r1-2, check for the flash | fixed: it now fails with a timer of the scene |
| QA-01-r1-3, rules without a check | fixed: all four gaps are noticed now |
| QA-01-r1-4, repeated browser tests | fixed. The suite takes 2.0 instead of 2.1 min, with five new tests |
| QA-01-r1-5, unused function | fixed, removed |

### Do the new checks notice broken rules?

Changed in a copy, one at a time, all noticed:

- By `npm test`: no lower bound while pushing; factor 1.8 instead of 2; limit as a part of the current speed; any input counts as pushing; the limit in reverse uses the top speed forwards.
- By the browser tests: letting go counts as pushing; player tanks ignore each other; contact with outdated positions; the flash ends through the scene; the ring fills at 2.4 degrees; the light fighter turns at 100 degrees/s.

## Questions

None new. The revised R7 is still an assumption that the user has to confirm (Open questions in the feature file).

## Coverage

- **Met:** all four new criteria for R7 (momentum, long wall, end of a wall, R7 with R8 in the open).
- **Not met:** R8 next to walls.
- **Not measured again:** turret, armour, room changes and the comparison with the version before F-01. The diff does not change their code, and their tests pass.

**Not checked:**

- Firefox with WebGL in a window (20 tests passed there in round 1, the diff does not touch drawing).
- The Broadsword and the Claymore against a charging enemy with 60 and 144 frames per second from eight directions. At 60 they were only measured 10 px off the centre.
- Passages narrower than 96 px with an enemy inside, and the passage with the Broadsword, Hornet and Bumblebee.
- Defense mode, three player tanks.

**For the playtest:** whether hitting a wall is still noticed as a mistake (question in the feature file).
