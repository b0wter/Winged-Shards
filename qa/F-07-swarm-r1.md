# QA F-07 Rocket and swarm, only the swarm - round 1

- **Date:** 2026-12-28
- **Verdict:** ready. No Blocker or Major. Three Minor findings and one question, all for the designer.
- **Inputs:** `features/F-07-rocket-and-swarm.md` (R4 to R7, R8 and R9 as far as they concern the swarm), `architect/ADR-003-projectile-flight.md`, branch `f-07-swarm` at 2378db2 (code of 9a25c33, only `features/README.md` differs). Compared with `master` on port 8000. The rocket, the Lance and the heavy cannon are not built yet and were not reviewed.

## Checks and measurements

- `npm run check`: passes (0 errors, 141 warnings, trial build included).
- Complete browser suite on 9a25c33 (`npx playwright test`, all projects, 3 workers): **204 passed, 19 skipped, 0 failed**, 5.7 min.
- My own probes ran in Firefox (headless, so Canvas).

**Hits of 12,** mean of 12 salvos each:

| Light fighter | 100 px | 150 px | 250 px | 350 px | 500 to 760 px |
| --- | --- | --- | --- | --- | --- |
| stands | 10.7 | 12 | 12 | 12 | 12 |
| drives sideways, 65 px/s | 7.6 | 10.8 | - | 12 | - |
| drives sideways, 90 px/s | 5.0 (1 to 12) | 8.0 (5 to 12) | 12 | 12 | - |

This confirms the developer, except that at 100 px the results vary more (1 to 12 instead of 4 to 8).

| What | Result |
| --- | --- |
| **Choice of targets:** rooms 1, 2, 3 and 6, two launchers at once, enemies that move in and out of sight, are destroyed and replaced, 30, 60 and 144 steps per second | 3,954 choices and 64,772 steps with a target kept, none against R5 or R6. Two salvos never count each other |
| **Heat with the barrier up,** salvo fired at 60 / 75 / 78 / 79 / 79.5 heat | The barrier collapses after 2.85 / 0.7 / 0.28 / 0.13 / 0.07 s. All 12 missiles still start and hit. At 79.9 nothing is fired |
| Own barrier up, target in front, beside or behind | No missile is stopped by it, no extra heat |
| **Teammate who stands** | 12 of 12 hits only if straight in the line, half way. None at 50 px or more beside the line, next to the Bumblebee, or beside or behind the target |
| **Teammates in fights,** 45 salvos each, tanks driven by a script | See QA-07-r1-3 |
| 40 room changes in the middle of a salvo | Objects, emitters, bodies and listeners do not grow |
| Gamepad lost, pause, tank destroyed in the middle of a salvo | The salvo finishes (12). It stands still and goes on. No further missile, nothing left after 4 s |
| Flames in places that the player does not see | The flame disappears with its missile, one frame late |
| **Hit area:** 1,080 shots, 15 directions, 4 directions of the hull | Every missile whose picture touches the tank hits. Picture and body share their centre (0.0001 px) |
| **13 other weapons and tanks** against `master`, fired by a driving tank for 45 s each | 11,451 launches and 5,393 hits identical (3 Shotgun pellets more are the last trigger at the end of the recording) |
| **Bars** | The cooldown falls from 6,000 to 0 in 6 s, salvo included. 24 becomes 23 with the trigger. The heat rises by 40 at once |

**Time per frame,** 7 enemies, three tanks, median. Drawn frames vary by about 2 ms between runs, the rules hardly.

| | No shots | One launcher | Three launchers |
| --- | --- | --- | --- |
| Targets, drawn (busiest ten frames) | 11.2 (11.6) ms | 11.5 (12.3) | 14.8 (16.3) |
| Targets, rules only | 0.97 (1.05) | 1.11 (1.24) | 1.47 (1.78) |
| No target, drawn | 14.4 (16.4) | 14.2 (15.8) | 16.4 (18.4) |
| No target, rules only | 1.11 (1.20) | 1.23 (1.45) | 1.77 (2.23) |
| Before, single missiles, drawn with / without target | 13.1 / 14.3 | 11.2 / 14.3 | 12.9 / 13.7 |

One launcher cannot be told from noise, also without targets. Three cost about 2 to 4 ms, but every tank can be chosen only once (`src/rules/selection.ts`), so a team has one Bumblebee. This is fine for a slow computer. Searching less often, as ADR-003 considers, is not needed.

**Strength** against the single missile it replaces, on the same Bumblebee, targets standing, time until destroyed:

| Target | Swarm | Single missile |
| --- | --- | --- |
| Light fighter, front, 350 / 150 px | 1.5 / 1.1 s | 5.3 / 4.9 s |
| Light fighter, turned by 45 degrees, 350 px | 1.7 s | 6.8 s |
| Bulwark, front / rear, 350 px | 25.4 / 13.1 s | 29.4 / 14.3 s |

So it is about as strong over time, but the first salvo destroys a lone light fighter at once. That is what the feature file wants ("destroyed, 8 are enough"). It is neither clearly too strong nor too weak.

**Broken rules:** 15 faults put into copies. Each one is noticed by `swarm.spec.js` or a rule check: no sharing, distance before number, farthest instead of nearest, own old target counted, one list per missile, target forgotten at the hit, flame not removed, body scaled with the picture, no engine, engine later, no heat, no fan, range 400, 6 missiles or double damage.

