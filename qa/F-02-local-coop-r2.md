# QA F-02 Local co-op - round 2

- **Date:** 2026-12-27
- **Verdict:** ready. QA-02-r1-1 is fixed: nothing that is held during a room change fires any more, in no case tried. One new Minor finding is open.
- **Inputs:** `git diff e12562d..HEAD -- features architect src tests` (HEAD is b225f2e), `features/F-02-local-coop.md`, `architect/F-02-local-coop.md`, `architect/ADR-002-input.md`, [round 1](F-02-local-coop-r1.md)

## Checks and measurements

| Command | Result |
| --- | --- |
| `npm run check` | passes |
| `npm run test:browser` | 103 passed, 1 skipped (Firefox WebGL without a window), 2.7 min |

All other numbers come from throwaway Playwright tests in Firefox (Canvas) with simulated gamepads.

### Held triggers (R20)

| Case | Result |
| --- | --- |
| Three teams of three drive into the exit of room 1 while firing, with every trigger, button and mouse button held | all fire until the change, then no shot in 7 s in room 2, nobody loses a point |
| The same teams go on without letting go: 3, 7, 3, 2, 4, 2, 1 (new rooms and returns) | no shot, no loss |
| Everything pressed anew after that | all three fire within 0.1 s |
| RT and mouse held for 0.1 to 6 s before the change, let go 0 to 1 s after it (six combinations, including the 5.7 s and 6 s that destroyed a tank in round 1) | no shot, no loss |
| Let go for a single frame, then pressed | Hornet and Wasp fire in the next frame, the Claymore after two to three frames |
| Nothing held at the change, pressed at once | the same |
| Player 3 (Claymore) holds only RT, then also presses LT | RT silent, LT fires |
| Start of the run with everything held but A, and Q repeating | no shot |
| Player 3's tank is taken over with RT held, also in the frame of a room change | no shot until RT is pressed again |
| Burst of an enemy (constructed, 20 shots), change after 3 shots | the rest is lost, also after returning |

The Claymore needs the same two to three frames without any room change, so that is its weapon and not R20.

A salvo that starts in the last frame before the change is covered by a browser test. It fails when the rule is broken.

### Exits (R16)

Room 2, three players:

| Case | Result |
| --- | --- |
| 63 px out and back | nothing |
| 64 or 65 px out and back | room 1 |
| All three step out and back in ten times, up to 20 px | nothing |
| Player 3 scouts and comes back | room 1, the others come along |
| Player 1 ahead and destroyed | the others stay. When player 2 then drives 70 px out and back, room 1 |
| Player 2 ahead, loses the gamepad | the others stay, also after the gamepad is back. When player 2 drives back in, room 1 |

- **Room 7, one Wasp:** forwards for 0.05, 0.1 and 0.3 s and back again changes nothing. The old backlog entry is solved.
- **Can a team get stuck?** Not found. In rooms 2 to 7 player 1 drove out of the entrance and backed in again while two others waited there: the room changed every time. That includes rooms 4 and 7, where the entrance is the only exit.
- **Room 5** is the tightest: straight up, a tank stops at the wall exactly 64 px from the exit. That is enough. To the sides there is more space.
- **24 runs of scripted players** as in round 1, with tanks that can be destroyed (525 times unplugged or plugged in, 190 room changes): 17 end in the defeat screen, 6 reach the end, 1 was still on its way when the time was up. Players had more hull than in the game (300 to 1800), so that the runs last longer.
  - **Pauses:** in 5 of the 24 runs a scripted tank made no progress for 25 s or more. The cause of each is known, none is a defect of the game (see below).
  - **Bars:** once, in one sample, the text for a destroyed tank was not there yet. It was there in the next one (at most 1 s later).
  - **First attempts:** the script first had to learn the new entrance rule. Until then, two runs ended without progress, with the last survivor in or next to the entrance of room 7 (see QA-02-r2-1).

### Scripted tanks that stood still

All 24 seeds were replayed with a recording of positions, inputs and goals. The runs are not identical to the frame, but in all five the same tank stood still at the same time.

**The five pauses:** each tank had no gamepad for nearly all of the time, because the script had unplugged it. My measurement counted that time too.

| Seed | Tank, room | Position | Others in the room | With an input | Goal of the script |
| --- | --- | --- | --- | --- | --- |
| 4 | player 3, room 1, 35 s | 1314, 420 | nobody, no enemies | 10 % | exit to room 5 |
| 12 | player 2, room 2, 26 s | 934, 482 | nobody, no enemies | 9 % | exit to room 4 |
| 17 | player 3, room 3, 27 s | 1769, 783 | player 1 at 592, 767; player 2 at 722, 864 without gamepad; no enemies | 0 % | exit to room 2 |
| 18 | player 3, room 2, 28 s | 928, 960 | players 1 and 2 at 834, 118 and 401, 247; three enemies around 975, 350 | 4 % | exit to room 3 |
| 19 | player 3, room 6, 32 s | 190, 462 | player 1 at 223, 418; seven enemies, the nearest over 400 px away | 9 % | exit to room 1 |

