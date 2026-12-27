# F-01 Movement: architecture

- **Status:** accepted, the user agreed on 27 Dec 2026
- **Feature:** [F-01](../features/F-01-movement.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (where rules live, fixed steps, who owns state)

## Overview

Two new files hold the rules. Entities call them, and the room only passes on the physics step.

```ts
// src/rules/movement.ts
export interface Vector { readonly x: number; readonly y: number }

export interface DriveValues {          // Tank fits this
    readonly maxSpeed: number
    readonly acceleration: number
    readonly braking: number
    readonly angularSpeed: number
    readonly turretAngularSpeed: number
}
export interface DriveInput {
    readonly throttle: number           // 1 forwards, -1 backwards
    readonly steering: number           // 1 right, -1 left
    readonly aim: number                // direction in the room
}
export interface Motion {
    readonly speed: number              // along the hull, negative in reverse
    readonly hull: number               // direction in the room
    readonly turret: number             // relative to the hull
}

export function drive(motion: Motion, values: DriveValues, input: DriveInput, seconds: number): Motion   // R1, R2, R4 to R6
export function speedAfterObstacles(speed: number, velocityLeft: Vector, values: DriveValues, throttle: number): number  // R7
export function velocityInContact(position: Vector, velocity: Vector, others: readonly Vector[]): Vector  // R8, plans the next step
export function movedCloser(from: Vector, to: Vector, others: readonly Vector[]): boolean                 // R8, checks the last step

// src/rules/damage.ts, together with Damage and the multipliers from src/entities/DamageType.ts
export type HitSide = 'front' | 'side' | 'rear'
export interface HitPoints { readonly shield: number; readonly hull: number; readonly structure: number }

export function hitSide(flightDirection: number, hullDirection: number): HitSide          // R10
export function takeHit(points: HitPoints, damage: Damage, side: HitSide): HitPoints      // R11, returns what is left
```

The friendly fire factor moves from `GameplayScene.ts:42` to `damage.ts`, next to the rear factor, so that R12 can be checked.

## Driving

**Order within one physics step.** The order is what makes R7 and R8 work:

1. Phaser moves the bodies with the velocities from the previous step, stops them at walls and reports hits. (From [F-03](F-03-barrier.md) on, the room finds hits on tanks itself, at the start of step 2.)
2. The step event fires. The room calls `step(seconds)` on every player and enemy.
3. A player tank takes back its own movement of this step if it led closer to a tank in contact. Then it reads the input, limits its speed by what is left of its velocity, calls `drive` and sets the velocity along the hull.
4. Every tank drops the part of its velocity that leads into a contact.

**Walls and contact share one path (R7, R8).** Phaser decides *that* a wall blocks and sets that part of the body's velocity to 0. Our contact rule does the same to the velocity for tanks. At the start of the next step, `speedAfterObstacles` turns the share of the velocity that is left into a limit for the speed. The limit is a part of the top speed, not of the current speed: the wall takes its part again with every step, and the speed would decay to 0. The throttle decides whether the lower bound for pushing applies. It does not matter who took the rest, and nobody has to read collision flags.

**Contact next to a wall (R8).** The way past another tank can lead into a wall. Phaser drops that part only after the plan is made, and the rest points at the other tank again. So the result of a step is checked, not only the plan. The check compares the tank's own movement with where the others were at the start of the step, which is what the plan was based on. Without a wall it therefore never applies, and the movement of the others is never taken back. A movement that is taken back leaves no velocity, so R7 treats it like a head-on hit. `body.blocked` is no help here: it only describes the last step, and a tank that stands still because of it would move again in the next one. Enemies do not need the check, because walls do not stop them.

**The three colliders between tanks go away** (`ColliderCollection.ts:58-60`). They only set velocities to 0 after the bodies have moved. Today the next frame overwrites that. With this design it would stop every tank whose 64 px box touches another one, before R8 applies. Collisions with walls and hits stay as they are.

**Constraints**

- Contact uses the centres of the bodies. The positions of the entities are one step behind during the step event.
- A tank between two others must not be pushed into the first by the correction for the second. If the remaining velocity still leads towards one of them, the tank stands still.
- Two tanks on exactly the same spot have no direction to each other. Then nothing is blocked, so both can leave.
- Enemies only avoid players. They take them from `players` of their provider collection, not from `foes`, because spawned enemies in defense mode get the collection of the player (A5).
- Enemies keep thinking and turning once per frame. `Enemy.update` only stores the velocity it wants, and `step` applies it. Setting it directly would skip the contact rule for the first step of a frame.
- `Phaser.Math.Angle.ShortestBetween` turns counter-clockwise when the aim is exactly opposite. R1 wants clockwise.

## Three sizes instead of one (R8, R16, R17)

One box of 64 px used to decide hits, walls and what enemies see. These are now three sizes, and none is calculated from another:

| Size | Owner | Used by |
| --- | --- | --- |
| **Hit area:** length and width per type, turns with the hull | the template of the tank or enemy, every tank carries it as `hitArea` | only `RoomShots` ([F-03](F-03-barrier.md)) |
| **Body of the players:** 44 x 44 px, the same for all, does not turn | `PlayerEntity`, a constant and not a value of the template | only Phaser, for walls |
| **Size of the enemies:** 64 x 64 px | `Enemy` | its AI: seeing from all edges (F-02 R15), backing off, end of a search. Walls do not stop enemies, so it does nothing else |

- **`PhysicalEntity` no longer knows a size of its own,** its two subclasses pass theirs in. The size has to be set before the body is created: Phaser cannot centre a body on a container afterwards.
- **The contact distance (48 px) is not a size of a tank** but a constant in `movement.ts`. It works between centres, so no body takes part in it.
- **The body of 44 px depends on the maps.** The walkable area ends 32 px from the walls, and routes reach 16 px beyond it (`Navigation`, [F-02](F-02-local-coop.md)). In a corner of a complete area, a tank of 44 px stands 14.1 px outside. Below about 42 px, enemies would find no route to it. More than 32 px are needed so that gaps of one tile stay closed.
- **Not every place has a route, before and after R17.** In rooms 1 to 5, some corners have no walkable area at all. Enemies find no route to 0.3 to 1.7 % of the places that a tank can reach there (with 64 px: 0.2 to 1.6 %). That is a gap in the maps, not in the size of the body. So `gameplay.check.js` compares with the old body instead: 44 px may get at most 16 px beyond the places that 64 px reach. It guards the constant, but does not prove that every place has a route.
- What is drawn around a tank (glow of the shield, later the frame of F-04) follows its picture and belongs to none of the three. The shield has no size of its own: with or without it, the hit area counts.

## State and rooms (R9)

`PlayerEntity` owns speed and turret angle. The hull direction stays the angle of the Phaser object. Each room has its own player entity, so a first visit starts at rest by itself. On a return, `GameplayScene.resume()` tells its players to stand still: speed and velocity 0, turret forward. `resume()` runs exactly once per return, when the scene wakes up. `PlayerState` gets none of this.

The room registers the step event once, in the first-time part of `create()`. Phaser removes the listener when the scene shuts down, and a sleeping room gets no steps.

## Hits

- **Who decides the side.** The projectile knows its flight direction (the velocity of its body, not its angle), the target knows where its hull faces. So `takeDamage(damage, flightDirection)` works out the side and hands it to `takeHit`. `DamageDealt` carries the side for the feedback.
- **F-04** changes this part. [Its design](F-04-armour-per-side.md) replaces `hitSide` and the point above: the edge that a shot enters decides, and `takeDamage` gets the side. It also removes the rear factor and gives every side its own points, which changes `HitPoints`, `takeHit` and what is stored. Until it is built, R10 and R11 stay as described here.
- **Feedback.** Every tank gets the rear bar as a child in `PhysicalEntity`, so it turns and hides with the tank. The target flashes its bar, the projectile creates the burst because it knows the point of impact. A killing hit destroys the target first: the burst still appears, the flash must cope with it. Like the existing effects, there is no burst on an enemy that the player cannot see.
- The flash must not end through `scene.time`: leaving a room removes all its timers (`GameplayScene.ts:376`), and the bar would stay white.
- **Glow of the shield.** Nothing about it is calculated per frame: it is a child of the tank and only changes its strength when the shield changes. It does not depend on the frame of [F-04](F-04-armour-per-side.md), nor the frame on it.
- **Ring.** It belongs to `PlayerEntity`, like the turret line, and is drawn once per frame. The distance of the aim comes through `PlayerInput`, not from the mouse pointer directly, because a gamepad (F-02) has no pointer.

## Values

- Tanks: `acceleration` and `braking` are new in `TankTemplate`. `turretAngularSpeed` exists and is finally used. The reverse factor, the contact distance and the rear factor are the same for all tanks and are constants in the rules.
- Enemies: `EnemyTemplate` gets the turn rate and the preferred minimum distance, 0 for "never backs off". The AI itself stays fixed in `Enemy` (A11 waits for a second behaviour).
- The Bulwark is a new template plus one changed map object, in both `campaign_01_room_001.json` and the `.tmx` it is exported from.

## Steps

Each step is playable, passes all checks and adapts the browser tests it affects.

1. **Turret and ring** (R1 to R3): `movement.ts`, the lint rule, the step event, the turret part of R9. The new hull rates belong here and not in step 2: with today's 270 degrees/s, the hull would drag the turret along and break R2.
2. **Driving and contact** (R4 to R9): speed, walls, contact, removal of the three colliders, enemies apply their velocity in the step.
3. **Rear armour and Bulwark** (R10 to R14), in two commits: first move the damage rule to `damage.ts` with unchanged results, then add the sides, the feedback and the enemy values.

Two browser tests are known to break: aiming expects the turret on target after 100 ms (`view.spec.js:58`), and the damage test replaces `takeDamage` with a version that passes on one argument only (`combat.spec.js:8`).

## What is checked where

| Without Phaser, in `npm test` | In the running game |
| --- | --- |
| R1, R2, R4, R5 with steps of 1/30, 1/60 and 1/144 s | R3, R6, and that the values of the templates reach the tank |
| R7: the limit for a given share of the velocity, with and without pushing, and that the speed does not decay over many steps | R7: head-on, sliding along walls in both axes over several tiles without getting caught, at flat and steep angles, and past the end of a wall |
| R8: one and two neighbours, same spot, moving away, movement that led closer | R8: against a standing and an approaching enemy, starting inside each other, in a passage and along a wall |
| R10 to R12, including 180 / -180 degrees | R9: first visit and return; R13, R14 |
| R16: edges of the hit area for every direction of the hull; R17: in every room, the body gets at most 16 px beyond the places that one of 64 px reaches | R16: hit areas drawn over the pictures; R17: stop at walls on all sides, corners, passages of 32, 64 and 96 px, enemies still see and back off as before |
| Turret rate at least 30 degrees/s above hull rate, for every tank | Ring, bar, flash only for rear hits that damage hull or structure |

## Costs and risks

- Driving code of a tank is split between `step` and `update`. The next person has to know which is which, so it needs a comment at `step`.
- **Contact overshoot:** the block starts at the first step below 48 px, so tanks get up to one step closer. That is 4.4 px for the fastest regular pair (Wasp against a charging light fighter), within the 42 px of the acceptance criteria. Only the test tank against a charging fighter can reach 40.
- **Enemies at walls:** they do not collide with walls, they follow routes. Sliding along a player can push one into a wall. With two players it can get stuck there, which [F-02](F-02-local-coop.md) solves.

## What would change this design

If turning looks jerky on the user's screen because it follows the physics step, only the drawing of hull and turret needs smoothing. The rules stay.
