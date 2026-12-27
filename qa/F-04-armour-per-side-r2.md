# QA F-04 Armour per side - round 2

- **Date:** 2026-12-27
- **Verdict:** ready. The damage of every hit is still right after the change in `Projectile.hit`, every flat hit throws its spark in the right direction, and nothing is cut off in the bars. Two Minor findings.
- **Inputs:** `git diff 72e4e19..4dd746b` on the branch `f-04-armour` (step 4: two diamonds, spark R13), the new criteria in the feature file, the findings of [round 1](F-04-armour-per-side-r1.md). F-06, which starts in the same commits, was not reviewed.

## Checks and measurements

| Command | Result |
| --- | --- |
| Type check, lint, rule checks, trial build | pass (lint: 0 errors, 152 warnings). The file with the strokes is still not among the sources of the build |
| Complete browser suite against port 8003, two browsers | 185 passed, 19 skipped, 6.7 min |

### Damage and signs of every hit

The independent calculation of round 1 now also works out the amount of damage for every layer, which sign a hit must show, and its direction. 4,200 random shots of all seven kinds in the running game (Firefox), at tanks that turn and drive in circles, with 30, 60 and 144 steps per second. The state of the target changed between full sides, broken sides and a shield.

| Target | Hits | Sparks | Bursts | Differences |
| --- | --- | --- | --- | --- |
| Bulwark, hit by a player (two runs) | 1,005 | 85 | 324 | none |
| Player's Broadsword, hit by enemies (two runs) | 1,090 | 98 | 377 | none |
| Teammate's Broadsword, hit by a player (factor 0.33) | 548 | 46 | 189 | none |

Compared for every hit: side, angle, points lost in shield, side and structure, number and kind of signs, direction of the spark. No hit was lost, counted twice or had two signs.

- **Direction:** along the edge that was hit, to where the shot goes as seen from the tank, for all four sides. No particle is more than 15 degrees off, and there are always 3 to 5.
- **Piercing shots** (fusion gun, 454 hits) show one sign per hit tank.
- **Barrier:** a bolt that is stopped at 180, 135, 110 and 100 degrees costs the same heat (6) each time and shows no sign.
- **Room change in the moment of a spark:** nothing is left in the room, no error.

### Bars

Three players (Claymore, test tank, Hornet) in Firefox with Canvas, Chromium with WebGL and with Canvas, looked at full, damaged and with both notices:

- The diamonds are right in all three, also "1000" next to "200". Nothing touches.
- **Cut off at the bottom:** nothing. The lowest row of the screen is empty in all three, the bar of the structure ends one row above it.
- **Destroyed tank:** the diamonds keep their numbers, dimmed to 30 %, in the next room and on return. "TANK DESTROYED" covers only the bar of the structure.
- **Real fight with three players**, room 1, 2, 1, 2, then defeat and a new run: all numbers, also the four of the shield, were equal to the real points in every frame, in both browsers.

### Are the two changed tests still worth something?

Yes. `coop.spec.js` and `barrier.spec.js` only leave out the text of the structure. They still compare everything else with the edges of the screen and with the bars of the neighbours. `hud.spec.js` now checks the visible digits of that text, which is stricter than its box was. With the bar of the structure 3 px lower, all three fail.

### Do the tests notice broken rules?

| Broken | Noticed |
| --- | --- |
| The arrow of the drawing is at the rear | yes |
| The armour of the left side stands on the right | yes |
| The bar of the structure is 3 px lower | yes, 3 tests |
| The factor for the angle is missing | yes |

## Findings

No Blocker, no Major.

### Minor

**QA-04-r2-1: the architecture does not know step 4**

- **Severity / kind:** Minor / defect
- **Route:** architect
- **Where:** `architect/F-04-armour-per-side.md`
  - line 24: `Contact` lacks `along`
  - line 45: `shot.hit(tank, side, factor)`, now it gets the whole contact
  - line 53: `RoomShots` multiplies the factor for the angle, and "nobody else knows about it". Now `Projectile.hit` does it, and `glancesOff` and the spark depend on the angle too
  - lines 122 to 129: the steps end with step 3
- **Relates to:** R12, R13
- **Consequence:** the document promises that R12 can be taken out in one place and names the wrong one. Whoever takes only the factor out there leaves sparks for hits that do full damage.

**QA-04-r2-2: the numbers of the structure are hard to read on a full bar**

- **Severity / kind:** Minor / preference
- **Route:** designer
- **Where:** `src/interface/StructureBar.ts:7`, white digits on `#AAAAAA`
- **Relates to:** Bars, room ("all numbers can be read, those of the structure included")
- **Evidence:** contrast of at most 2.3 to 1, with thin digits in Firefox with Canvas. They can be read, but are the faintest numbers in the bars. On the dark part of a damaged bar they are clear. Not caused by step 4: the colours are older, and the digits are even a little sharper than in round 1.
- **Consequence:** the structure is hardest to read while it is still full, so it matters little.
- **Suggestion:** a darker filling, or leave it until the playtest.

## Previous findings

| Finding | Status |
| --- | --- |
| QA-04-r1-1, outdated documents | fixed, in F-01, F-02, F-04 and the architecture |
| QA-04-r1-2, criterion without the length of the way | fixed, "at least 1.5 s each way" |
| QA-04-r1-3, no test for the arrow | fixed, the same mistake now fails a test |

The place of every number is covered by a test now, too.

## Questions

None.

## Coverage

**Traced to a passing test and to the running game:** R13 and the criteria for diamonds, room, notices, shield and destroyed tank.

**Not checked:** a real gamepad, Firefox in a window with WebGL, the defense mode, F-06.

**For the playtest:** whether the spark is noticed in a fight and understood as "that glanced off" (with random shots, 13 % of the hits on side or shield threw one, as the design expected), and whether the two diamonds can be read at a glance.
