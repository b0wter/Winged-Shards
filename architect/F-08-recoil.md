# F-08 Recoil: architecture

- **Status:** accepted, built
- **Feature:** [F-08](../features/F-08-recoil.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-01](F-01-movement.md) (order within a step)

## Overview

**A shot reports its recoil, the tank collects it, and the next step of the physics applies it.** Nothing about a tank changes between two steps. That one decision answers most of the questions: a push never looks like a wall, a shot never feels its own recoil, and `drive` stays as it is.

```ts
// src/rules/recoil.ts, without Phaser
export interface Recoil {                   // value of a weapon, all 0 by default
    readonly jump: number                   // degrees
    readonly push: number                   // px/s
    readonly rocking: number                // px, how far the hull is drawn aside with the gun at a right angle
}
export interface Kick {                     // what the shots since the last step do to the tank, they add up
    readonly turn: number                   // degrees, for the turret
    readonly speed: number                  // px/s along the hull
}
export interface Rocking { readonly from: number; readonly to: number; readonly age: number }   // px to the side of the hull, seconds

export function kickOf(recoil: Recoil, gun: number, isOnTurret: boolean, random: number): Kick          // R2, R4, R5
export function kicked(motion: Motion, kick: Kick, values: DriveValues): Motion                         // R2, R7
export function rockedBy(rocking: Rocking, recoil: Recoil, gun: number): Rocking                        // R15, a new shot
export function shiftOf(rocking: Rocking): number                                                       // R15, for one frame
```

`gun` is the direction of the weapon relative to the hull, without the spread of the shot. One random number (0 to 1) decides side and size of a jump.

## From the shot to the tank

**The weapon calls a callback with its `Recoil`, once per shot, after all projectiles of that shot have been launched.** The callback comes in with the trigger, next to the ones for position and angle:

```ts
export type ShotCallback = (recoil: Recoil) => void     // TriggeredEquipment.ts
```

- **The player makes it, per hardpoint** (`triggerEquipmentGroup`). Only there is it known whether the weapon sits on turret or hull and where it points. So the weapon knows neither, and nothing has to look for the hardpoint of a weapon.
- **Enemies pass one that does nothing.** That is all of R10.
- **It is a required parameter.** `ProjectileWeapon` and `MagazineProjectileWeapon` override `internalTrigger` and have to pass it on. If it were optional, forgetting that would leave the cannon without recoil, and the compiler would say nothing.
- A method on `PhysicalEntity` instead would save the parameter. But then the tank would have to find out which of its hardpoints has fired.

The direction of the gun is taken at the moment of the shot. Weapons that fire in the same frame all still use the direction before the jump.

## Push and jump: where in the step

In `PlayerEntity.step`, between two things that already exist:

1. Take back a movement into contact, read the input, `speedAfterObstacles`: compares the **old** speed with what is left of the **old** velocity.
2. **New: `kicked` adds the collected kick to speed and turret, then the kick is empty again.**
3. `drive`: brakes, accelerates and turns the turret back, all in the same step.
4. Set the velocity, without the part that leads into a contact.

- **R8 follows from the order.** Speed and velocity both contain the push from step 4 on, so a free tank is really moved. If a wall or a tank is in the way, the next step finds no velocity left, and `speedAfterObstacles` takes the speed away as after any other movement. So there is no second path for walls, and a push gets a tank nowhere it could not drive to by itself.
- **R7: the limit only works in the direction of the push.** For a push forwards, the new speed is `max(speed, min(top, speed + push))`, backwards the mirror image. `top` is the top speed **forwards** in both cases. Simply limiting the result to the top speed would be wrong: it would stop a tank at once that has just raised its barrier and is still braking.
- **Barrier (F-03):** `top` comes from the same values as `drive` uses in this step, so it is the slowed one while the barrier is up.
- **Faster than the reverse top speed** is allowed for a moment. `drive` already brakes such a tank, and `speedAfterObstacles` leaves it alone without an obstacle. Both stay unchanged.
- **Against a wall in front,** a tank that keeps pushing holds half of its top speed as a number (F-01 R7). A push is first taken from that, so such a tank does not roll back from a few shots. That is accepted.
- The jump is seen one step after the shot, also in ring and line.

## Rocking (R15)

**Only three pictures move: hull and glow of the shield by the shift, the turret by twice the shift.** They move along the side axis of the hull, in the coordinates of the container.

- **The body is not affected.** It belongs to the container, not to the picture of the hull, and `RoomShots` calculates hits from body and `hitArea`.
- **The muzzle is.** `positionCallback` reads the place of the turret picture. It has to read `tank.turretOffset` instead. That is the only rule that depends on a picture's place today. The **angle** of the turret stays in its picture, because rocking never turns it.
- **What shows a rule stays in place:** rear bar, turret line, arrow, ring, strokes for testing.
- **It is calculated from the time since the last shot, not step by step,** so it looks the same at every frame rate. A new shot starts from the current place and replaces the old lean, it does not add to it. So the limit of 6 px needs no code of its own.
- **The lean has to last longer than the pause between two shots** of a salvo (30 ms for the heavy autocannon), otherwise the picture trembles instead of leaning. About 0.1 s is enough, also at 30 frames per second. The swing back has to fit into what is left of the 0.5 s.
- **A shot of a weapon with `rocking` 0 is ignored.** Otherwise the hull guns of a Claymore would end the lean that its turret gun causes.
- `rocking` is a value of its own because it does not follow from the push: 50 px/s give 3 px, but 4 px/s give 2.
- It is drawn once per frame in `update`, not in `step`: it is no rule of the game.

## State and its end (R9)

`PlayerEntity` owns both the collected kick and the rocking. `PlayerState` gets neither, so nothing is carried into another room.

| End | What happens |
| --- | --- |
| Room change | The timers of the salvo are already removed (`switchScene`). A kick of the last frame can still wait in the sleeping room, so `enterRoom` empties the kick and puts the pictures back |
| Destruction | Later shots already stop at `owner.active`, and with them the callback. The rest goes with the tank |
| Pause | Nothing to do: timers, steps and `update` belong to the same scene and stand still together |
| Trigger or gamepad gone | Nothing to do: the salvo goes on, and its recoil with it |

## What is checked where

Without Phaser: jump, push, their sum, the limit of R7 (also while braking after the barrier went up), the way back through `drive`, and the course of the rocking. In the running game: that a push really moves a free tank and not one at a wall, that muzzle and hits do not depend on the rocking, and that values reach the weapons.

## Costs and what would change this

- `trigger` gets an eighth parameter. If a ninth is needed, position, angle and shot callback should become one object that describes the mount.
- Per step and tank, one addition. Per frame and tank, three places of pictures.
- **A slip to the side (R12 to R14, dropped)** would not fit in: a tank has one speed along its hull, and walls and contacts limit exactly that one. It would need a second speed with its own limits, so a design of its own.
