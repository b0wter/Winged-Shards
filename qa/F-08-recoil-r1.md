# QA F-08 Recoil - round 1

- **Date:** 2026-12-28
- **Verdict:** ready. No Blocker or Major. Three Minor findings: two for the designer, one for the developer.
- **Inputs:** `features/F-08-recoil.md` (R1 to R11, R15), `architect/F-08-recoil.md`, F-01, branch `f-08-recoil` at 0481420 (code of 74e7300). Compared with `master` on port 8000, which has the Lance but no recoil.

## Checks and measurements

- `npm run check`: passes.
- Complete browser suite (`npx playwright test`, all projects, 1 worker): **224 passed, 20 skipped, 0 failed**, 15.8 min.
- My own probes ran in Firefox (headless, so Canvas), the one for touch in Chromium.

### The autocannons

Both versions fired exactly the same bullets, because the spread was a function of the number of the bullet. 96 situations with 6 salvos for each set of guns: Claymore and Broadsword stand, drive forwards, backwards or to and fro. The target is a light fighter that stands or crosses at 90 or 175 px/s, or a Bulwark, 250, 330 or 390 px away.

| Hits, before and after | Turret gun | Hull guns | All guns |
| --- | --- | --- | --- |
| Claymore | 67.6 / 67.1 % | 46.1 / 46.0 % | 56.9 / 56.0 % |
| Broadsword | 71.1 / 70.7 % | 50.5 / 50.5 % | 63.4 / 62.9 % |
| Largest difference for one kind of target (Claymore, 90 px/s) | 57.2 / 56.5 % | 0 / 0 % | 27.8 / 26.3 % |

So they hit as before. The turret does not move while they fire. Only at the very end of the range there is a difference, see QA-08-r1-1.

### Push

| | 30 frames per s | 60 | 144 | uneven, 5 to 90 ms |
| --- | --- | --- | --- | --- |
| Claymore, turret gun ahead | -7.5 px | -8.3 | -8.5 to -9.1 | -9.0 to -9.9 |
| Claymore, all guns | -39.1 px | -38.1 | -38.3 to -39.2 | -36.2 to -37.6 |
| Broadsword, turret gun ahead | -1.4 px | -1.4 | -1.4 to -1.8 | -2.7 to -3.1 |
| Lance, one shell | -12.1 px | -12.1 | -12.1 | -12.1 |
| Claymore at 60 px/s, slowest | 5.3 px/s | 3.3 | 3.3 | 7.3 |
| Lance at 55 px/s, slowest | 8.3 px/s | 6.7 | 5.8 | 7.5 |

- With the gun to the rear the same way forwards. With the gun at 90 degrees 0 px. All values are within the criteria. The differences between frame rates come from the times of the bullets and cannot be seen.
- **Faster than allowed: no.** The highest speeds in reverse are 58.3 (Claymore), 53.3 (Lance) and 62.8 px/s (Broadsword), always below the top speed forwards (R7). Over 30 s of driving backwards and firing, the average rises from 35.9 to 37.7, 33.0 to 33.8 and 39.0 to 40.5 px/s. Driving forwards with the gun to the rear brings nothing.
- **Anywhere it could not drive to: no.** 24 minutes of random driving, turning and firing with three players, all placed next to walls and corners, with teammates and enemies in the way, single frames of four times the length, in rooms 1 and 2. In two thirds of the runs a Bumblebee with raised barrier carried a heavy cannon or a heavy autocannon. No tank was ever in a wall, outside the room, further inside another tank or above its top speed.
- **Walls:** with a wall behind it, nothing moves and it drives off normally. Sliding along a wall is not disturbed.
- **The accepted limit:** a Claymore that keeps pushing against a wall moves by 0.3 px with the turret gun and by 8.5 px with all guns, and then is back at the wall. Without input it rolls back by 8.3 and 38.1 px as in the open. That does not look wrong: the engine holds against it, as it does at top speed.
- **Destroyed after 17 bullets of a salvo:** no further bullet, no error.
- **24 room changes,** 0 to 11 frames after a shell: turret, speed and pictures are at rest in the next room.

### Jump

1,200 single shells, 150 each at 30, 60 and 144 frames per second, with the gun at 0, 90, 180 and -179 degrees, and while the hull turns in both directions:

