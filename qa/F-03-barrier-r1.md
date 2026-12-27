# QA F-03 Barrier - round 1

- **Date:** 2026-12-27
- **Verdict:** ready. No Blocker or Major. Two Minor findings, one about hits on a teammate in contact. The user still has to agree to the new hit detection: this report recommends it.
- **Inputs:** branch `f-03-barrier` at 83c0491, `git diff 3bcce38..HEAD`, `features/F-03-barrier.md`, `architect/F-03-barrier.md` (as in 056079e). "Before" is `master` on port 8000

## Checks and measurements

| Command | Result |
| --- | --- |
| `npm run check` | passes |
| All browser tests against the branch | 136 passed, 1 skipped (Firefox WebGL without a window), 3.5 min |

The tests ran against a server of the branch on port 8023, which delivers `scenes/RoomShots.ts` with the new class. Port 8000 does not. All other numbers come from throwaway Playwright tests in Firefox (Canvas).

### Hit detection for everybody (R9, R14)

**In fights:** 21 runs of scripted teams, 6930 hits. Each hit was compared with what a check at the end of the step, as on `master`, would have done with the same shot:

| Compared with `master` | Hits | Share |
| --- | --- | --- |
| the same tank in the same step | 6804 | 98.2 % |
| two tanks touched in the same step, now the first on the way | 57 | 0.8 % |
| would have flown past, now hits | 40 | 0.6 % |
| would have hit another tank | 29 | 0.4 % |

Of the 1817 hits on teammates, 14 would have missed on `master`, and 27 would have hit somebody else. Nobody would notice that in a fight.

**Firing next to a teammate:** the same shots on both versions, 1728 combinations of weapon, hull angle and position of the teammate, 56 to 96 px away, all weapons of four tanks: 1778 of 7776 shots hit the teammate before, 1875 now.

**Teammate beside or behind the shooter** (100 to 260 degrees from the line of fire), calculated for 20000 random directions. Share in which at least one shot of a trigger hits it, `master` -> now:

| Weapon | 56 px (contact) | 58 px | 60 px | 64 px |
| --- | --- | --- | --- | --- |
| Wasp, three bolts | 7.3 -> 20.5 % | 4.6 -> 13.1 % | 2.3 -> 8.4 % | 0.1 -> 1.5 % |
| Bumblebee, missile | 1.9 -> 11.2 % | 0 -> 5.3 % | 0 -> 1.2 % | 0 |
| Broadsword and Claymore, hull guns | 0.1 -> 2.4 % | 0 -> 0.8 % | 0 -> 0.1 % | 0 |
| Broadsword and Claymore, heavy cannon; Hornet | 0 | 0 | 0 | 0 |

- **Cause:** the body is a square of 64 px that does not turn. Diagonally in contact, the muzzle can already be inside the body of the teammate. On `master` such a shot often left it within its first step and was never noticed.
- **In the running game**, hull at 45 degrees, teammate at 90, 120, 150 and 180 degrees and 56.5, 60 and 66 px, three tanks, four shots each: only two cases differ. The Wasp hits at 90 degrees with one bolt more at 56.5 px (11 instead of 5 points) and at 66 px, where it missed before (5 points).
- **Start points of the rooms:** 96 px apart, side by side. No difference there.

### Can anything get through?

27500 random shots (bolts, bullets, missiles) from all sides at a carrier that drives, turns, raises and lowers at random, at 30, 60 and 144 frames per second. An own calculation judged every step:

- 4201 shots stopped, 3 passed although they should not, 9 were stopped although they started just behind the line or crossed it 1.5 px past its end. The ones I looked at started within about 1 px of the line and in the frame in which they were fired, or at the end. The architecture names this deviation (less than 2 px).
- **Two carriers face to face:** each stops what comes from its front. A shot fired between them goes to the right one. In contact (56 px) each is hit through the line of the other, as R10 says.
- **Homing missiles** from 72 directions, carrier still and turning: each one was stopped, hit or missed, never both. Missiles that start in front are stopped, also up to 80 degrees on the side to which the carrier turns.

### Heat and collapse

Against real enemies that stand still 300 px away:

| Enemies | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| Table in the feature file, s | 15 | 6.6 | 4.2 | 3.1 | 2.4 |
| Measured, s | 15.1 | 6.6 | 4.6 | 3.2 | 2.6 |

- After a collapse it is ready after 3.3 s in all five cases.
- **Tapping:** 0.05 s every 0.55 s overheats after a while (31 of 40 presses raise it). 0.3 s every 0.67 s ends in a collapse. Tapping does not beat holding.
- **Heat exchangers destroyed:** with one, collapse after 8.8 s and ready after 4.6 s. With both, 6.2 s and 7.5 s.
- **Weapon and barrier together:** both work, letting go of one does not affect the other.

### Going down and coming back

