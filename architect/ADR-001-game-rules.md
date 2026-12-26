# ADR-001 Game rules live apart from Phaser

- **Status:** accepted for building on 27 Dec 2026, the user confirms it afterwards
- **Date:** 27 Dec 2026
- **First used by:** [F-01](F-01-movement.md)

## Context

Rules are written inside entities today, and entities are Phaser objects. The damage rule is plain arithmetic, but its check has to fake a Phaser container (`tests/damage.check.js:9-15`). F-01 brings rules that must give the same result at every frame rate and be checked without Phaser (R15). Network co-op may later run them on a server or on the computer of one player.

Phaser's arcade physics already runs in fixed steps of 1/60 s, whatever the frame rate: no step, one step or several per frame (`World.js:1033-1098` in `node_modules/phaser/src/physics/arcade/`). Our own code runs once per frame with a varying `dt`.

## Decision

1. **Place.** Rules are functions in `src/rules/`, one file per topic. F-01 creates `movement.ts` and `damage.ts`.
2. **Dependencies.** A file in `src/rules/` imports only from `src/rules/`: no Phaser, no entities, no templates. The linter enforces it. Where a rule needs values from outside, it declares a small interface, and the existing class (`Tank`, a Phaser vector) fits it without an adapter.
3. **Time and input are arguments.** Time is given in seconds. Input is given as plain numbers (throttle, steering, aim direction), never as keys or a pointer. Rules do not read a clock, do not start timers and do not draw random numbers.
4. **State belongs to the caller.** Rules take the old state and return the new one. They keep nothing.

   | State | Owner |
   | --- | --- |
   | What survives a room change | `PlayerState`, one per run |
   | What belongs to one stay in a room (speed, turret angle) | the entity of that room |
   | Position, hull direction, velocity of the body | the Phaser object, as today |

5. **Movement rules run in the physics step.** The room listens to the physics world's step event and lets every tank do its step with the length Phaser passes (1/60 s). Phaser stays responsible for moving bodies and finding walls. The rules decide what a tank wants to do and what an obstacle does to its speed.
6. **Entities are the link.** They collect input and state, call the rule, and write the result to body and images. Effects (flashes, particles, sound) react to the result of a rule and never decide it again.

Units are the ones the templates use: pixels, seconds, degrees, clockwise positive.

## Consequences

- Movement does not depend on the frame rate, because there is only one clock, and it is the one that moves the bodies. The functions also accept other step lengths, which the checks use.
- Turning is updated 60 times per second, like positions today. On a screen with 144 Hz it looks no smoother than at 60.
- A tank's code is split: driving in the step, everything else (equipment, triggers, drawing) per frame.
- This does not make the game run on a server. Positions and walls are still Phaser's, and cooldowns, heat, magazines and the enemy AI still run per frame. They move to `src/rules/` when a feature changes them, not in advance.

## Alternatives

- **Rules once per frame with the varying `dt`.** The close one, and a little less code. Speed and turret would come out right too. But at 30 frames per second or during a hitch, several physics steps would run on one decision, so tanks could get further into each other than F-01 R8 allows. That would need a rule that looks ahead.
- **Physics with a varying step** (`fixedStep: false`). One clock as well, but fast shots could fly through walls when the frame rate drops.
- **A complete simulation of our own, with Phaser only for drawing.** The cleanest for a server, but it means replacing wall handling and hit detection. Not justified before network co-op is designed.

## What would change this

A decision for a server without Phaser, or for co-op where every computer has to calculate exactly the same. Both need the last alternative, and could keep the functions in `src/rules/`.
