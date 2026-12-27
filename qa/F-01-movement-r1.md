# QA F-01 Movement - round 1

- **Date:** 2026-12-27
- **Verdict:** not ready, because of one Major finding: rule R7 makes a tank that grazes the end of a wall stop dead, often for longer than 12 s (QA-01-r1-1). The code does what R7 says, so the rule has to change, not just the code. Every acceptance criterion is met.
- **Inputs:** `features/F-01-movement.md`, `architect/F-01-movement.md`, `architect/ADR-001-game-rules.md`, backlog in `features/README.md`; commits ce17199 to 131fbfd (HEAD), compared with faa6d93

## Checks and measurements

| Command | Result |
| --- | --- |
| `npm run check` | passes; lint 0 errors, 163 warnings (168 before F-01) |
| `npm run test:browser` | 61 passed, 1 skipped (Firefox WebGL without a window), 2.1 min |
| `movement`, `view` and `armour` specs in Firefox with a window (private weston display, WebGL) | 20 passed, 1.5 min |

All other numbers come from throwaway Playwright tests in Firefox (Canvas) that step the game frame by frame with 30, 60 and 144 frames per second.

### Turret and driving

Measured at 60 frames per second, expected value in brackets.

| | Wasp | Hornet | Bumblebee | Broadsword | Claymore |
| --- | --- | --- | --- | --- | --- |
| Turret 90 degrees, s | 0.38 (0.38) | 0.50 (0.5) | 0.60 (0.6) | 0.75 (0.75) | 1.00 (1.0) |
| Turret 180 degrees, s | 0.75 (0.75) | 1.00 (1.0) | 1.20 (1.2) | 1.50 (1.5) | 2.00 (2.0) |
| 180 degrees with the hull turning along, s | 0.47 (0.46) | 0.60 (0.6) | 0.67 (0.67) | 0.87 (0.86) | 1.20 (1.2) |
| Hull rate, degrees/s | 150 (150) | 120 (120) | 120 (120) | 90 (90) | 60 (60) |
| To full speed, s | 0.50 (0.5) | 0.67 (0.67) | 0.88 (0.88) | 1.00 (1.0) | 1.50 (1.5) |
| Letting go, s / px | 1.0 / 45.8 (1.0 / 45) | 1.0 / 40.7 (1.0 / 40) | 1.0 / 35.6 (1.0 / 35) | 0.5 / 16.8 (0.5 / 16) | 0.6 / 18.5 (0.6 / 18) |
| Opposite input, s / px | 0.33 / 15.8 (0.33 / 15) | 0.40 / 16.7 (0.4 / 16) | 0.47 / 16.9 (0.47 / 16) | 0.33 / 11.4 (0.33 / 11) | 0.43 / 13.4 (0.43 / 13) |
| Full reverse, px/s | 54 (54) | 48 (48) | 42 (42) | 39 (39) | 36 (36) |

- 30 and 144 frames per second give the same distances. Times differ by at most one frame.
- From 135 to -135 degrees every turret takes the short way (90 degrees). On the target it moved by 0.000 degrees in one second, also with the hull turning.
- The distance to full speed was not measured cleanly here. The browser test checks it for the Claymore and the Wasp and passes.
- A single frame of 0.15, 0.3 or 1 s moves a Wasp by at most 3 px, without a jump or a change of speed.

### Contact

| Case | Closest distance of the centres |
| --- | --- |
| Five tanks, eight directions, driving at a standing enemy | 54.8 to 56.0 px |
| The same with the enemy charging at 175 px/s | 51.6 to 55.1 px (at least 50 required) |
| Two player tanks (Wasp, Hornet), one standing | 55.3 px, nobody is pushed |
| Two player tanks driving at each other | 55.1 px, both can leave |
| A player tank reversing into another | 55.2 px |
| Wasp with random input, four charging enemies, 2 min | 51.0 px, nobody in a wall |

Starting inside each other (0, 5 and 30 px apart, eight directions, at 30 and 60 frames per second), every tank could leave and none got further in.

### Armour and Bulwark