| Case | Result |
| --- | --- |
| Held through rooms 2, 3, 2, 1 (new and returning) | down in each, no line left, a new press raises it |
| Collapsed into room 2 and back to 1 | still collapsed, heat goes on falling, ready below 60 |
| Gamepad lost, back with LT held, taken over with LT held in a new room | down until LT is pressed again |
| Generator destroyed, also while collapsed | down, no ends left, drawing dark red |
| Carrier destroyed | down, nothing left |
| Window loses the focus while held | stays up and costs heat, the next release lowers it |
| Pressed and released within a frame | nothing happens |

### Driving (R11)

70 to 42 px/s within 0.4 s, 42 to 25 px/s in reverse. At walls head on, at 20 and 45 degrees, in a corner and in reverse the tank stops where it does without the barrier, with 22 instead of 36 px/s against the wall. Driven against a teammate in four ways, the carrier never got closer than 55 px. Without the barrier, the drives differ from `master` by 1 px at most.

### Playing

- **24 runs** with two and three scripted players, 165 room changes. 19 of them with a Bumblebee, which raised the barrier 120 times and let it collapse 12 times: 5 reach the end, 18 end in the defeat screen, 1 ran out of time. No errors in the browser.
- **The script of the developer that got stuck in room 2: it is the script.** The Bumblebee had fired all 36 missiles and stood still, because its script waits until the enemy 160 px in front of it is destroyed. The Claymore pushed against it and did not fire, because its script does not fire past a teammate. With the keys and the stick a person gets out at once: reversing, turning and driving on worked for both tanks from exactly that position.
- **Can the slower carrier block a team?** Not found. All pauses of 25 s or more were tanks without a gamepad or tanks that waited for the others.

### Readability

Line, collapse and bars are easy to see. The two points of the developer:

- **Dark red next to player 1's red:** clearly darker, and READY is missing. Good enough.
- **Orange ends after a collapse:** small, and they have the same colour as the bar at the rear of every tank. See QA-03-r1-2.

### Hint for the playtest: camping at the entrance

A Bumblebee and a teammate stand at the start points, turn towards the enemies and fire, but never drive:

- **Room 1:** with Claymore or Broadsword, two of four enemies come and are destroyed, the other two stay out of sight. The result is the same with and without the barrier. With the Hornet the team loses, after 20 s instead of 16 s.
- **Room 2:** nobody comes into view within 2 minutes.

So they do not win without moving. A script plays worse than a person, so please watch for it anyway.

### Do the checks notice broken rules?

17 rules broken in a copy, one at a time, all noticed. Among them: only the end of a step counts, the list instead of the order, the line 5 px shorter, stops from behind, held trigger raises it again, up after a room change, full speed.

**Cost:** 62 shots and 10 tanks with a raised barrier take roughly 0.04 ms per physics step on this computer.

## Findings

### Minor

**QA-03-r1-1: a teammate in contact beside or behind the shooter is hit more often**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/rules/shots.ts`, `contact` (a shot that starts inside counts as a hit at 0)
- **Relates to:** R9, R14, assumption 9
- **Evidence:** the table above. To see it: Wasp at 45 degrees, teammate at 90 degrees to the right, 66 px away, fire. On `master` nothing, on the branch 5 points.
- **Consequence:** firing away from a teammate can cost it a few points. The barrier makes it more likely, because it rewards staying close to the carrier. R14 names two differences and not this one.
- **What would settle it:** accept it and name it in R14. Or: a shot that starts inside a tank and flies away from its centre does not hit it. That would also remove the cases that exist on `master` today.

**QA-03-r1-2: the ends after a collapse look like the bars at the rear**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/entities/BarrierLine.ts`, `CollapsedColor` (0xff8800, the same as `RearBarColor` in `PhysicalEntity.ts`)
- **Relates to:** Feedback "Collapsed"
- **Evidence:** screenshot of a collapsed barrier: two strokes of 16 x 5 px in the orange of the rear bars, 160 px apart
- **Consequence:** teammates may not see that they have no cover, which is what the ends are for
- **What would settle it:** the playtest question "Can you see at a glance whether it is up, about to collapse or collapsed?"

## Architecture and code

The code follows the architecture: rules without Phaser, one place that decides what a shot meets first, state in the generator, drawing in an object per room. `ColliderCollection` lost what nobody uses any more. No duplicated mechanism found.

## Recommendation on the hit detection

**Agree to it.** 98 % of the hits stay exactly the same, and the rest is hardly noticeable. In return, hits no longer depend on where a step happens to end, and a barrier cannot work reliably without it. The only side effect worth a decision is QA-03-r1-1, and it can be changed in one function later.

## Questions

1. **User:** Do hits on tanks move into our own code? Recommendation above.
2. **Designer:** QA-03-r1-1: accept or let such shots pass?

## Coverage

- **Measured here:** R2 to R5, R7 to R12, R14, the table "How long it lasts".
- **By the browser tests and rule checks, which pass:** R1, R6, R13, the angles in R7, the salvos, flash, blinking and pieces, the bars of three players, the last criterion with two players.

**Not checked:** real gamepads, Firefox with WebGL in a window, the defense room, the fusion gun (no tank carries it).

**For the playtest:** the questions in the feature file. In addition: does anybody hit a teammate while firing away from it? Do the others see that the barrier has collapsed?
