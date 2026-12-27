# F-06 Enemies aim ahead: architecture

- **Status:** accepted, follows the feature that the user has agreed to
- **Feature:** [F-06](../features/F-06-enemies-aim-ahead.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-01](F-01-movement.md) (movement in the steps of the physics), [F-02](F-02-local-coop.md) (choice of the target)

## Overview

Two rules without Phaser, and one memory in the AI of the enemy, right next to its target. The enemy still does what the AI tells it, only the direction it is told to look in is another one.

| State | Lives in | Changed by |
| --- | --- | --- |
| Remembered velocity of the target | `DefaultEnemyAi`, next to `target` | itself: follows in every step of the physics, back to 0 with a new target |
| Memory time per type (R6) | `EnemyTemplate`, optional | nobody |

## Rules in `src/rules/targeting.ts`

```ts
export function rememberedVelocity(memory: Vector, real: Vector, memoryTime: number, seconds: number): Vector    // R1
export function pointAhead(from: Vector, target: Vector, velocity: Vector, speed: number): Vector                // R2
```

- **`pointAhead` always has an answer.** The meeting point is the earliest one in the future. If there is none, because the target gets away faster than the shot, it is the target itself. No tank is that fast today (90 against 400 px/s), but the rule must not return NaN once a slower projectile comes.
- **`rememberedVelocity` gives the same result for every length of a step,** because the share it takes over is an exponential function of the time (R7).

## The real velocity of a tank (R1)

**It is the way the body has covered in the last step, divided by the length of the step,** so `position - prev` of the body. `PhysicalEntity` offers it, because it already works with both values.

- **`body.velocity` is the wrong value,** although it looks like the right one. At the end of every step, a player tank writes into it what it wants to do next. For a tank that pushes against a wall, that is a movement which never happens.
- **The step event is the right moment.** Phaser has moved the bodies and applied the walls by then. The room lets shots, players and enemies do their step in this order, so a movement that a player tank takes back at contact (F-01 R8) does not count either.
- A tank that is put somewhere else does not get a velocity from that: Phaser sets `prev` anew before every step.

## The memory

**It follows in `Enemy.step`, everything else stays in `compute`, once per frame.** `Enemy.step` passes the time on to the AI. With the fixed steps, the memory needs no `dt` of the frame, and at 144 frames per second it does not see frames without movement.

- **It is reset in one place:** where `compute` sets the target, if that is somebody else than before. A target that is not seen any more is `undefined` there, so this one comparison covers all three cases of R3.
- **A destroyed target needs a guard.** Shots hit before the enemies do their step, so in that step the AI still holds a tank without a body. `compute` only notices in the same frame later, or never if no player is left.
- **On the return to a room, the room tells its enemies to forget the movement.** A sleeping room does nothing, so the memory would still have the speed from before the room change, and the tank stands still when it comes back (F-01 R9). `GameplayScene.resume()` does the same for the players today. The target itself stays, otherwise the choice of targets would change (R5).
- **Two and three players:** there is one memory for the one target, not one per player. That is R3: whoever takes over starts at 0.
- **Without a memory time** (Bulwark) the AI remembers nothing and calculates nothing.

## Position and direction of aim (R4, R5)

**`compute` keeps `targetPoint` for everything it does today, and gets a second value only for the direction to look in.** Distance, way, search and the last place seen never get to know the point ahead.

- **Backing off has to be separated from it.** Today it goes to the opposite of the direction the enemy looks in. With the point ahead there, enemies would back off sideways. It needs the direction to `targetPoint`.
- **Only a real target is expected.** If a player is seen only partly, or not any more, the enemy looks where it does today.
- **It stays inside `compute`,** and `Enemy` turns as fast as before. The browser tests replace `compute` to keep enemies still, so aiming anywhere else would make them move again.
- **Walls (R4):** `seesPoint` from the enemy to the point ahead, the check that already decides whether an enemy sees a player. If it says no, the enemy looks at the target. That is one line more per enemy with a target and frame, next to five for every player it sees today. With ten enemies, that is 10 more on top of at least 50. Counted, not measured.

## The speed of the projectile

**The template of the projectile knows it** (`projectile.velocity` of the weapon), and every shot starts with exactly this speed. The enemy looks for its first weapon when it is created and passes speed and memory time to the AI **as one optional value**. So there is no enemy that aims ahead without knowing a speed, and an enemy without weapons does not aim ahead.

The doubling in `Weapon.ts:127` is about the pause between two shots, not about the speed. It has no influence on aiming.

## Network co-op later

Nothing is built for it, and nothing is in the way. Enemies would run where the hits are decided. The memory only needs positions and time, both known there, and the others only get position and direction of an enemy, as they would without this feature.

## Risks

- **At the edge of a wall, the memory starts again and again.** An enemy only has a target if it sees it from all its edges. A tank that drives past corners or pillars loses that for moments and gets a second for free each time. The rule wants it that way (R3), but in rooms with many walls, light fighters could aim ahead much less than the tables of the feature say. The scripted fights will show it. If it is too much, a short grace period before the reset would be a change of R3, so it belongs to the feature first.
- **The aim jumps where R4 starts or stops to apply.** That is 13 degrees at most, which a light fighter turns in about 0.1 s.
- **The game gets harder everywhere at once,** because every light fighter of every room changes. The way back is one value in the template.

## What would change this design

- **Weapons with different speeds on one enemy, or enemies with turrets:** then every weapon or turret needs a direction of its own, and `AiResult` more than one.
- **Projectiles that change their speed:** `pointAhead` assumes a constant one.
