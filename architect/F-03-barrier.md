# F-03 Barrier: architecture

- **Status:** accepted and built. On 27 Dec 2026 the user agreed that the game decides hits on tanks itself (assumption 9 of the feature file), and confirmed 2 and 3 for now, and 1, 4 and 8 for testing. Only the assumptions 5 to 7 are still open
- **Feature:** [F-03](../features/F-03-barrier.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-02](F-02-local-coop.md) (silent triggers, bars as a scene of their own)

## Overview

One new part of the room, `RoomShots`, decides what a shot meets first, for tanks and barrier alike. The barrier itself is a small state in the generator, changed by pure functions.

| What | Lives in | Changed by |
| --- | --- | --- |
| Up, collapsed, "was held in the last frame" | `BarrierGenerator`, an equipment, so part of `PlayerState` | `PlayerEntity` once per frame, and every change of the heat |
| Position and direction of the line in the last physics step, everything drawn | the barrier object of the `PlayerEntity`, one per room | itself |
| What shots hit in this step | nobody, calculated anew | `RoomShots` |

## Rules in `src/rules/`

```ts
// barrier.ts
export interface Barrier { readonly isUp: boolean; readonly isCollapsed: boolean; readonly wasHeld: boolean }
export interface HeatLevel { readonly current: number; readonly max: number }                       // ClampedNumber fits this
export function hold(barrier: Barrier, isHeld: boolean, heat: HeatLevel, seconds: number):
    { readonly barrier: Barrier; readonly heat: number }                                            // R2, R4, returns the heat to add
export function afterHeat(barrier: Barrier, heat: HeatLevel): Barrier                               // R5, collapses if it is up, and gets ready again
export function heatOfStoppedShot(damage: Damage): number                                           // R4
export function slowedDown(values: DriveValues): DriveValues                                        // R11

// shots.ts, both return the share of the step (0 to 1) at which it happens
export interface Path { readonly from: Vector; readonly to: Vector }
export interface Pose extends Vector { readonly angle: number }                                     // of the carrier
export function crossing(shot: Path, before: Pose, after: Pose): number | undefined                 // R6 to R8
export interface HitArea { readonly length: number; readonly width: number }                        // per type, from the templates
export function contact(shot: Path, tank: Path, angle: number, area: HitArea, thickness: number): number | undefined    // F-01 R16
```

## What a shot meets first (R7 to R9)

**`RoomShots` replaces Phaser's three `overlap` checks between shots and tanks.** Phaser reports them right after moving the bodies, in the order of its lists, and only looks at where a shot ends up. A barrier check afterwards would come too late (the tank behind it is already hit), and there is no event in between. Two mechanisms that have to agree on an order would be worse than one that knows it.

It runs first in the room's handler of the physics step, before the tanks do theirs:

1. For every shot, collect all contacts with tanks and the crossing of a raised barrier, each with its share of the step.
2. Sort those of all shots together by that share.
3. Go through them. Skip what no longer applies: the shot is gone, the tank is destroyed, `canHit` says no, or the barrier is no longer up.

Step 3 gives R5 and R9 without special cases: a shot stopped in front hits nobody behind, the shot that causes the collapse is stopped, and the next one in the same step gets through.

- **Crossing:** both ends of the shot's path are put into the coordinates of the carrier, the start with its old pose, the end with the new one. It is stopped if it goes from in front of the line to on or behind it, and is within the length at that point. So driving and turning count by themselves. "On the line" is behind, with a small margin for rounding errors.
- **The old pose is the one used in the last step**, kept by the barrier object, not `body.prev`. The hull turns between two steps, and a tank can take back a movement (F-01). With the kept pose, no shot slips through these jumps. When the barrier is raised, the current pose becomes the old one.
- **Contact (F-01 R16):** the path of the shot, seen from the tank, against a rectangle that turns with the hull, enlarged on every side by half the thickness of the shot. The bodies of Phaser only give the positions, not the size. A shot that starts inside has contact at 0 (point-blank).
  - The shot counts as a point with a thickness, its length does not count. Its body does not turn with its flight, so its shorter side is the only measure that is right in every direction.
  - At the corners the enlarged rectangle reaches up to 2.5 px further than the shot does. Rounding them would cost a second calculation for a difference that nobody sees.
  - The direction of the hull at the end of the step counts. Its turning within the step is 2 px at a corner at most.
  - Shots fired away from a teammate in contact need no exception: the hit area is much smaller than the contact distance.
- **Who can be hit stays as today:** shots of players hit enemies and players, shots of enemies only players. The friendly fire factor depends on the teams of shooter and target. One function gives it for tanks and barrier, so R4 cannot drift apart from the damage.
- **Walls** stay with Phaser and come first, as today.
- `ColliderCollection` keeps the shots and the walls. The three callbacks in `GameplayScene` go away.

**Cost:** with 60 shots and 13 tanks about 800 short calculations per physics step, estimated far below 0.1 ms. Paths are created once per shot and tank, not per pair. The line is only checked while one is up.