- Real salvos of the Claymore against the Bulwark: front and side 31 bullets, 6.38 s (expected 31, 6.4 s); rear 16 bullets, 0.45 s (16, 0.5 s).
- Laser of an enemy against 5 shield and 100 hull: front and side leave 89.44, rear 78.88 (89.4 and 78.9).
- The Bulwark stands at (1184, 512) facing 180 degrees with 0 / 450 / 100, turns 90 degrees in 3.00 s and does not move with the player at 150 px.
- The ring is filled up to 1.5 degrees from the aim and hollow from 3.0 degrees on (one step of the Claymore's turret is 1.5 degrees).

### Before and after

| | Before | After |
| --- | --- | --- |
| Light fighter, 23 s of approaching, backing off and searching | | same shots (12, 8, 15), damage (118.8, 92.4, 118.8) and heat; positions differ by about 4 px at most |
| Player heat after 2 s of cooling | 90 | 90 |
| Logic per frame, three enemies, turning and firing | 0.40 to 0.55 ms | 0.45 to 0.56 ms |
| Logic and drawing per frame | 8.8 to 9.7 ms | 9.4 to 10.1 ms |
| Sliding along a wall at 30 / 45 / 59 degrees, Claymore | 52.0 / 42.4 / 30.9 px/s | the same |
| Sliding at 61 / 75 degrees, Claymore | 29.1 / 15.5 px/s | 0.3 / 0.2 px/s |

The difference in the time per frame is about as large as the difference between two runs of the same version.

### Playing through

- All five tanks drove from room 1 to room 2 and back twice with scripted keys and mouse, fighting on the way, with a hull that cannot be destroyed. No errors, and every arrival was at speed 0.
- With normal hit points the script, which drives straight at four enemies, loses in room 1 after 8 to 11 s, before F-01 as well (Wasp, Claymore, Broadsword).
- Rooms 2 to 4, 5 to 6 and 6 to 1 with Wasp, Claymore and an unarmed Bumblebee: all arrive, at most 5 s later than before (Claymore, 38.9 instead of 33.8 s). No enemy was in a wall in any frame.
- An unarmed Bumblebee pushing at a light fighter in the narrow passages of room 6 is slowed down, not blocked, because the fighter backs off.

## Findings

### Major

**QA-01-r1-1: a tank that grazes the end of a wall stops dead and stays there**

- **Severity / kind:** Major / defect of the rule (the code follows it)
- **Route:** designer (R7), then developer
- **Where:** `src/rules/movement.ts`, `speedAfterObstacles`
- **Relates to:** R7
- **Evidence:** Time until the tank is past the upper end of the wall at (448, 544) in room 1, forwards held all the time (each attempt was stopped after 15 s, of which the way to the wall takes up to 3 s):

  | Overlap, heading | Claymore before | Claymore after | Wasp before | Wasp after |
  | --- | --- | --- | --- | --- |
  | 1 px, 12 degrees | 0.17 s | 6.3 s | 0.12 s | 1.6 s |
  | 2 px, 12 degrees | 0.25 s | over 12 s | 0.17 s | 3.2 s |
  | 4 px, 20 degrees | 0.28 s | over 12 s | 0.18 s | 4.0 s |
  | 8 px, 29 degrees | 0.37 s | over 12 s | 0.25 s | 5.7 s |

  It also happened by itself: the scripted Hornet stood still for 4.6 s at (416, 514) on its way from the spawn point to the exit of room 1.
  To reproduce: Claymore at (300, 538.7), heading -12 degrees, hold W.
- **Cause:** The end of a wall is a face across the direction of travel, so the angle to it is steep and the speed drops to 0. With every new step the wall takes most of the small speed again, so it never builds up, and the tank creeps sideways at under 1 px/s. For the same reason a tank at 61 degrees to a long wall stands still while one at 59 degrees slides at half speed. R7 says the speed "has to be built up again", but while the tank pushes against the wall it cannot.
- **Consequence:** The body is a square of 64 px that does not turn, the image of the Claymore is 44 x 40 px. So the tank hangs on corners that it visibly does not touch, and the player has to reverse or turn away. It looks like a fault, not like weight.
- **What would settle it:** a rule for grazing contact, for example keeping the part of the speed that leads along the wall, as before F-01, or not stopping at an overlap of a few pixels. Head-on driving can still end at speed 0.

### Minor

**QA-01-r1-2: the check for the flash after a room change cannot fail**

- **Severity / kind:** Minor / defect of the check
- **Route:** developer
- **Where:** `tests/browser/armour.spec.js:171`
- **Relates to:** architecture, "The flash must not end through `scene.time`"
- **Evidence:** With `scene.time.delayedCall` instead of `setTimeout` the test passes. With the room change 100 ms after the hit, the same change leaves the bar white (`ffffff`) for good. The test changes the room so early that Phaser has not yet activated the timer, and `removeAllEvents` only removes active ones.
- **Consequence:** The current code is correct, but the mistake the architecture warns about could return unnoticed. Waiting about 100 ms before the room change is enough.

**QA-01-r1-3: rules without a check that notices when they break**

- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `tests/browser/movement.spec.js`, `tests/movement.check.js`
- **Relates to:** R8, R13, R15, ring
- **Evidence:** These changes passed `npm test` and the browser tests closest to the rule (not the whole suite):
  - Player tanks ignore each other in contact (`Player.ts`, `step`). The rule works today (55 px, see above), but F-02 builds on it.
  - The ring fills within 10 degrees instead of 2.
  - The light fighter turns at 60 instead of 120 degrees/s.
  - Contact uses the positions of the entities instead of the bodies, which the architecture forbids because they are one step behind. The browser tests only run at 60 frames per second. How far tanks would get into each other at 30 was not measured.
- **Consequence:** The first gap is worth closing before F-02, the others when the tests are touched again.

**QA-01-r1-4: the browser suite repeats what the rule checks cover**

- **Severity / kind:** Minor / preference
- **Route:** developer
- **Where:** `tests/browser/armour.spec.js`, `playwright.config.js`
- **Evidence:** "The rear is an arc of 90 degrees" takes 14.8 s in Firefox and 30.2 s in Chromium for 28 shots. `tests/damage.check.js` checks the same limits for 97 hull directions in milliseconds.
- **What could be cheaper:** one hull direction (170 degrees, across 180) with one shot each for rear, side and front proves that flight and hull direction reach the rule. The armour tests, apart from the two for flash and burst, could run in Firefox only, like the combat tests. That saves about 60 s of the 360 s that all tests take together, so with three workers roughly 20 s of waiting (estimated, not tried).

**QA-01-r1-5: unused function**

- **Severity / kind:** Minor / preference
- **Route:** developer
- **Where:** `src/entities/PhysicalEntity.ts:191`
- **Evidence:** Nobody calls `setVelocityAndAngle`, and it ignores its angle. It is older than F-01, but F-01 put `moveAround` right next to it.
- **Consequence:** Whoever uses it instead of `moveAround` bypasses the contact rule.

## Previous findings

None, this is the first round.

## Questions

1. **Designer or user:** What should happen when a tank touches a wall at a steep angle and the player keeps the key pressed: stand still until he turns away, or slide on slowly? The answer settles QA-01-r1-1.

## Architecture and tidiness

- `src/rules/` imports nothing from outside. The lint rule reports an import of Phaser there (tried in a copy).
- Turret, driving, contact and damage are decided only in the rules, entities pass on input and results. Constants that apply to all tanks are in the rules, values per type in the templates, as designed.
- `resume()` lets the tanks stand still, `PlayerState` holds no motion, and the three colliders between tanks are gone.
- The old damage file is gone without leftovers.

### Do the checks notice broken rules?

Changed in a copy, one at a time. Noticed: the turret keeps its angle or the tank its speed on entering a room; walls never take the speed; shots leave towards the pointer; the side of a hit comes from the image instead of the flight; right turns the other way in reverse; the structure is not doubled in the rear; friendly fire without its factor. Not noticed: see QA-01-r1-2 and QA-01-r1-3.

## Coverage

| Criterion | Result | How |
| --- | --- | --- |
| R1, R2, R4, R5 | met | measured for all five tanks; distance to full speed by browser test |
| R3 | met | browser test, which notices the broken rule |
| R6 | met | hull rates measured; direction of travel by browser test with the Hornet |
| R7 | met as written, see QA-01-r1-1 | measured; reversing from the wall by browser test |
| R8 | met | measured, also between two players |
| R9 | met | browser test, and every arrival in the play-through |
| R10 | met | rule check and browser test |
| R11 | met | measured in the game |
| R12 | met | rule check and browser test |
| R13, R14 | met | measured in the game |
| R15 | met | rule checks, and measured in the game |
| Ring, bar, flash | met | ring measured and seen in screenshots; flash and burst by browser test |
| Room 1 with all five tanks | met | played by script without errors |

**Not checked:**

- Defense mode with contact. Only that the room can be entered (browser test).
- Three player tanks, or two in a room change (F-02).
- The play-through in Chromium and with WebGL. Only the test suite ran there.
- The frame rate on the screen in a real window. The times above are computing time.
- Real screens with 144 Hz.

**For the playtest:** corners and the ends of walls, first with the Claymore (QA-01-r1-1); whether turning looks smooth; whether the filled and the hollow ring are easy to tell apart in a fight.