## Findings

### Minor

**QA-07-r1-1: missiles choose targets that they cannot reach**
- **Severity / kind:** Minor / defect in the values
- **Route:** designer
- **Where:** `src/entities/templates/Missiles.ts:42` (looks for targets up to 1000 px, range 800 px)
- **Relates to:** R5, starting values
- **Evidence:** one enemy at 300 px, a second one in sight at 700 / 780 / 850 / 950 px. Of 12 missiles, 0 / 0 / 4 / 3 hit nobody. With a second enemy out of reach, the near one gets 8 or 9 instead of 12.
- **Consequence:** a light fighter that would just be destroyed can survive, because a distant enemy draws missiles that end on the way. The player sees missiles go out for no reason. The single missile had 1000 of 1200 px. Suggestion: 750 px.

**QA-07-r1-2: with the barrier up, nothing tells the player that a salvo does not fit or will cost the barrier**
- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/entities/Player.ts:134`, `src/entities/BarrierGenerator.ts:33`
- **Relates to:** R7 and its criterion "at 80 heat it makes the barrier collapse, at 81 it does not fire"
- **Evidence:** the criterion holds for the heat at the moment of the trigger. `swarm.spec.js` sets it there. In play, the held barrier adds its heat of the frame first. So at about 79.6 and above nothing is fired, and the salvo that fills the heat exactly practically never happens. Just below, the salvo is fired and the barrier collapses 0.07 to 0.3 s later, while the missiles still start.
- **Consequence:** two things look alike to the player and are not explained. Above 80 heat the trigger does nothing, although the launcher shows that it is ready. This is the same for every weapon, but no other one costs 40. Between about 65 and 80 the barrier is lost within about 2 s, but it only warns from 90 on. The rule is right, only the picture is missing. Suggestion: a mark on the heat bar at "maximum minus 40", or a launcher bar in another colour while its heat does not fit. The criterion should say "just below 80".

**QA-07-r1-3: in open rooms with three players, nearly every salvo grazes a teammate**
- **Severity / kind:** Minor / risk
- **Route:** designer
- **Where:** `src/entities/templates/Weapons.ts:244`, `src/entities/Projectile.ts` (`findTarget`)
- **Relates to:** R8, "the swarm is less dangerous"
- **Evidence:** scripted fights, 45 salvos each:

| Room, players | Salvos that hit a teammate | Missiles on teammates | Most in one salvo | Missiles on enemies |
| --- | --- | --- | --- | --- |
| 1, two | 0 | 0 | 0 | 538 |
| 1, three | 21 | 29 | 2 | 509 |
| 2, two | 13 | 24 | 4 | 305 |
| 2, three | 45 | 155 | 8 | 362 |

- **Consequence:** per hit the sentence is true: 3.4 missiles on average are 11 points, the worst salvo 26, both rockets 82. But it happens all the time when enemies are on all sides, because missiles turn towards targets behind teammates. The script does not take care of teammates, so people should do better. This is something to watch in the playtest, not to change now.

### Question

**QA-07-r1-4: missiles find enemies that no player sees**
- **Route:** designer
- **Where:** `src/entities/Projectile.ts` (`findTarget`)
- **Relates to:** R5 "all enemies that it can see itself", R6 "or the team does not see it any more"
- **Evidence:** the Bumblebee fires past a corner, the enemy behind it is hidden from every player: 12 of 12 hits in four of five places, 4 in the fifth. This follows R5 to the letter. But an enemy that the team loses is dropped by R6, and then chosen again at once by R5 if the missile sees it.
- **Consequence:** a salvo fired blindly around a corner destroys a light fighter. Settled by: yes, this is wanted, or a target has to be seen by the team too.

## Previous findings

None, first round.

## Questions

QA-07-r1-4 for the designer or the user.

## Coverage

| Rule or criterion | Traced to |
| --- | --- |
| R4, one press, 12 missiles, fan | `SwarmLauncher`, `PrefitTanks.ts`, `swarm.spec.js`, own probes |
| R5, 10 of 12 at 350 and 150 px, destroyed, shared within one missile, none behind a wall | `Projectile.findTarget`, `swarm.spec.js`, `gameplay.check.js`, own probes |
| R6, turn to the other one, straight without a target | `swarm.spec.js`, own probes |
| R7, 40 heat, behind the barrier, 80 and 81 heat | `swarm.spec.js`, own probes, see QA-07-r1-2 |
| R8, friendly fire, walls, barriers, sides | `swarm.spec.js`, `damage.check.js`, own probes |
| R9 | No enemy template has the launcher |
| Time per frame with and without targets | Measured above |
| Broadsword and Claymore as before | Recordings against `master` |
| Rooms 1 to 3 with the Bumblebee without errors | Fights in rooms 1, 2, 3 and 6, no error in the browser |

- **Not checked:** time per frame with WebGL and on a real screen, a real gamepad, the old weapons in Chromium beyond the suite. R1 to R3 and R10 to R12 are not built.
- **For the playtest:** the questions of the feature file, and in addition: did you understand why the launcher did not fire, or why the barrier went down? Did your teammates complain about your missiles? Do 12 small flames stay readable with 7 enemies?
