# QA F-02 Local co-op - round 1

- **Date:** 2026-12-27
- **Verdict:** not ready, because of one Major finding: whoever holds the trigger while the room changes shoots a teammate in the back, up to destroying an undamaged tank (QA-02-r1-1). Everything else works: every acceptance criterion is met, and no team got stuck.
- **Inputs:** `git diff fa42a86..HEAD -- src tests public` (HEAD is e12562d), `features/F-02-local-coop.md`, `architect/F-02-local-coop.md`, `architect/ADR-002-input.md`, and the version before F-02 (fa42a86) for comparison

## Checks and measurements

| Command | Result |
| --- | --- |
| `npm run check` | passes (0 errors, 153 lint warnings) |
| `npm run test:browser` | 93 passed, 1 skipped (Firefox WebGL without a window), 2.4 min |

All other numbers come from throwaway Playwright tests in Firefox (Canvas) with simulated gamepads.

### Controls, measured on a Claymore

Identical at 30, 60 and 144 frames per second:

| Left stick | Speed | Turning |
| --- | --- | --- |
| 0.15 | 0 | not measured |
| 0.6 | 30 px/s | 30 degrees/s |
| 1 | 60 px/s, backwards 36 px/s | 60 degrees/s |

- Unplugged at 60 px/s with stick and trigger held: stands still when measured after 0.6 s (18.5 px further), no shot afterwards, the turret keeps its aim.
- Targets, player 1 at 350 px: the enemy stays with player 1 while player 2 is at 200 and 176 px, changes at 170 px, and then stays with player 2 at 200, 342 and 360 px.
- QA-01-r3-1 (locked in at the wall in room 5): the Wasp is 70 px away after 2.2 s.

### Playing through the rooms

Bots drive every player along the route search, aim, and fire at enemies.

| Run | Result |
| --- | --- |
| 3 teams (two and three players), 13 room changes each through all seven rooms and back, tanks that survive everything | all arrive, nobody stands still for 25 s |
| 24 runs, tanks can be destroyed, 587 times a gamepad is unplugged or plugged in (also under another number), 271 room changes | 12 teams reach the end, 12 end in the defeat screen. No errors, no team stuck. Tanks in the room, bars and messages match the state |
| 3 teams of three that never fire, enemies that survive everything | enemies block the way to room 4 (in room 2) and the passages of room 6 for as long as nobody shoots them. Otherwise all arrive |

- **Enemies in walls (R19):** never more than 14.4 px in all these runs.
- **Contact (F-01 R8):** closest distance 53.8 px in the runs, 53.9 px in the test below.
- **Three tanks in tight places:** 138 attempts at start points, exits, corners and passages of 64 px in rooms 1, 2, 4, 5, 6 and 7. All three push at random, then each one tries to leave while the others stand still. Only the middle one of three tanks in a passage can be locked in. An outer one could always leave, so a team that wants to can always sort itself out.

### Special moments

| Case | Result |
| --- | --- |
| Joining in the order of gamepads 3, 1, 0, 2 | 3 and 1 join, the others are ignored |
| Choice at the end of the row, over other tanks, confirming and taking back | as in R3 and R4 |
| Unplugged in the second before the run starts, or during a room change | the tank is there and waits with "NO GAMEPAD, PRESS A BUTTON" |
| Two gamepads come back at the same moment with RT held | both take over, nobody fires |
| Three players destroyed in the same frame, two of them in the exit | defeat screen |
| Player 2 destroyed while player 1 stands in the exit | the room changes at once |
| Last tank destroyed in the frame of the room change (constructed) | defeat screen |

### One player, before and after (R18)

The same inputs frame by frame for 45 s in every room, with Broadsword and Wasp, living enemies. Position, turret, hit points, heat, shots and all enemies are compared every 0.1 s.

- **10 of 14 runs are identical** to the last digit.
- **3 runs differ** from a moment on in which an enemy stands next to a wall (rooms 3, 5 and 7). R18 allows that.
- **1 run differs for another reason,** see QA-02-r1-7.
- A key that is held during a room change does nothing in the new room until it is pressed again. That was the same before.

### Room 5, changed walkable area

Seven enemies at once, which could not be destroyed and had no weapons: all get through the narrow passage in both directions (2.5 s and 1.75 s until all see the player) and through the corridor at y = 480 (2.25 s). They are at most 5.6 px outside the walkable area.

### Do the checks notice broken rules?

24 rules broken in a copy, one at a time: 23 are noticed. Not noticed: QA-02-r1-8.

### Speed

Room 3, three players and seven enemies, without drawing: 0.39 ms per frame on average.

## Findings

### Major

**QA-02-r1-1: a trigger held during a room change hits a teammate in the back**

