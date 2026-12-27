# QA ADR-003 Projectiles own their flight, steps 1 and 2 - round 2

- **Date:** 2026-12-27
- **Verdict:** ready. The Major and both findings for the developer are fixed, nothing new was found.
- **Inputs:** [round 1](ADR-003-projectile-flight-r1.md), `architect/ADR-003-projectile-flight.md`, branch `projectile-flight` at 19168e8 (clean). Reviewed: the diff since 4ff7f12. Compared with `master` on port 8000 (old flight).

## Checks and measurements

- `npm run check`: passes (0 errors, 141 warnings).
- Complete browser suite on the committed state (`npx playwright test`, all projects, 3 workers): **195 passed, 19 skipped, 0 failed**, 5.4 min.
- My own probes ran in Firefox.

| What | Result |
| --- | --- |
| **Retreat under fire,** Wasp and Broadsword drive into the upper exit of room 1, chased by three light fighters, real damage. Back after 0.06, 1.5 and 8 s, three times each | No shot left in the room, no hit by an old one, no points lost to one. Round 1: a Wasp lost about a third of its points |
| **Doors in both directions** (room 1 to 2 and back, room 2 to 1 and back), one and three players, back at once, after 0.7 and after 8 s, 24 changes. In the air each time: 9 to 40 shots of the players and 19 to 28 of the enemies, among them missiles, running salvos of the triple laser, autocannon and shotgun, and a fusion gun that has not fired yet | Nothing left in the room: no shots, no pictures, no bodies, no explosion. After the return, no hit by an old shot and no late launch by the players |
| Missiles against a target that stands, drives, turns in a circle (85 px/s), is behind, hides or is destroyed, at 30, 60 and 144 steps per second | Equal to my own calculation with the place of the body: 0.000 px (round 1: up to 9.1 px off). A standing target that it flies exactly through is left out after that point |
| The same against the old flight | At 60 steps at most 6 px apart on the way to the target, 14 px if it is behind. One step of turning explains it, as in round 1 |
| All weapons again, against recordings of `master` | 12,173 launches the same. All 5,742 hits without homing missiles identical, the missiles as in round 1 |
| Barrier that is driven and turned, 30, 60 and 144 steps | Again exactly the shots that my own geometry says, 151 to 153 of 540 |
| Four enemies destroyed by salvos of missiles, at 30 and 144 steps | No error, the others take a new target, no missile is left |

**Broken rules:** the five faults that nobody noticed in round 1 are now all noticed by `gameplay.check.js`. Without the new line in `switchScene`, and with an explosion instead of a silent removal, both new tests in `team.spec.js` fail.

**Why my probe broke off with the Broadsword in round 1:** it was the probe, not the game. The tank is slower than the Wasp, was hit in the rear on the way out and destroyed before it reached the exit. With one player that is the defeat, and the page loads again. With armour that lasts, the retreat works like that of the Wasp.

## Findings

None.

## Previous findings

| Finding | Status |
| --- | --- |
| QA-ADR003-r1-1 (Major), shots wait in rooms that the team has left | fixed, and it also covers very short absences, which `master` never did |
| QA-ADR003-r1-2 (Minor), spread and range for a target without a check | fixed |
| QA-ADR003-r1-3 (Minor), place of the target from its picture | fixed |
| QA-ADR003-r1-4 (Minor), documents | the ADR is fixed as far as rooms are concerned. Open: `features/F-07-rocket-and-swarm.md:19` still names `Missile.ts`, planned with the next change of that file |

## Questions

None. The question of round 1 is answered in the ADR: all shots go at every room change.

## Coverage

- **Not run:** the time per frame (one more small object per missile and target, measured in round 1 without it), four players, my own probes in Chromium or WebGL (the suite covers both).
- **To look at in the playtest:** nothing should feel different. Leave a room under fire and come back.