- Every shell causes exactly one jump. Every shell leaves exactly in the direction of the turret.
- 66 to 80 of 150 go to the left. The sizes are spread evenly between 20 and 40 degrees.
- The turret is back after 0.52 s at most, and after 0.97 s if the hull turns at the same time.
- In frames of 350 ms and more, the turret is already back when the frame is drawn. Nothing is lost or doubled.
- With a gamepad, turret, line and ring jump together, the ring is full exactly within 2 degrees, the cross stands still. If the gamepad is gone in the middle of a jump, the turret comes back as usual. With touch it is the same, also for two shells in a row.
- The second shell hits a standing light fighter at 150 / 300 / 500 px in 65 / 43 / 27 of 100 cases at once, and always after waiting 0.54 s. The feature file calculates 50 / 30 / 25 %, so firing at once is a little better than written there.

### Rocking

- Claymore 2.0 and 4.0 px, 0.66 px over the middle, back in place, the same at all four frame rates. No trembling. While the hull turns, the lean follows the direction of the gun smoothly.
- Hull and glow always move together, the turret twice as far. The picture never turns.
- Muzzle and hit area stay in place (`recoil.spec.js`, and noticed if broken).

### Unchanged

Wasp, Hornet, Bumblebee and six other weapons against `master`, 40 s each among enemies that move and fire: 5,059 launches and 2,948 hits identical.

**Time per frame,** three tanks fire everything at 7 enemies: rules 1.21 ms (before 1.64), drawn 11.6 ms (before 15.1). The differences are noise of the computer. The recoil costs nothing that can be measured.

**Broken rules:** 19 faults in copies. 17 are noticed by `recoil.check.js` or `recoil.spec.js`, among them jumps to one side, push without the angle, both wrong limits of R7, a kick that counts twice, a rest of it in the next room, and a muzzle that rocks. The other two are QA-08-r1-3.

## Findings

### Minor

**QA-08-r1-1: at the end of their range, autocannons lose hits because the tank rolls out of reach**
- **Severity / kind:** Minor / risk
- **Route:** designer
- **Relates to:** "Autocannons lose no hits", R5
- **Evidence:** Claymore against targets 410 and 425 px away, before and after:

| | Turret gun | All guns |
| --- | --- | --- |
| 410 px, stands | 54 / 53 % | 48 / 45 % |
| 410 px, backwards | 54 / 47 % | 47 / 39 % |
| 425 px, stands | 33 / 28 % | 28 / 18 % |
| 425 px, backwards | 26 / 17 % | 24 / 12 % |

- **Consequence:** only the last 30 px of the range are affected. At 390 px, where light fighters stop, the difference is 1 point on average. Who fires while backing off from an enemy at the edge of the range notices fewer hits, which fits the idea of the push. Suggestion: accept, and say it in the feature file.

**QA-08-r1-2: recoil can push a tank through an exit**
- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/rules/exits.ts` (`checkExits`)
- **Relates to:** R5, F-02 R16
- **Evidence:** a single Claymore stands still in front of the upper exit of room 1, its rear to the exit, its centre 36 px away, and fires all guns: the room changes. A Lance does the same with one shell from 10 px away. It needs a tank that has been 64 px away from the exit before.
- **Consequence:** whoever defends a doorway from the inside can leave the room without touching a driving key. The rest of the salvo and everything in the air are gone. With several players it only happens when all others are in the exit already. Settled by: accept it (it is a movement like any other), or an exit only counts for a tank that drives into it by itself.

**QA-08-r1-3: the turning rate of the Lance's hull still has no check**
- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `tests/recoil.check.js`, `tests/movement.check.js`
- **Relates to:** F-07 R10
- **Evidence:** the turret is covered now: with 80 instead of 75 degrees/s, `recoil.check.js` fails. With a hull of 44 or 40 instead of 45, no rule check notices anything.
- **Consequence:** a change by accident would stay unnoticed. One line is enough.

## Previous findings

None, first round.

## Questions

QA-08-r1-2, for the designer or the user.

## Coverage

| Rule or criterion | Traced to |
| --- | --- |
| R1, R2, R3, R11 | `recoil.check.js`, `recoil.spec.js`, own probes |
| R4, rockets | `recoil.spec.js` |
| R5, R6, R7 | `recoil.check.js`, `recoil.spec.js`, own probes |
| R8, walls, tanks, corners | `recoil.spec.js`, own random driving |
| R9 | `recoil.spec.js`, own probes |
| R10, tanks without recoil | Recordings against `master` |
| R15 | `recoil.check.js`, `recoil.spec.js`, own probes and pictures |

- **Not checked:** a real gamepad and a real screen, so also how the jump and the rocking feel. Time per frame with WebGL. Rooms other than 1 and 2 with random driving.
- **For the playtest,** in addition to the questions of the feature file:
  - Did you see the rocking at all? 2 px on a Claymore are little on a big screen.
  - Did a salvo ever push you out of a room?
  - Broadsword: did you notice the push? A salvo of its turret gun moves it by 1.4 px only, because its brakes are stronger than the push.
