# QA ADR-003 Projectiles own their flight, steps 1 and 2 - round 1

- **Date:** 2026-12-27
- **Verdict:** not ready, because of one Major: shots that are in the air when the team leaves a room wait there and all hit when it comes back. Before, they were gone after about 2.5 s. Apart from that, every weapon behaves as before.
- **Inputs:** `architect/ADR-003-projectile-flight.md`, F-01 to F-04, F-06, F-07, F-09, branch `projectile-flight`, code 57fe55e and 774708b (HEAD 4ff7f12 changes only documents). Compared with `master` on port 8000 (old flight).

## Checks and measurements

- `npm run check`: passes (0 errors, 141 warnings).
- Complete browser suite (`npx playwright test`, all projects, 3 workers): **193 passed, 19 skipped, 0 failed**, 5.2 min.
- My own probes ran in Firefox on both versions, with a recorder of my own. The developer's recording was not used.

| What | Result |
| --- | --- |
| **All weapons in scripted fights:** the five tanks with their own weapons and nine more weapons on a Broadsword, driving, among real enemies and two teammates. Nobody loses points, so both versions see the same tanks at the same places | 12,173 shots: time, place and direction of the launch are the same for all. Lasers, bullets and the fusion shot fly exactly the same way. 5,742 hits: all without a homing missile are identical in step, side, angle and damage |
| Homing missiles in the same fights | Bumblebee and single launcher: the same tanks are hit, up to 17 px apart at the end, direction up to 2.4 degrees different, at most one step apart. Salvo of four (on no tank today): 4 hits (of about 405) only in one version, because a missile chose another one of two nearly equally close enemies |
| Missile against a simulation of my own at 30, 60 and 144 steps per second, target standing, driving, behind it, hidden, destroyed | Equal to 0.001 px, if the target is taken from where its picture is (finding 3). A standing target that it flies exactly through is left out after that point |
| Fusion shot | Picture turns by 45 degrees/s at every rate, way stays straight. Picture and body agree after every frame |
| Frames of 17, 50, 100 and 250 ms | Bolt and missile fly the same way to the last digit, with a standing target |
| Reach of four kinds of shots against the edge of a tank, in steps of 1 px | The same at 30 and 60 steps. At 144, up to 8 px less (medium bullet 458 instead of 466 px). A hit in the step in which the range ends still counts |
| Several hits in one step, shots that pierce | Same tanks in the same order. A normal shot hits one, the fusion shot all three once. No shot ended twice |
| Owner destroyed in flight, target destroyed in flight | The shot flies on and keeps its team, the missile takes the next enemy. The same in both |
| Pause of the scene or the loop for 8 s | Shots fly on afterwards. Before, they vanished. An improvement |
| Room change | **Different, finding 1** |
| Barrier that is driven and turned, 540 shots each at 30, 60 and 144 steps, 151 to 153 stopped | Exactly those that my own geometry says, none more, none missed, with the same heat. Compared with before, only missiles differ (20 of about 47, by a step or a few px) |
| Hit shares of F-06, 119 bolts each | Broadsword 118, 117, 88, 38, 48, 70 (before 69) for 0, 0.5, 1, 2, 3, 6 s. Wasp 118, 31, 18, 16 (before 118, 30, 19, 18) |
| Time per frame, no drawing, median | 200 bolts 0.91 ms (before 0.85), 200 fusion shots 0.86 (0.81), 100 missiles with targets 0.93 (1.08), without 1.90 (2.34) |

**The explanation for the 20.6 px is right.** I let the target go while the missile was still turning:

- between two frames, the new missile turns for one step more: 1.33 degrees, which are 20.8 px after the 119 steps that are left;
- within the step, as with every hit, both versions turn equally long and end at the same place.

So in play it only happens when the team loses sight of the target, never when a shot destroys it.

**Broken rules,** in a copy outside of the project or in what the test browser received. Every fault went through the rule checks first, and what they missed through the browser tests for combat, armour and barrier:

| Noticed | Not noticed |
| --- | --- |
| no range, no limit for circling, turning independent of the time, first stage at once, target kept for good, destroyed target kept, farthest target, sight ignored, flying on before the hits are decided, destroyed shots step too, no explosion, no spinning, spinning turns the way (13) | parallel shots on top of each other, no angular spread, no random spread, range for choosing a target ignored, place taken from the picture (5) |

## Findings

### Major

