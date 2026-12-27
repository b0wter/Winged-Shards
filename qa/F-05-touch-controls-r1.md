# QA F-05 Touch controls - round 1

- **Date:** 2026-12-27
- **Verdict:** ready. Nothing changes on a computer, and no state got stuck. Two Minor findings.
- **Inputs:** `features/F-05-touch-controls.md`, commit 873d50f on the branch `f-05-touch` (dbd74eb after it only changes `features/README.md`). There is no architecture document. Judged as a tool for testing for one person.

## Checks and measurements

Everything ran against a copy of the commit on port 8004, so the server on 8002 was not touched.

| Command | Result |
| --- | --- |
| `npm run check` | passes |
| Browser tests `touch`, `hud`, `view`, `team`, `campaign`, `coop` (one worker) | 77 passed, 14 skipped, 4.7 min. The touch tests only run in Chromium |

Not run again: `armour`, `barrier`, `combat`, `movement`. The developer reports 159 passed and 14 skipped for the whole suite.

### Nothing changes on a computer

| Case | Result |
| --- | --- |
| Place and size of the picture in Firefox at 1920x1080, 1366x640, 1000x1000, 700x1100 and 2560x1300, compared with `master` | the same to 0.1 px, also after resizing. Mouse positions and zoom are the same too |
| Scrollable height of the page | `master` can be scrolled a little at three of the sizes, the branch cannot. An improvement |
| Menu of the right mouse button | suppressed, as before |
| Laptop with a touchscreen, confirmed with Q: mouse and W held, a finger lands, is dragged and lifted | mouse and W stay held, the aim stays where the mouse is |
| The same laptop, tapping | does nothing. On `master` Phaser's touch input is on, so a finger could act as the mouse there |
| Laptop, confirmed by touch | mouse and keys do nothing in this run, as R1 says |
| Touch, then Q, then Q again with a second player waiting | counts as confirmed with a key |

### Can something get stuck?

| Case | Result |
| --- | --- |
| Finger beyond the edge of the glass, lifted there | drives on while it is there, stops when lifted |
| One of two fingers cancelled | both sticks and the switch are let go. The finger that stays does nothing until it lands anew |
| The browser forgets to report a lifted finger (simulated) | the stick stays pushed until the next finger is lifted anywhere, then it is free |
| Page hidden and back, fingers still on the glass | everything let go, works again after landing anew |
| Window loses the focus but stays visible | sticks stay as they are |
| Bumblebee destroyed with both sticks and the switch in use | switch off, no errors, defeat screen, page reloads |
| Second run after the defeat, finger lifted or still on the glass | tank can be chosen by touch, run starts normally |
| Room change with fingers on the glass (Broadsword, rooms 2, 3, 2) | drives on, no shot in 2 s |
| Turned to upright and back in a fight | see QA-05-r1-1 |
| Positions after resizing to four sizes | a finger lands exactly on its ring |

Entering and leaving fullscreen was only tested as a change of size.

### The switch

- **Bumblebee:** collapse, above and below half heat, room change and returning to a room: one tap is enough each time (browser tests).
- **Broadsword:** the switch goes off with every room change, and one tap turns it on again. If the hull cannons are still reloading it lights up at once, and the first shot follows later.
- **Claymore:** has the same switch. Its hull cannons were not fired by touch.

### Do the checks notice broken rules?

13 rules broken in a copy, one at a time. 11 were noticed, among them: fires from 0.85, a second finger takes over the stick, switch stays on, cancel ignored, hidden page ignored, zoom for everybody, Phaser's own touch input on. Two were not, see QA-05-r1-2.

## Findings

### Minor

**QA-05-r1-1: fingers that stay on the glass while the picture changes its size are misread**

- **Severity / kind:** Minor / defect
- **Route:** developer
- **Where:** `src/input/TouchControls.ts`, `positionOf`. The centre of a stick is kept in pixels of the picture, and they mean another place on the glass after a resize
- **Relates to:** R4, R7, R10
- **Evidence:** both fingers down (left driving, right aiming at 0.67, no fire), window from 850x390 to 390x850, then 1 px of movement. The tank turns at half rate, aims elsewhere and **fires**. Turned back, it goes on until the fingers move or are lifted.
- **Consequence:** a few unwanted shots when the phone is turned, and possibly when fullscreen starts or ends. Lifting the fingers always ends it. A real phone may cancel the touches by itself when it is turned.
- **Suggestion:** let go of the sticks when the size changes, as for a cancelled touch.

**QA-05-r1-2: two rules without a test that notices**

- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `tests/browser/touch.spec.js`
- **Relates to:** R1, R3
- **Evidence:** both changes pass the touch tests that cover the area:
  - the aim cross is missing in a touch run (`hasPointer` true for player 1 in `GameplayScene.createPlayer`)
  - confirmed by touch, taken back and confirmed with a key counts as touch (`isConfirmedByTouch` not reset in `TankSelectionScene`). This needs a second player who has not confirmed yet
- **Consequence:** none today, both work. The first one would be felt at once on a phone.

## Code

Tidy and small: rules without Phaser in `src/rules/touch.ts`, one object that reads the glass, one that draws. The sticks go through `readPad`, so thresholds are not doubled.

## Questions

None.

## Coverage

- **Traced to a passing browser test or rule check:** all criteria of R1 to R10.
- **Measured here in addition:** R1 on a laptop, R2 at the edge, R6 for the Broadsword, R7, the layout on a computer.

**Only a real phone can show:**

1. Whether fullscreen starts after confirming, and what happens when it is left with a gesture. On an iPhone it may not be offered at all.
2. Whether swiping from the edge (back, home, notifications) cancels the touch, and whether the game is playable afterwards.
3. What turning the phone does with fingers on the glass (QA-05-r1-1).
4. Whether the left thumb gets in the way of the bars, and whether a notch covers something.
5. Speed, and whether the sticks feel immediate.
6. Whether 0.9 is far enough from aiming, whether the switch is in reach, and whether the texts can be read.

**Not checked:** iOS, Firefox on Android, the defense mode, co-op on a phone (out of scope).
