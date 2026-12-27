# QA F-01 Movement - round 3

- **Date:** 2026-12-27
- **Verdict:** ready. QA-01-r2-1 is fixed: no tank gets through another one next to a wall any more. Two Minor findings are open.
- **Inputs:** `git diff e9122e5..HEAD` (HEAD is 71a9fde), `features/F-01-movement.md`, `architect/F-01-movement.md`, [round 2](F-01-movement-r2.md)

## Checks and measurements

| Command | Result |
| --- | --- |
| `npm run check` | passes |
| `npm run test:browser` | 64 passed, 1 skipped (Firefox WebGL without a window), 2.2 min |

All other numbers come from throwaway Playwright tests in Firefox (Canvas) that step the game frame by frame, at 60 frames per second unless stated otherwise. "All tanks" means the five regular ones.

### Contact next to walls

| Case | Round 2 | Now, all tanks |
| --- | --- | --- |
| Passage of 96 px (room 6), standing enemy, 0 to 45 degrees, forwards and in reverse, 50 attempts | closest 16 px, mostly through | closest 54.8 px, never through |
| Along the top wall of room 1 past a Bulwark, 180 attempts | closest 6 px | closest 54.7 px; past it only where the gap is wide enough (61 px between the centres) |
| Teammate next to a wall, Claymore, 3 attempts | closest 21 px, always past | closest 55.7 px, never past |
| Passages of 64 px (rooms 4 and 5) with an enemy inside, 60 attempts | not measured | closest 54.8 px, never through |
| Four charging enemies, random input for 2 min, Wasp | closest 36.8 px | closest 53.1 px |

- In the passages of 64 px every tank could go back: at least 70 px within 3 s.
- The Wasp gives the same distances in the 96 px passage at 30 and 144 frames per second, and stands perfectly still in the last second of pushing.

### What the fix could have broken

- **Ends of walls and long walls:** all values of round 2 are identical, for all tanks, forwards and in reverse.
- **Contact in the open:** two player tanks keep 55.1 px and more, as in round 2.
- **Leaving next to a wall:** Claymore, Wasp and Bumblebee, 14 positions of an enemy (30 or 54 px away) around a tank at the wall. From every one the tank gets away with several of the 12 headings tried, and it never gets closer.
- **Two player tanks at a wall:** pushing, following and leaving from inside each other works at 30, 60 and 144 frames per second.
- **Trembling:** none against standing tanks. Behind an enemy that moves more slowly, a Wasp follows in small steps: it stops for one or two physics steps, then moves up to 1.4 px. It never moves back by more than 0.05 px. This also happens without a wall's influence, so it comes from the contact rule, not from this fix.

### Two gaps from round 2

| Case | Closest distance |
| --- | --- |
| Charging enemy, eight directions, 60 and 144 frames per second | Broadsword 52.9 px, Claymore 54.7 px |
| The same in defense mode with a spawned enemy | Wasp 53.1 px, Claymore 54.7 px |

All tanks tested could leave afterwards.

### Playing with living enemies

- **Driving through:** all tanks, firing, room 1 to 2 and back twice, and 5 to 6, 6 to 1 and 4 to 2. All arrive without errors, the longest standstill is 0.2 s, no enemy was in a wall.
- **Hunting:** all tanks chase indestructible enemies in rooms 1, 4, 5 and 6 without firing, nine times per room, and then try to get away. The closest distance is 51.9 px. In 19 of 20 rooms the tank never got locked in between enemies. The exception is QA-01-r3-1.

## Findings

### Minor

**QA-01-r3-1: two enemies can lock a tank in**

- **Severity / kind:** Minor / risk
- **Route:** designer (R8 says "moving away is always possible"), then developer; fits into F-02
- **Where:** `src/entities/Enemy.ts`, `seesPointFromAllEdges`; `src/ai/DefaultEnemyAi.ts:116`
- **Relates to:** R8; backlog "Enemies stuck at walls"
- **Evidence:** In room 5 the hunting Wasp stood at the right wall, at (1856, 526), with a light fighter above (y = 470) and one below (y = 580). It did not move for 98 s, whatever it tried. One fighter kept pushing towards it at 175 px/s although it was 55 px away: one of its edges is at the wall and does not see the player, so it takes the player for hidden and drives to where it saw him last. Therefore it does not back off either.
- **How bad it is:** A tank that fires gets out. From the same position, with normal enemies, the Wasp destroyed one after 0.7 s and was free after 3.1 s. A tank that cannot fire stays locked in until it is destroyed. That can be the Bumblebee without missiles, or a tank that has lost its weapons.
- **A second case, only constructed:** in an inner corner, one standing enemy diagonally in front (30 to 60 degrees) is enough. None of the 12 headings gets the tank out, because every way leads closer first. This did not occur while hunting.
- **Not caused by this fix:** the behaviour of the enemies is older than F-01. Since R8 they are obstacles, so it matters now.
- **What would settle it:** accept it as long as a tank can fire, or let enemies in contact back off even if one edge does not see the player.

**QA-01-r3-2: no check for the speed after a movement was taken back**

- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `src/entities/PhysicalEntity.ts`, `undoMoveIntoContact`, last line
- **Relates to:** architecture, "leaves no velocity, so R7 treats it like a head-on hit"
- **Evidence:** Without `this.setVelocity(0, 0)` the new browser tests still pass.
- **Consequence:** The current code is right. If the line is lost, the tank keeps more speed at the wall than R7 allows, and nobody notices.

## Previous findings

| Finding | Status |
| --- | --- |
| QA-01-r2-1, driving through tanks next to walls | fixed |
| QA-01-r1-1 to QA-01-r1-5 | fixed in round 2; QA-01-r1-1 measured again, unchanged |

### Do the new checks notice broken rules?

Changed in a copy, one at a time. Noticed: the movement is not taken back; the other tanks are taken where they are now instead of at the start of the step; the check applies at any distance. Not noticed: QA-01-r3-2.

## Questions

1. **Designer or user:** May enemies lock in a tank that can no longer fire? The answer settles QA-01-r3-1.

The revised R7 is still an assumption that the user has to confirm (Open questions in the feature file).

## Coverage

All acceptance criteria are met, over the three rounds:

- **R1 to R6, R9 to R15, ring, bar and flash, room 1 with all tanks:** round 1. The browser tests for them still pass.
- **R7:** round 2, measured again in this round.
- **R8:** in the open in rounds 1 and 2, next to walls in this round.

**Not checked:**

- Firefox with WebGL in a window (passed in round 1, the changes since then do not touch drawing).
- Leaving next to a wall with the Broadsword and the Hornet, position by position. They were only part of the hunting and the passages.
- The passage of 64 px in room 4 from above: the tank already stops at the end of a wall there, before it touches the enemy.
- Three player tanks, or two player tanks and enemies together next to a wall (F-02).

**For the playtest:** whether following a slower enemy in contact looks smooth; whether enemies that block a passage are a nuisance.