- **ID:** QA-ADR003-r1-1
- **Severity / kind:** Major / defect
- **Route:** developer
- **Where:** `src/scenes/GameplayScene.ts` (`switchScene`, `resume`), `src/entities/Projectile.ts` (`step`)
- **Relates to:** ADR-003, "The end of the flight" and "everything flies as before"; in spirit F-02 R20 (what weapons still had to fire is lost)
- **Evidence:** The old limit used the clock of the game, which goes on while the team is in another room. The new one counts the way, and a room that sleeps has no steps. So a shot now waits for any length of time.
  - Real retreat of a Wasp into the upper exit of room 1, chased by three light fighters, back after 8 s, three times: 7 or 8 bolts were in the air, 5 of them hit within 0.7 s of the return. It lost 118 of 351, 106 of 310 and 90 of 267 points. On `master`: none, three times.
  - Under fire in the open, back after 10 s, eight times: all 37 bolts in the air hit. On `master`: 0 of 37.
- **Consequence:** the player gets away, comes back to where the tank stood, and loses about a third of its points at once, without a chance to react. A swarm (F-07) in the air would wait in the same way.
- **Note:** after a very short absence (less than twice the flight time) this already happened on `master`. Removing all shots of a room when the team leaves it would solve both. That is one place, next to the timers that `switchScene` drops.

### Minor

- **ID:** QA-ADR003-r1-2
- **Severity / kind:** Minor / risk (gap in the tests)
- **Route:** developer
- **Where:** `src/entities/Weapon.ts` (`launch` in the cases Parallel, Angular, Random), `src/entities/Projectile.ts` (`findTarget`, `place`)
- **Relates to:** ADR-003 step 1, F-07 R4
- **Evidence:** the five faults on the right above. With each of them, all rule checks and the 45 tests for combat, armour and barrier pass. No other test names a spread, except one for the autocannon that also accepts none.
- **Consequence:** a Wasp whose three bolts lie on top of each other, or a Hornet without a fan, would go unnoticed. F-07 builds on the random spread.

- **ID:** QA-ADR003-r1-3
- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `src/entities/Projectile.ts` (`directionToTarget`, `findTarget`)
- **Relates to:** ADR-003, "Who runs it, and when"
- **Evidence:** a missile takes its own place from the body, but that of the target from its picture, which only follows after the last step of a frame. Measured with a target at 85 to 90 px/s: up to 3.5 px off the right way at 60 steps, 7.0 px at 30 and 9.1 px at 144.
- **Consequence:** not visible today. But the way depends on how many steps a frame has, which moving into the step was meant to end. The body has the right place at hand.

- **ID:** QA-ADR003-r1-4
- **Severity / kind:** Minor / documentation
- **Route:** architect (ADR), designer (F-07)
- **Where:** `architect/ADR-003-projectile-flight.md`, "The end of the flight" and "Steps"; `features/F-07-rocket-and-swarm.md:19`
- **Evidence:** the ADR says that the new limit is the same as the lifetime. It is not for a room that sleeps or a paused game. It also says that a missile notices the loss of its target one step later, which only holds if it is lost between two frames. F-07 still names `src/entities/Missile.ts`, which is gone.
- **Consequence:** the next reader does not learn what happens to shots at a room change.

## Does it carry F-07 and F-09?

Yes, without special cases, from reading the code against the current ADR.

- **Engine (F-07 R2):** one more value in `Stage` and one line in `fly`. The body gets its speed from `Flight` in every step, and the end is measured by the way, so slow starts are no problem. The ADR's rule for the speed in the middle of a step is needed: `way` and the place are worked out from the same `speed`.
- **Salvo (F-07 R5, R6):** targets are only chosen in a stage that turns, which is "when its engine starts". `internalTrigger` runs once per press, so a list made there is shared by all twelve shots, also the late ones. A destroyed projectile keeps `_target`, so counting the ones that have hit works.
- **Damage factor (F-09 R3, R9):** `get damage()` is the only source for hits and for the heat of a barrier, so one factor there is enough.
- **Trap, already written down in the ADR:** a picture at 1.6 times also makes the body 1.6 times as large (measured: 23 x 9 becomes 36.8 x 14.4), and with it the thickness for hits.

## Previous findings

None, first round.

## Questions

- For the designer: should shots in the air be gone after every room change, also a short one? Suggestion: yes, as with F-02 R20. Then finding 1 needs no time limit.

## Coverage

- **Traced:** all points of the ADR that belong to steps 1 and 2: one class, launch, stages, order in `RoomShots`, end, target, explosion.
- **Not run:** the retreat with a Broadsword (the probe broke off in both versions), my own probes in Chromium or WebGL (the suite covers both), four players, whether drawing many missiles is slow on this computer.
- **To look at in the playtest:** nothing should feel different. Worth a try: the Bumblebee's missiles at driving targets, and, after the fix, leaving a room under fire and coming back.
