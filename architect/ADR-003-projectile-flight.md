# ADR-003 The flight belongs to the projectile, as data

- **Status:** proposed, nothing is built before the user has agreed
- **Date:** 27 Dec 2026
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-03](F-03-barrier.md) (hits are decided per step of the physics)
- **For:** a rocket that ignites later, a swarm of missiles, a weapon that charges, recoil

## Context

A weapon only knows a `ProjectileTemplate` and launches it. That direction is right, but the flight is no property of the projectile:

- The speed is set once, in the constructor. Everything else needs a subclass: `Missile` repeats 24 parameters to add turning, a delay and a target. A rocket that accelerates **and** turns would be the next one.
- The longest lifetime is worked out from the launch speed. Whatever starts slowly would live far too long.
- Missiles turn once per frame, everything else moves in steps of the physics.

## Decision

**A projectile has a launch speed and a list of stages. One rule moves every projectile by them.** There is one class `Projectile`, `Missile` goes away.

```ts
// src/rules/flight.ts, without Phaser
export interface Stage {
    readonly from: number                                                       // seconds after the launch
    readonly engine?: { readonly acceleration: number; readonly topSpeed: number }     // without: keeps its speed
    readonly turnRate?: number                                                  // degrees/s towards the target, without: straight on
}
export interface Flight { readonly speed: number; readonly direction: number; readonly age: number; readonly way: number }

export function fly(flight: Flight, stages: readonly Stage[], towards: number | undefined, seconds: number): Flight
export function hasEnded(flight: Flight, distance: number, range: number): boolean
```

The last stage that has begun counts. **A bolt has no stages at all,** so the templates of all lasers and bullets stay as they are. This is what the others look like (values are placeholders):

```ts
SmallMissile (today):  velocity = 450   stages = [{ from: 0.35, turnRate: 80 }]
                       homing = { acquisitionRange: 1000 }
Rocket:                velocity = 150   stages = [{ from: 0.4, engine: { acceleration: 900, topSpeed: 700 } }]
Swarm missile:         velocity = 200   stages = [{ from: 0.25, engine: { acceleration: 800, topSpeed: 450 }, turnRate: 140 }]
                       homing = { acquisitionRange: 1000, spread: true }
  its launcher:        shotsPerTrigger = 12, delayBetweenShots = 60, spread = RandomSpread(50)      // the weapon can do this today
```

### Who has what

| What | Where |
| --- | --- |
| Launch speed, stages, range, homing, damage, picture, whether it explodes | the template. All shots share it, nobody changes it |
| `Flight`, target, whom it has pierced, factor for the damage | the single `Projectile` |
| When, how many, from where, in which direction, spread, heat, ammunition | the weapon |

**The weapon hands over one `Launch`:** position, direction, owner (gives team and name), what the owner's side may see (`IProviderCollection`), the group for collisions, and the factor for the damage. The time is not part of it, because the flight counts its own age. So the later shots of a salvo are no longer "older" than they are.

### Who runs it, and when

**`RoomShots`, in every step, right after the hits.** It decides the hits on the way that was covered, then it lets every shot that is left plan its next step. Range and turning move from the frame into the step, too.

- **The direction is in `Flight`, no longer in the angle of the picture.** Only then can a picture spin while its projectile turns.
- **After its end, a shot does nothing more.** That removes C17 with its empty `catch`, and the console output goes with the class (C32).

### The end of the flight

**A projectile ends when it is as far from its start as its range, or has flown twice as far in total.** The second limit replaces the lifetime. At a constant speed it is exactly today's limit (twice the time for the range), and it also holds for changing speeds. A missile that circles still comes to an end.

### The target

- **What it may see stays as it is:** it takes what it can see itself, and keeps it as long as the team sees it. That already works since C10 was fixed.
- **`spread`: the target that the fewest missiles of the same salvo fly to, and among those the nearest.** For that, the `Launch` of a salvo carries the list of its projectiles. Nobody has to look after it: it disappears with the last of them. With a single enemy, all fly to it.
- The projectile finds the target and gives the rule only the direction to it.

### Look

Explosion and engine flame are created and removed by `Projectile`. A flame needs no switch of its own: it burns while the current stage has an engine.

## What else it has to fit

- **Charging:** the weapon launches later and with a larger factor, the projectile needs nothing new. Missing today is something else: a weapon only hears that its trigger is held, not that it is let go.
- **Recoil** is a matter between weapon and tank. A tank only has a speed along its hull (F-01), so recoil can push it forwards or backwards, but not sideways.
- **Aiming ahead (F-06)** uses the launch speed. That is right for everything without an engine, so for all enemies of today. An enemy with a rocket would need to know how far it gets in a given time. `fly` can answer that without Phaser, but it is only built with such an enemy.
- **Network co-op:** `fly` has no randomness and no clock. Whoever knows launch and target can calculate the flight. The spread is random, but it is decided in the weapon, before the launch.

## Steps

1. **`Launch` and template instead of the long parameter lists.** No change in the flight. `Missile` still exists.
2. **`flight.ts`, and `RoomShots` runs it.** `Missile` goes away. Still without `engine` and `spread`: nobody uses them yet.
3. After that, each with its weapon and its feature file: `engine` with the rocket, `spread` with the swarm, the factor for the damage with the weapon that charges.

**That everything flies as before is shown by a recording.** Before step 1, the place of all seven projectiles in every step is recorded in the running game, with fixed random numbers and 60 frames per second: straight ones, and missiles with a target that stands, drives, disappears and is destroyed. For every weapon, number, place and direction at the launch are added. After step 1 it has to be the same, after step 2 the same **within one step of flight** (3 to 10 px), because range and turning then happen at another moment of the frame. What stays are rule checks for `fly` at 30, 60 and 144 steps per second.

## Consequences and limits

- New combinations of delay, acceleration and turning are only values.
- **Not faster than 900 px/s.** Phaser ignores an overlap with a wall of more than 16 px per step, so from 960 px/s on, shots can fly through walls. The fastest one today has 600.
- **Not launched slower than tanks drive** (90 px/s today). A barrier also stops shots that it is driven into (F-03), so a carrier could catch up with its own rocket and stop it.
- **A swarm costs more than bolts** while it has no target: every missile then looks for one in every step. 12 missiles and 10 enemies are 120 lines of sight per step. To be measured with the swarm. If it is too much, searching ten times per second is enough.
- The browser tests launch projectiles with the long parameter list in three files. That changes in step 1.

## Alternatives

- **A subclass for every kind of flight,** as today. Every combination needs a class of its own, and the constructor grows with each.
- **Behaviour objects** (a list of "turn", "accelerate", "spin" that each change the projectile). The close one, and freer. But each would have its own state and work on the Phaser object, so the flight could neither be checked nor predicted without the game, and the order of the list would matter. For acceleration and turning, that is more than is needed.
- **Phaser's own acceleration and top speed of a body.** It works per axis and knows no stages. The rule would then be spread over our code and Phaser's.

## What would change this

A projectile that reacts to something other than time and a target: bouncing off, splitting up, lying in wait. The stages have no words for that, and behaviour objects would then be worth another look. A missile that the player steers would still fit: only the direction it turns to comes from somewhere else.
