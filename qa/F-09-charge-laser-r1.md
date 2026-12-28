# QA F-09 Charge laser - round 1

- **Date:** 2026-12-28
- **Verdict:** ready. No Blocker or Major finding is open. Four Minor findings, of which only QA-09-r1-1 is a wrong behaviour, and only on a touchscreen.
- **Inputs:** [F-09](../features/F-09-charge-laser.md), [design](../architect/F-09-charge-laser.md), [ADR-003](../architect/ADR-003-projectile-flight.md), branch `f-09-charge-laser` at 6baefce (code in 1fc15aa and dab6e67), compared with `master` on port 8000

## Checks and measurements

- `npm run check`: passes (0 errors, 129 lint warnings, 14 rule checks, trial build).
- `npm run test:browser`, all files, 2 workers, own server on 8003: **235 passed, 21 skipped, 0 failed** in 8.5 minutes. The skipped ones are the touch tests in Firefox.
- All measurements below in Firefox headless (Canvas) unless stated otherwise, touch and pictures also or only in Chromium (WebGL).

**The rules against a model of my own.** Random input with 1,278 room changes, lost and returned input devices, hot starts, and frames of 33, 17, 7 and 5 to 700 ms, in the running game. In 246,500 frames I compared shot or no shot, damage, heat, the size and visibility of the ball, and share and colour of the bar. 1,457 shots, 148 of them fired by the weapon itself, 114 refused presses: **no difference**. The ball was never more than 0.0001 px from the muzzle while the tank was driving and turning.

**Fires by itself** (seconds after the press, always at exactly 100 heat, never above):

| Frames per second | from 0 heat | from 50 heat | from 95.9 heat | from 99 heat |
| --- | --- | --- | --- | --- |
| 5 | 7.2 | 3.8 | 0.4, a tap | never |
| 10 | 7.0 | 3.5 | 0.2, a tap | never |
| 30 | 6.9 | 3.4 | 0.07, a tap | never |
| 60 | 6.9 | 3.3 | 0.05, a tap | never |
| 144 | 6.9 | 3.3 | 0.02, a tap | never |
| uneven, 5 to 200 ms | 6.9 | 3.4 | not measured | not measured |

Without the heat exchanger 5.1 s from 0 heat (feature file: 5.1 s). With frames of a whole second it still fires once with full damage.

**All other tanks and weapons against `master`.** Wasp, Bumblebee, Broadsword, Claymore, Lance, the test tank and seven more weapons mounted on a Wasp (the Laser Shotgun too), each 40 s among real enemies and two teammates: 7,383 launches, 5,167 hits and 5 stops at barriers are identical in time, place, direction, path, side, angle and damage. 6,560 states (heat, place, hull, turret and recoil of every tank, text, share and colour of every bar) taken at the same step: **0 differences**. The magazine of the Lance also agrees with my model of F-07 R11 at four frame rates with 1,423 room changes, and when weapon or tank is destroyed while it reloads.

**Let go, or not.** What was fired after a charge of about 0.9 s:

| What happens | Shot | |
| --- | --- | --- |
| Mouse let go, also beside the canvas; RT down to 0.29; stick back to the middle or lifted | yes, once | as intended |
| RT down to 0.3, second finger, left stick, right mouse button, thumb around the edge | no, keeps charging | as intended |
| Focus lost, page hidden and back (both simulated), button still held | no, keeps charging | fires when it is let go |
| Gamepad unplugged; back; another one with RT held; gone for a single frame with RT held | no | the next press charges from the beginning |
| Room change in both directions, held on or let go in any frame around it | no | the next press charges from the beginning |
| Touch: app in the background, touch cancelled by the system, window resized, phone turned | **yes** | QA-09-r1-1 |
| Mouse button let go where the page does not hear of it | after 6.9 s, by itself | QA-09-r1-2 |

**Hits.** Light fighter and Bulwark, 7 angles, 10 distances from the middle line, taps, 0.8 s and full charges, at 60 and 30 and the full ones also at 10 frames per second: in 840 shots a full charge hit exactly where a tap does, on the same side and with the same share for the angle. A charge that is fired by itself at a Claymore costs it 26.1 points (120 x 0.33 x 0.66 at its shield), as the feature intends. Barrier, light fighter at 400 px and Bulwark from behind: covered by `charge.spec.js`, which I read and ran.

**Destruction and the end.** Weapon or tank destroyed while charging: no shot, no ball, bar empty. The run ends without a late shot, also with the button held. The defeat screen reloads the page, so nothing can reach a second run.

**Ball, bar, bolt.** Looked at in both browsers: growing ball, white flash, blinking, larger bolt and white bar are easy to see and look the same.

**Time per frame** (Hornet, Broadsword, Claymore, 7 enemies, everything firing, two runs each): rules only 1.15 to 1.20 ms on `master`, 1.23 to 1.24 ms here. With drawing 11.4 to 12.2 and 12.1 to 12.2 ms, which is within the noise.

**Scripted fights** in rooms 1 to 3. The script aims well but knows no tactics, so this only compares the two weapons. `Lost` is shield, hull and structure.