- **Severity / kind:** Major / risk. The rules are followed, but together they do harm.
- **Route:** designer, then developer
- **Where:** `src/input/Gamepads.ts` (`silent` is only set at the start of the run), `src/entities/Player.ts`, `enterRoom`; the start points of rooms 2 to 5
- **Relates to:** R9, R10, R13, F-01 R11 (double damage in the rear)
- **Evidence:** On the first visit to rooms 2 to 5 the team stands in a row, 96 px apart, all facing right with the turret forward: player 2 behind player 1, player 1 behind player 3. A trigger that is still held fires at once. Measured in room 2, against undamaged tanks, if the trigger is let go 0.3 to 0.4 s after the change:

  | Who holds the trigger | Loss |
  | --- | --- |
  | Player 2, Claymore (RT held for 5.7 or 6 s before the change) | player 1's Broadsword is **destroyed**: one salvo of the heavy autocannon goes on after letting go |
  | Player 2, Hornet | 44 of 150 in 1 of 6 attempts, otherwise nothing |
  | Player 2, Wasp | 26 of 150 in 1 of 6 attempts, otherwise nothing |
  | Player 1, Hornet with the mouse | 44 of player 3's 210 in 3 of 3 attempts |

  It depends on whether the weapon gets ready in that moment. If RT and LT stay held and player 1 does not move, player 1 is destroyed within 3 to 5 s by a Claymore or a Hornet.
- **How to reproduce:** two players, Broadsword and Claymore. Player 2 holds RT for about 6 s, and both drive into the exit to room 2 while it is held.
- **Consequence:** the room changes without a pause, so nobody can react in time. Dead is dead, and nothing repairs hull. The players did not choose the line of fire, the game put them there.
- **What would settle it:** for example, buttons held during a room change stay silent until they are released, as at the start of the run. This has to include the mouse.

### Minor

**QA-02-r1-2: the team is thrown back when the one who drives ahead is lost**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/rules/exits.ts`, `checkExits`
- **Relates to:** R16
- **Evidence:** Room 2, player 1 drives ahead and leaves the entrance, players 2 and 3 have not moved yet. When player 1 is destroyed, the other two are back in room 1 at once. The same happens to player 1 if player 2 drives ahead and the gamepad is unplugged.
- **Consequence:** This follows the letter of R16. But waiting at the start while one looks ahead is natural, and the players see a room change that nobody wanted, in the worst moment.
- **What would settle it:** accept it, or let the entrance work only for players who have left it themselves.

**QA-02-r1-3: a short loss of contact in the tank selection starts the run without player 2**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/rules/selection.ts`, `select`; `src/scenes/TankSelectionScene.ts`, `handleInputs`
- **Relates to:** R5, R6
- **Evidence:** Player 1 has confirmed, player 2 is still choosing. The gamepad is gone for one frame. Player 2 is removed, everybody left has confirmed, the run starts with one tank. A on the gamepad does nothing any more.
- **Consequence:** a loose cable or a wireless gamepad that drops out costs player 2 the whole run. Only reloading the page helps. B has the same effect, but on purpose.
- **What would settle it:** accept it, or take back player 1's confirmation when somebody leaves.

**QA-02-r1-4: the choice of a tank jumps if the stick trembles at the threshold**

- **Severity / kind:** Minor / risk
- **Route:** designer (R3 names one threshold for both ways), then developer
- **Where:** `src/rules/selection.ts`, `PushThreshold`
- **Relates to:** R3
- **Evidence:** A stick that changes between 0.49 and 0.51 for 20 frames moves the choice by four tanks. The simulated sticks of the tests jump from 0 to 1, a real one passes through the threshold and is never perfectly still.
- **Consequence:** a slow push can skip a tank.
- **What would settle it:** step at 0.5, and ready for the next step only below a lower value, for example 0.3.

