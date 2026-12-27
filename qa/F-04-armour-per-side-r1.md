# QA F-04 Armour per side - round 1

- **Date:** 2026-12-27
- **Verdict:** ready. No hit was lost, counted twice or given to the wrong side, and nothing outside of F-04 has changed. Three Minor findings: two about documents, one about a missing test.
- **Inputs:** `features/F-04-armour-per-side.md`, F-01 R10 to R12 and R16 with feedback and criteria, `architect/F-04-armour-per-side.md`, ADR-001, commit 7ee99c2 on the branch `f-04-armour`. Compared with `master` at 265c5b7 on port 8000.

During this round the user decided on a new layout for the numbers in the bars and on a spark for flat hits. The present layout of the numbers (names and places) was therefore not looked at any further.

## Checks and measurements

The four parts of `npm run check` ran at the same time, the browser tests against an own server on port 8003.

| Command | Result |
| --- | --- |
| Type check, lint, rule checks, trial build | pass (lint: 0 errors, 152 warnings) |
| Complete browser suite (Firefox and Chromium) | 181 passed, 19 skipped, 4.8 min. Skipped are the touch tests in Firefox and one test that needs WebGL in Firefox |

### Hits

An independent calculation (the way of the shot cut with the four edges, one by one) was compared with the game.

| Test | Hits | Differences |
| --- | --- | --- |
| `contact` alone, 1,000,000 random steps, tank and shot both move, every direction of the hull | 240,385, of these 151,264 started inside | none in side, angle, time, missed or additional hits |
| Running game in Firefox, 4,200 random shots of all seven kinds (missiles and the piercing fusion shot included), from 0 to 140 px away | 2,656, of these 597 started inside | none: no hit lost, none counted twice, side and factor right, all damage on one side |

The second test had a Bulwark that stands, turns at 120 degrees/s, and turns while it drives in circles at 175 px/s, with 30, 60 and 144 steps per second, and a Broadsword of a player under enemy fire. The damage of missiles was only checked to be on one side, its amount is covered by `armour.spec.js`.

- **Long frames:** 8 bolts from all directions do exactly the same with frames of 16, 50, 100, 250 and 600 ms.
- **Equipment:** a hit that takes 20 of 50 structure destroys a piece at a roll of 0.39 and none at 0.41, from each of the four sides.
- **Explosions:** no shot has an area of effect.

### One light fighter against a Broadsword (R12)

| Hull turned by | 0 | 15 | 30 | 40 | 45 |
| --- | --- | --- | --- | --- | --- |
| Standing, bolts (expected) | 11 (11) | 11 (11) | 12 (12) | | 12 (12) |
| To and fro, 2 s each way, average of 24 runs (expected) | 11.0 | | 24.3 (23.4) | 22.0 (21.0) | 20.2 (19.3) |
| To and fro, 1 s each way | | | 19.5 | 20.5 | 19.1 |

At 30 degrees the length of the way decides the result: 0.5 s gives 12.0 bolts, 1 s 19.5, 1.5 s 24.0, 2 s and 3 s 24.3. See QA-04-r1-2.

### Before and after

The same input was played on `master` and on the branch, with damage switched off.

| What | Result |
| --- | --- |
| Broadsword, Bumblebee (with barrier) and Wasp alone, three players with two gamepads: driving, aiming, firing, barrier, room 2 and back. Position, direction, turret, heat, shield, enemies, number of shots and hits | the same. Runs differ now and then by one frame, on both versions alike. For every scenario there is a run on both sides with identical results |
| Heat, barrier, abilities and weapons in the bars, with one, two and three players | same places and sizes to 0.1 px. Only the bars of shield, hull and structure are different, as intended |
| Time per drawn frame, three players, Firefox with Canvas, three runs each | 11.7, 12.8 and 19.7 ms, before 11.2, 11.6 and 12.8 ms. Another suite may have been running during the last pair. The median is about 1 ms more, as the architecture says |

### Bars

- **Real fight with three players** (8 s of fire, player 2 destroyed, room 2, 1, 2) in Firefox and Chromium: numbers, colours, filling, holes and direction were compared with the real points in every frame, about 2,680 comparisons per browser. No difference.
- **New run after the defeat:** the page reloads. One set of bars, full points, no flash, bars right for another 3 s.
- **Flash of the shield:** real bolts take the shield of a Wasp down with the 9th hit. The box is white once for 304 ms, then 13 more hits flash nothing.
- **Canvas in Firefox and Chromium, WebGL in Chromium:** broken sides, half a shield, no shield and the test tank look the same.
- **All five regular tanks** fought in room 1 until they were destroyed, without errors.