## Holding, heat and collapse (R2 to R5)

- **`BarrierGenerator` extends `Equipment`, not `TriggeredEquipment`.** Cooldown, number of uses and `trigger()` mean nothing here. It keeps its place and trigger group on a hardpoint, so the list in `PrefitTank` accepts any equipment. No general "held equipment": there is one. `AbilityEquipment` stays for the test tank.
- `PlayerEntity.update` calls `hold` once per frame, after cooling, with the trigger **without the silent ones**. That covers release, lost gamepad, takeover and room change. Because of `wasHeld`, a press that comes too early does not raise it later.
- **The collapse hangs on the heat, not on a place in the code.** `PlayerState` listens to its own heat and applies `afterHeat` to the generator. So it takes effect at once, whether the heat comes from a shot in the physics step, from holding or from a weapon. One listener per run, nothing to remove. `hold` must have been written back before its heat is added.
- A destroyed generator is never up: that belongs into the getter, so that it also holds for the rest of the step in which it is destroyed.
- "Up" belongs to one stay in a room, but the bars only know `PlayerState`. So it lives in the generator, and `PlayerEntity` lowers the barrier when it is created, in `enterRoom()` and when it is destroyed. Without that, a new room would run physics steps with the old barrier up before its first `update`.

## Driving (R11)

`step` takes its values once, `this.tank` or `slowedDown(this.tank)`, and gives the same ones to `speedAfterObstacles` and `drive`. `slowedDown` has to name the fields: the values of `Tank` are getters, a spread copy would be empty.

**`speedAfterObstacles` needs a correction.** Without any obstacle it still limits the speed to the top speed. Today that never matters. With the lower top speed it would cut 70 px/s to 42 at once, instead of braking for 0.4 s. It may only limit when an obstacle takes enough of the velocity for the factor to be below 1. For all other tanks the results stay the same.

## Feedback and bars

- The barrier object draws from the centre of the body, like the ring, not as a child of the tank: enemies would cover it. Its depth lies between tanks (0) and ring (1).
- Flash and blinking follow from the time and the heat in `update`. Effects that fade must not end through timers of the scene, because a room change drops them (F-02).
- A plate of its own stands in the place for abilities. `AbilityEquipmentPlate` shows uses and cooldown, which the barrier does not have.
- `HudScene.update` asks it every frame, also with one player (today it returns early), and it redraws only when something has changed.
- `PlayerPlate.showCondition` sets the alpha of all parts. The drawing therefore shows its states by colour: dimmed while collapsed or, without a text, while there is too little free heat to raise it, and dark red when the generator is destroyed.
- The countdown is (heat - half the maximum) / cooling. `Tank.heatDissipation` is negative, counts destroyed heat exchangers and writes to the console with every call. That has to be corrected first, nobody uses it so far.

## Steps

The two steps of the feature file stay. The first consists of two commits:

1. a. `RoomShots` without a barrier: the same game apart from the order of hits (R14), so the existing tests can judge it alone. The hit area came later, after the first playtest.
   b. The barrier works (R1 to R10, R12 to R14).
2. R11, feedback, bars.

## What is checked where

| Without Phaser | In the running game |
| --- | --- |
| `crossing` and `contact` with steps of 1/30, 1/60 and 1/144 s: from both sides, past the ends, start on the line, line driven or turned over a shot, tank just before the line | R7 to R10 with bolts, salvo and missiles; two shots in the step of the collapse |
| `hold` and `afterHeat`: too early, held on, at 105, 61 and 60 heat | R3 in all its cases, first visit and return |
| `speedAfterObstacles` with a speed above the top speed, with and without a wall | R11, also at a wall |

## Costs and risks

- **Hard to undo later: hits on tanks are ours now, not Phaser's.** The user agreed to that on 27 Dec 2026. Everything else is easy to change. The open assumptions of the feature file touch only values, the pose or a single function, except a barrier that stops tanks (part of 5), which would need the movement rules.
- **Different hits, for everybody:** the hit area is much smaller than the old box of 64 px, so fewer shots hit moving tanks, and weapons that spread lose range. The user wants that (F-01 R16). The whole way counts, and of two tanks in the same step, the first on the way is hit, not the first in a list (R14).
- **A tank reaches through the line** if its centre is closer than about 25 px behind it (up to about 35 px diagonally). Then its hit area comes first, and it is hit. That follows from R9.
- A shot that a wall stops in the same step in which it crosses the line costs no heat. It hurts nobody either way.
- For a shot fired in the last step, the line can be off by one step of turning, less than 2 px at its ends.

## What would change this design

- **A second held ability:** then `hold` and the generator show what the two have in common.
- **Enemies with a barrier:** the state would need a home outside of `PlayerState`. `RoomShots` and the rules stay.
- **[F-04](F-04-armour-per-side.md)** extends the result of `contact` by the side that is hit, and `RoomShots` passes it on. The barrier is not affected: a stopped shot never reaches `takeDamage`.