- **The run that ran out of time** (seed 19) was slow, not stuck: with a longer limit it reaches the end after 439 s instead of 420 s.
- **Shorter pauses:** the replay has 128 pauses of 8 s or more. In 77 the tank had no gamepad for most of the time, in 32 it stood at its goal and waited for the others (at most 35 s, until player 3 had arrived).
- **The other 19** (8 to 19 s, with an input) were:
  - **(a) The script, most of them:** it turns on the spot between two route points, for example in front of the exit from room 2 to 4. A person driving straight on gets through there in 0.5 to 1.4 s (three tanks, four positions).
  - **(b) A teammate in the way:** in five of them a teammate stood within 70 px. The longest was 19 s in room 6: player 1 pushed against player 2, who had no gamepad and blocked the corridor at 1343, 537. It ended when player 2 was back. Without that, reversing and driving round the block takes 20 s, tried with the keys.
  - **(c) The game:** none.
- **A person's reaction:** I put the tanks back into the last recorded position of the five pauses, the 19 and the two longest waits, without enemies and with closed exits. In all 26, 1.5 s forwards or backwards moved the tank by 37 px or more, and it turned both ways by 89 degrees or more.

### Tank selection (R3, R5)

| Case | Result |
| --- | --- |
| Player 3 presses A and B in the same frame while 1 and 2 are ready | player 3 leaves, the others have to confirm again, no start after 3 s |
| Both gamepads drop out in the same frame, player 1 is ready | no start after 3 s, player 1 confirms again |
| Player 1 confirms in the same frame in which player 2 leaves | not confirmed, no start |
| Slow push and release with noise of 0.03 | one step |
| Noise between 0.4 and 0.6 for 5 s | one step |
| From full right straight to full left | one step each way |

The longer invitation ends at x = 1120 of 1920 and is readable at 1366 x 640.

### Left stick (R8)

Claymore, the same at 30, 60 and 144 frames per second. "Both" is the same deflection on both axes at once, with the same values:

| Deflection | Speed | Turning |
| --- | --- | --- |
| 0.19 | 0 | 0 |
| 0.45 | 30 px/s | 30 degrees/s |
| 0.69 | 58.8 px/s | 58.8 degrees/s |
| 0.7, 0.71, 0.95, 1 | 60 px/s | 60 degrees/s |

### Aim near the edges

- 160 combinations of ten positions (edges, corners, middle) and 16 directions: the cross is always inside the area of the rule, its direction is exact.
- It comes as close as 32 px to the centre of the tank, when the tank stands at the wall and aims at it.
- **Screenshots:** the cross stays readable at the edge of the tank. At the bottom the ring touches the upper border of the bars, but both can be seen.

### One player (R18)

- The same inputs frame by frame as in round 1, except that the triggers are pressed from the third frame on. Otherwise R20 itself would make the difference.
- 10 of 14 runs are identical to the version before F-02. The other 4 are the ones from round 1, for the same reasons (enemies next to walls, line of sight along a wall). R18 names both now.
- **W held during a room change:** the tank stands still until the first automatic repeat arrives and then drives, as before F-02.

### Do the checks notice broken rules?

15 rules broken in a copy, one at a time: all noticed (the one about the notes of the last visit only in a second attempt with fewer tests, because the first ran into my time limit). Among them: held triggers fire on the first visit or on return, the repeat of a key counts as a press, the salvo of the last frame goes on, a lost scout still opens the entrance, 60 instead of 64 px, notes of the last visit stay, confirmations stay when somebody leaves.

## Findings

### Minor

**QA-02-r2-1: nothing says why the entrance does not open**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/scenes/RoomExits.ts`, `update` (the sign shows only while somebody is missing)
- **Relates to:** R16, Feedback "Exit"
- **Evidence:** When everybody who counts stands in the entrance and nobody has been 64 px away, there is no room change and no sign. Observed in room 4: player 2 destroyed, player 1 waits in the entrance for 3 s, no text in the room. Before the fix one tiny step was enough, now it takes a whole tank length.
- **Consequence:** most likely after a loss: one tank waits in the entrance of room 4 or 7, the others are destroyed. The survivor stands in the only exit, and nothing happens. The way out is to drive 64 px away and back in, but nothing in the game tells.
- **What would settle it:** accept it and watch for it in the playtest, or show a short text in this case.

## Previous findings

| Finding | Status |
| --- | --- |
| QA-02-r1-1, held trigger hits a teammate | fixed |
| QA-02-r1-2, thrown back when the one ahead is lost | fixed |
| QA-02-r1-3, loss of contact starts the run | fixed |
| QA-02-r1-4, trembling stick | fixed |
| QA-02-r1-5, aim outside the screen | fixed |
| QA-02-r1-6, blocked corridor in room 5 | accepted (assumption 5) |
| QA-02-r1-7, line of sight along a wall | fixed: architecture and R18 name it |
| QA-02-r1-8, no check for a third player | fixed: the new test notices it |
| QA-01-r3-2, no check for the speed after a movement was taken back | fixed: the extended test notices it |

## Architecture and code

The changes follow the documents: devices report what is held, the tank decides what counts, the exits keep their own notes. The silent buttons in `Gamepads` are gone, not doubled.

## Questions

1. **Designer:** Does the closed entrance need a sign? Settles QA-02-r2-1.

## Coverage

- **Changed criteria** (R3, R5, R8, aim near the edge, R16 entrance, R20): measured here, and covered by checks or browser tests that passed. For the salvo in the last frame and the repeated trigger keys this round relies on the browser tests, which notice the broken rule.
- **All other criteria:** round 1. Their browser tests still pass.

**Not checked:** real gamepads, Firefox with WebGL in a window, the defense room, a trigger that is let go and pressed again within one frame.

**For the playtest:** the questions in the feature file. In addition: whether somebody stands in the entrance and wonders why nothing happens.