| | Laser Shotgun (`master`) | Charge laser |
| --- | --- | --- |
| Out in the open, 6 fights | 6 times destroyed after 6 to 7 s, 6 enemies destroyed | 4 times destroyed after 5 to 6 s, 12 enemies destroyed |
| Out of cover and back, rooms 2 and 3, 4 fights | 3 times destroyed, 6 enemies destroyed, 93 to 313 points lost | never destroyed, 7 enemies destroyed, 0 to 73 points lost |

First enemy destroyed after 4.7 to 10.4 s before (once none at all) and 2.1 to 4.1 s now. The script found no place in room 1 from which to come out of cover within 130 px. No errors in the browser in any fight.

**Broken rules:** 32 faults in copies, 26 noticed. Of the other six, one is one frame at the exact maximum, one has no effect today (all turrets have the offset 0), one is an unlikely fault of the enemies' heat, and one (the speed of the bolt) I only ran against the rule checks, while `charge.spec.js` asserts it. The last two are QA-09-r1-4.

## Findings

### Minor

**QA-09-r1-1: on a touchscreen a charge fires although nobody let go**
- **Severity / kind:** Minor / defect (touch is only for rudimentary testing)
- **Route:** developer
- **Where:** `src/input/TouchControls.ts:72-75` and `141` (`release`)
- **Relates to:** R7, "a lost gamepad is not the same as letting go"
- **Evidence:** Chromium with real touch events, charged for 0.9 s. `touchcancel`, the page getting hidden, a window 20 px lower and a phone turned upright each fired a bolt of 79 to 82 damage. `release` forgets the fingers, so the next request says that the trigger is free, and `triggersOf` takes that for letting go.
- **Consequence:** whoever switches to another app, gets a call or turns the phone fires a shot, perhaps at a teammate. No other weapon fires in that moment.

**QA-09-r1-2: a mouse button whose release is lost stays held**
- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `src/input/KeyboardMouseInput.ts:57` (`primaryDown`)
- **Relates to:** R3, R5
- **Evidence:** I kept one `mouseup` from the page. The weapon went on charging, also after a mouse movement that reported no button, fired by itself, and swallowed the next press. Phaser changes `primaryDown` only on a press or release, unlike `buttons`, which every movement updates. The reading of the mouse is unchanged, so on `master` a weapon would go on firing for the same reason. I could not produce a lost release with real windows: headless Firefox does not report releases outside the window at all, while a real one normally does.
- **Consequence:** if a window manager or a dialog takes the release, the Hornet fires on its own some seconds later. Before, the player saw at once that the weapon kept firing. Now it looks like the overheating of R5.

**QA-09-r1-3: a click that starts and ends between two frames does nothing**
- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `src/input/KeyboardMouseInput.ts:57`
- **Relates to:** acceptance criterion "a click shorter than 0.1 s fires a tap"
- **Evidence:** press and release without a frame in between: no shot, no heat. A click of 17 ms and longer fires at 60 frames per second. The same happens to every weapon on `master`, because the button is only read once per frame. The charge laser is the first weapon whose normal use includes clicks.
- **Consequence:** tapping on a touchpad, or a quick click while the game runs at 15 to 20 frames per second, is lost now and then.

**QA-09-r1-4: two rules that no check would miss**
- **Severity / kind:** Minor / risk
- **Route:** developer
- **Where:** `tests/browser/charge.spec.js:16` and `291`, `src/entities/Player.ts:259`; `src/entities/TriggeredEquipment.ts:77`
- **Relates to:** Feedback "at the muzzle"; destroyed equipment
- **Evidence:** (a) Without `.rotate(-this.rotation)` the ball sits beside the tank as soon as the hull is turned. All nine tests of `charge.spec.js` still pass, because the hull is at 0 degrees in all of them. (b) Without `this.isDestroyed === false` in `isReady`, every destroyed ordinary weapon fires on. All rule checks, `campaign.spec.js` and the first 45 tests of `armour`, `combat` and `coop` (then I stopped) still pass. Both work correctly today, I measured that.
- **Consequence:** a later change to the mounts or to the equipment can break either one without anybody noticing.

## Previous findings

First round of this feature. QA-08-r1-3 (no check for the turning rate of the Lance's hull) is fixed: `tests/movement.check.js` now states the rates of hull and turret for every tank.

## Questions

1. **Designer, after the playtest:** is a hot Hornet meant to answer a press with a weak shot? From 82 to 96 heat a held trigger fires by itself within a second, with 20 to 87 damage (calculated), from 96 on it does nothing and gives no sign. A script that pressed again after every shot stayed close to 99 heat and fired 130 shots in 90 s, nearly all of them weak ones. This follows R2 and R5 to the letter, so it is no finding. The user's answer to "Was it clear why it fired by itself?" settles it.

## Coverage

- **Traced to code and to a passing check or an observation:** R1 to R9 and all twelve acceptance criteria.
- **Not relevant in play:** two Hornets at once (every tank exists once per team), an enemy with a charge laser (it would only fire taps, out of scope), a player who joins during a run (does not exist, only a gamepad that takes over a tank, measured).
- **Not run:** a real gamepad, a real phone, a real change of windows, Firefox with a graphics card, all by hand.
- **Look at in the playtest:** the questions of the feature file, and
  - hold the button, switch to another window with Alt+Tab, let go there and come back (QA-09-r1-2);
  - hold the button, drag the mouse out of the window and let go: it has to fire at once;
  - press again and again when the tank is hot (question 1).
