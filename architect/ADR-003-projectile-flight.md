# ADR-003 The flight belongs to the projectile, as data

- **Status:** accepted by the user on 27 Dec 2026. Steps 1 and 2 are built. What is marked with a feature below comes with that feature
- **Date:** 27 Dec 2026
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-03](F-03-barrier.md) (hits are decided per step of the physics)
- **For:** a rocket that ignites later and a swarm of missiles ([F-07](../features/F-07-rocket-and-swarm.md)), a weapon that charges ([F-09](../features/F-09-charge-laser.md))

## Context

Before this decision, a weapon only knew a `ProjectileTemplate` and launched it. That direction was right, but the flight was no property of the projectile:

- The speed was set once, in the constructor. Everything else needed a subclass: `Missile` repeated 24 parameters to add turning, a delay and a target. A rocket that accelerates **and** turns would have been the next one.
- The longest lifetime was worked out from the launch speed. Whatever starts slowly would have lived far too long.
- Missiles turned once per frame, everything else moved in steps of the physics.

## Decision

**A projectile has a launch speed and a list of stages. One rule moves every projectile by them.** There is one class `Projectile` and no `Missile`.

```ts
// src/rules/flight.ts, without Phaser
export interface Stage {
    readonly from: number                                                       // seconds after the launch
    readonly engine?: { readonly acceleration: number; readonly topSpeed: number }     // F-07. Without: keeps its speed
    readonly turnRate?: number                                                  // degrees/s towards the target, without: straight on
}
export interface Flight { readonly speed: number; readonly direction: number; readonly age: number; readonly way: number }

export function stageAt(stages: readonly Stage[], age: number): Stage | undefined
export function fly(flight: Flight, stages: readonly Stage[], towards: number | undefined, seconds: number): Flight
export function hasEnded(flight: Flight, distance: number, range: number): boolean
```

The last stage that has begun counts. **A bolt has no stages at all,** so the templates of all lasers and bullets stay as they are. This is what the others look like:

```ts
SmallMissile:          velocity = 450   stages = [{ from: 0.35, turnRate: 80 }]
                       homing = { acquisitionRange: 1000 }
Rocket:                velocity = 150   stages = [{ from: 0.4, engine: { acceleration: 900, topSpeed: 700 } }]
Swarm missile:         velocity = 200   stages = [{ from: 0.25, engine: { acceleration: 800, topSpeed: 450 }, turnRate: 140 }]
                       homing = { acquisitionRange: 1000, spread: true }
  its launcher:        shotsPerTrigger = 12, delayBetweenShots = 60, spread = RandomSpread(50)      // the weapon can do this today
```

### The engine (F-07)

**`speed` is the speed in the middle of a step, not the one at its end.** With an even acceleration, that is exactly the way the step covers, so the place does not depend on the step rate. For the first step of the engine, the time that counts goes from the beginning of the stage to the middle of that step, for every later one it is a whole step. The top speed limits the result.

- **That also makes up for the late beginning.** A stage starts with the first step at or after its time, so up to one step late. For turning, that does not matter. For the engine, the lost speed is made up in the first step.
- **The first step is the one in which `stageAt` gives this stage for the first time.** Comparing the age with `from` again, without the margin of `stageAt`, could count two first steps.
- **F-07's criterion holds as it is,** also its tolerance of 5 px. Calculated for the rocket, the place is off by less than 1 px at 30, 60 and 144 steps per second. If every step simply took the speed at its end, it would be 9 px at 30, and 5 at 60.

### Who has what

| What | Where |
| --- | --- |
| Launch speed, stages, range, homing, damage, picture and its size, explosion and its size | the template. All shots share it, nobody changes it |
| `Flight`, target, whom it has pierced, factor for the damage | the single `Projectile` |
| When, how many, from where, in which direction, spread, heat, ammunition | the weapon |

**The weapon hands over one `Launch`:** position, direction, owner (gives team and name), what the owner's side may see (`IProviderCollection`), the group for collisions, the salvo it belongs to (F-07), and factors for damage and picture (F-09). The time is not part of it, because the flight counts its own age. So the later shots of a salvo are no longer "older" than they are.

### Who runs it, and when

**`RoomShots`, in every step, right after the hits.** It decides the hits on the way that was covered, then it lets every shot that is left plan its next step, including range and turning.

- **The direction is in `Flight`, not in the angle of the picture.** Only then can a picture spin while its projectile turns.
- **After its end, a shot does nothing more.**