### `?debug`

- The script of the trial build contains neither `HullStrokes` nor the switch. The file with the strokes is not among the 103 sources of the source map. Its name only appears there in the text of `main.ts`.
- The trial build with `?debug` gives exactly the same picture as the development version without it. As a control, the development version with `?debug` shows the strokes.

### Do the tests notice broken rules?

Six rules broken in what the server delivers, no file of the project was changed.

| Broken | Noticed |
| --- | --- |
| The angle also counts for the barrier | yes, 2 tests |
| The drawing turns the wrong way | yes, 2 tests |
| The parts for left and right are swapped in the drawing | yes |
| The arrow is at the rear | **no**, QA-04-r1-3 |
| The name "Left" next to the number is wrong | **no**, not a finding because the numbers get a new layout. Its test should check that name and number belong together |
| A change of equipment gives every side the maximum of the front | no, but nothing in a run changes equipment |

## Findings

No Blocker, no Major.

### Minor

**QA-04-r1-1: documents that describe an earlier state**

- **Severity / kind:** Minor / defect
- **Route:** designer (feature files), architect (architecture)
- **Where and evidence:**
  - `features/F-04-armour-per-side.md:22` and `:32`: "the state of the code after step 1", one hull bar, and a flash in the rear "with a burst" (known before this round). The bars show the drawing, and the burst belongs to structure damage.
  - `features/F-04-armour-per-side.md:224-229`: "Still to be noted". The line for step 3 is done in F-01. The one for step 1c is not: neither F-01 nor F-02 says that its numbers of shots, times and points hold for hits at a right angle.
  - `features/F-04-armour-per-side.md:244`: "0 and 1 are built". All steps are.
  - `architect/F-04-armour-per-side.md:83`: the name of the file "must not appear in the source map" (known before this round). It has to appear there, because `main.ts` is included as text. Right is: not among its sources.
- **Consequence:** whoever reads F-01 or F-02 alone expects full damage at every angle, and whoever repeats the check of the build reports a false alarm.

**QA-04-r1-2: the criterion for the driving Broadsword leaves out what decides its result**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `features/F-04-armour-per-side.md:274`, also the table in lines 147 to 152
- **Relates to:** R12, in the game
- **Evidence:** measurements above. With 1.5 s or more each way the numbers are met within 10 %. With 1 s each way it is 19.5 instead of 23.4 bolts at 30 degrees (-17 %), with 0.5 s 12.0.
- **Consequence:** the check can fail although the game is right. No test of the project covers it, so it has to be repeated by hand after tuning. For tuning it also matters that short movements gain nothing over standing still.
- **Suggestion:** add "at least 1.5 s each way" to the criterion.

**QA-04-r1-3: no test notices an arrow at the wrong end of the drawing**

- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `tests/browser/hud.spec.js`, "on the screen" and "the drawing points where the tank points"
- **Relates to:** Bars, direction
- **Steps:** in `src/interface/TankPlate.ts`, draw the triangle of the arrow at `-tip` instead of `tip`. All 12 tests of `hud.spec.js` in Firefox still pass, because they only read the angle of the container and the largest distance of white pixels.
- **Consequence:** none today, the arrow is right. It is the only sign for the front in the drawing, so a mistake there would turn every reading around.

## Previous findings

None, first round.

## Questions

None beyond the two that are already in the feature file.

## Coverage

**Traced to a passing test or to the running game:** R1 to R3, R5 to R12, all criteria for values, team, bars, flash, burst, bar at the rear and strokes, and those of F-01 that F-04 changed (R12, R13 and R14, rear bar and burst).

**Seen only as single pictures:** whether the colours can be told apart. Holes, box and the three colours of a side are clear next to all three player colours.

**Not checked:**

- a real gamepad (simulated ones only)
- Firefox in a window with WebGL
- the defense mode
- whether R12 is too strong or feels right, and whether a glance at the drawing is enough in a fight

**For the playtest:** the questions in the feature file. In addition, try short and long movements at about 30 degrees to an enemy: only the long ones make the tank last about twice as long.