**QA-02-r1-5: near the edge the aim of a gamepad is outside the screen**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/entities/Player.ts`, `showAim`
- **Relates to:** R9, Feedback "Aim on a gamepad"
- **Evidence:** A tank at x = 1760 that aims to the right has cross and ring at x = 2060, the screen ends at 1920. At y = 900, aiming down, both are at y = 1200.
- **Consequence:** within 300 px of an edge there is no sign of the aim in that direction. The exits are at the edges. Only the short line on the turret is left. A mouse pointer cannot leave the screen.

**QA-02-r1-6: a tank without its gamepad can block the only way through room 5**

- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** corridor at x 1184 to 1472, y 448 to 512 in room 5
- **Relates to:** R11, R16, F-01 R8
- **Evidence:** The corridor is 64 px wide and the only connection between the exits to rooms 1 and 6. Player 1 pushes for 8 s against a waiting tank and stops 56 px before it. On a grid of 16 px this is the only such place in the seven rooms.
- **Consequence:** without a gamepad that takes over, player 1 has to destroy the teammate to reach the other side. The team is not stuck: the exit on player 1's side still works.

**QA-02-r1-7: an enemy no longer sees a player along the edge of a wall**

- **Severity / kind:** Minor / risk
- **Route:** architect
- **Where:** `architect/F-02-local-coop.md`, section View, "Only rays that touch a wall without entering it differ"; `src/rules/sight.ts`
- **Relates to:** R18
- **Evidence:** Room 5, one player. The enemy stands at (544, 448), the Wasp at (1181.8, 447.9), with 11 tiles of wall between them. Before F-02 the enemy saw the player, fired and drove there. Now it does not.
- **Consequence:** the new behaviour is the right one, nothing has to change in the game. But this line enters the wall, so the sentence in the document does not cover it, and R18 does not name it.

**QA-02-r1-8: no check for enemies in contact with a third player**

- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `src/entities/Enemy.ts`, `step`
- **Relates to:** F-01 R8
- **Evidence:** If enemies avoid only the first two tanks, all co-op and team tests still pass (the rest of the suite was not run for this).
- **Consequence:** the current code is right. A mistake that affects only player 3 would go unnoticed.

## Real gamepads

Not testable here. This compares the code with the source of Firefox for Linux and with simulated values. **What the user may see on the first try:**

| What a real gamepad does | What happens |
| --- | --- |
| Opened as `http://<server>:8000` | no gamepad at all, as the feature file says |
| Firefox shows a gamepad only after its first button | works, the first A joins |
| Player 1 confirms before player 2 has pressed A | the run starts alone, and A does nothing any more. Player 2 has to join first |
| Sticks rest off centre (0.19 on the left, 0.3 on the right) | nothing moves |
| The stick reaches only 0.95, with 0.22 sideways | 56 instead of 60 px/s, and a slow turn of 1.5 degrees/s |
| Both axes at 0.75, a stick pushed diagonally | 41 px/s and 41 degrees/s. Full speed and full turning at once is not possible on a round stick, but on a keyboard it is |
| Common gamepads (Xbox, PlayStation) in Firefox for Linux | reported with the standard layout, triggers as values from 0 to 1. The game handles that |
| Older gamepads without the standard layout | the bottom button may be number 1, then A leaves or does nothing. If triggers are axes: RT and LT do nothing, and the turret turns to a wrong side and stays there, in Firefox only after the first pull. Simulated: it points to 135 degrees with the stick released. Only the browser console says why |
| Another number after plugging in again, two identical gamepads | works, only the number counts |
| Another window in front, the page still visible | Firefox keeps reading the gamepad, so player 2 drives on while player 1's keys go to the other window |
| Page hidden, button released meanwhile | Firefox updates the state on return, according to its source |
| One device listed twice, for example by a program that adds a virtual gamepad | one press of A joins as players 2 and 3, and B removes both. Then close that program |
| A radio receiver that stays connected when the gamepad is switched off | the browser reports no loss: the last values stay, there is no message, and the tank still counts at the exits. Unplugging the receiver helps |

The last two were not observed with real devices.

## Architecture and code

- The boundaries are kept: `src/rules/` does not import Phaser, `Gamepads` exists once and reads once per frame, `HudScene` and `RoomVisibility` own what the document assigns to them. Reading an input changes nothing.
- The old input classes, `numberOfPlayers`, C19 and C28 are really gone. No leftovers of the old way were found.
- `GameplayScene.ts` and `PlayerPlate.ts` still have unused imports, all older than F-02.

## Previous findings

| Finding | Status |
| --- | --- |
| QA-01-r3-1, two enemies lock a tank in | fixed: free after 2.2 s. The inner corner is accepted (assumption 10) |
| QA-01-r3-2, no check for the speed after a movement was taken back | open, not part of F-02 |

## Questions

1. **Designer:** What happens to triggers that are held while the room changes? Settles QA-02-r1-1.
2. **Designer or user:** Should losing the one who drives ahead bring the others back to the last room? Settles QA-02-r1-2.
3. **Designer:** Should the run wait for a new confirmation when somebody drops out of the selection? Settles QA-02-r1-3.

## Coverage

| Criterion | How |
| --- | --- |
| R2 to R5, R8, R11, R15 targets, R15 at the wall, R18 against the version before | measured here, and browser tests |
| R12, R16, R17, R19 | in the runs and special moments above, and browser tests |
| R7 and R10 (each control, triggers at 0.2 and 0.35), R9, R13, R14, three tanks in every exit, damage to a teammate, bars of three players, driving from room 1 to 2 | browser tests, read and passed. For R9, R13, R14 and R16 a broken rule was noticed |
| R18 without `navigator.getGamepads` | browser tests |
| Tank selection, bars, exit sign, both messages | looked at in Firefox (Canvas) and Chromium (WebGL), 1920 x 1080 |

**Not checked:**

- Real gamepads, and Firefox with WebGL in a window.
- The defense room (out of scope).
- Contact of three tanks position by position in room 3. It was only part of the runs.
- How smooth drawing is with three players.

**For the playtest:** let go of the triggers before driving into an exit until QA-02-r1-1 is fixed. Player 2 presses A before player 1 confirms. Watch whether the row at the start (player 2 behind player 1) also leads to accidents without a held trigger, and whether driving and turning at the same time feels too slow on the stick.