### The end of the flight

**A projectile ends when it is as far from its start as its range, or has flown twice as far in total.** The second limit replaces the lifetime. In a running room it is the same at a constant speed (twice the time for the range), and it also holds for changing speeds. A missile that circles still comes to an end.

**When the team leaves a room, all shots in it are removed.** A sleeping room has no steps, so no limit ends them there: they would wait and hit the team when it returns.

### The target

- **It takes what it can see itself, and keeps it as long as the team sees it.**
- **It only looks for one while a stage turns.** So a swarm missile chooses its target when its engine starts, and one that flies straight costs nothing.
- The projectile finds the target and gives the rule only the direction to it.

**`spread` (F-07): the target that the fewest missiles of the salvo have chosen, and among those the nearest.** Every weapon starts a list with each trigger and hands it over with every `Launch`, and every projectile puts itself in. Whoever chooses counts how many in that list have chosen a target.

- **Missiles that have already hit count by themselves.** Nobody is taken off the list, and a destroyed projectile still knows its last target. So the count must not ask whether a missile is still flying.
- **Whoever chooses again gives up its old target first,** otherwise it counts itself.
- Nobody has to look after the list: it disappears with the last projectile of the salvo. `spread` only decides whether anybody counts, so the weapon has no special case.

### Look

Explosion and engine flame are created and removed by `Projectile`. A flame needs no switch of its own: it burns while the current stage has an engine.

**Size of the picture and size of the hit are two values.** F-07 draws the picture of the small missile smaller, F-09 draws a charged bolt up to 1.6 times larger with the same hit area. Phaser scales a body together with its picture, and `RoomShots` takes the thickness of a shot from its body. So the scale has to be taken out again where the size of the body is set, in the constructor of `Projectile`.

## What else it has to fit

- **Charging (F-09):** the weapon launches later and with a larger factor. The factor belongs into `damage` of the projectile, because a barrier works out its heat from that, too. Not answered here: a weapon only hears that its trigger is held, not that it is let go. That needs a design of its own with F-09.
- **Recoil ([F-08](../features/F-08-recoil.md))** is a matter between weapon and tank. Projectiles are not involved.
- **Aiming ahead (F-06)** uses the launch speed. That is right for everything without an engine, so for all enemies of today. An enemy with a rocket would need to know how far it gets in a given time. `fly` can answer that without Phaser, but it is only built with such an enemy.
- **Network co-op:** `fly` has no randomness and no clock. Whoever knows launch and target can calculate the flight. The spread is random, but it is decided in the weapon, before the launch.

## Steps

1. **`Launch` and template instead of the long parameter lists** (built). No change in the flight.
2. **`flight.ts`, and `RoomShots` runs it** (built). `Missile` is gone.
3. After that, each with its weapon: `engine` with the rocket, `spread` and the salvo with the swarm, the factors with the weapon that charges.

**Steps 1 and 2 may only change a flight by one step** (3 to 10 px), because range and turning now happen at another moment of the frame. A missile also notices one step later that its target is lost. That is accepted: 1/60 s changes no decision of a player.

## Consequences and limits

- New combinations of delay, acceleration and turning are only values.
- **Not faster than 900 px/s.** Phaser ignores an overlap with a wall of more than 16 px per step, so from 960 px/s on, shots can fly through walls. The fastest one today has 600.
- **Not launched slower than tanks drive** (90 px/s today). A barrier also stops shots that it is driven into (F-03), so a carrier could catch up with its own rocket and stop it.
- **A swarm costs more than bolts** while its engines run and it has no target: every missile then looks for one in every step. 12 missiles and 10 enemies are 120 lines of sight per step. To be measured with the swarm. If it is too much, searching ten times per second is enough.

## Alternatives

- **A subclass for every kind of flight,** as before. Every combination needs a class of its own, and the constructor grows with each.
- **Behaviour objects** (a list of "turn", "accelerate", "spin" that each change the projectile). The close one, and freer. But each would have its own state and work on the Phaser object, so the flight could neither be checked nor predicted without the game, and the order of the list would matter. For acceleration and turning, that is more than is needed.
- **Phaser's own acceleration and top speed of a body.** It works per axis and knows no stages. The rule would then be spread over our code and Phaser's.

## What would change this

A projectile that reacts to something other than time and a target: bouncing off, splitting up, lying in wait. The stages have no words for that, and behaviour objects would then be worth another look. A missile that the player steers would still fit: only the direction it turns to comes from somewhere else.
