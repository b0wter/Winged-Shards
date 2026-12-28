# F-09 Charge laser: architecture

- **Status:** accepted, built
- **Feature:** [F-09](../features/F-09-charge-laser.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [ADR-003](ADR-003-projectile-flight.md) (factors in `Launch`), [F-03](F-03-barrier.md) (a trigger as a value per frame), [F-08](F-08-recoil.md) (`onShot`)

## Overview

**Every weapon of a player hears about its trigger in every frame, and "let go" is a different word from "does nothing".** An ordinary weapon fires while the trigger is held, as today. The charge laser makes something else of the same three words. The player does not know the difference.

```ts
// src/rules/input.ts
export type Trigger = 'held' | 'free' | 'silent'
export function triggersOf(wasSilent: readonly boolean[], held: readonly boolean[] | undefined): readonly Trigger[]

// src/rules/charge.ts, without Phaser
export interface ChargeValues { readonly fullAfter: number; readonly firstHeat: number; readonly heatPerSecond: number }
export interface Charge {
    readonly seconds?: number               // held so far, undefined: does not charge
    readonly needsPress: boolean            // a held trigger does nothing until it has been let go
}
export function charged(charge: Charge, trigger: Trigger, isReady: boolean, heat: HeatLevel, values: ChargeValues, seconds: number):
    { readonly charge: Charge; readonly heat: number; readonly shot?: number }          // shot: level (0 to 1) of the bolt to fire now
export function levelOf(charge: Charge, values: ChargeValues): number | undefined

// src/entities/TriggeredEquipment.ts
export interface Mount { scene, colliderFunc, providers, owner, position, angle, onShot }    // what never changes for a hardpoint, all readonly
public trigger(mount: Mount, time: number): void                                             // one attempt to fire. Enemies call this
public follow(mount: Mount, trigger: Trigger, time: number, seconds: number): void           // players, every frame. Default: trigger() while held
public get charge(): number | undefined                                                      // default: undefined
```

## Held, free, silent

**The difference is only known in `PlayerEntity.update`,** where the input meets the silent triggers. There it becomes one of three words:

| Word | When | Charge laser |
| --- | --- | --- |
| `silent` | no input device, or the trigger **was silent in the last frame** | the charge is gone, no shot (R7) |
| `held` | held, and not silent | starts or goes on (R2, R4) |
| `free` | not held, and not silent | fires if there is a charge (R3) |

- **It has to be the last frame, not this one.** `stillSilent` ends the silence in the frame in which the trigger is let go. In the first frame of a new room, a trigger that is no longer held would then look like "let go", and the charge would fire there.
- **So a room change needs no code in the weapon.** Every room starts with all triggers silent, on the first visit and on a return. The charge sits in the weapon and comes along, but the first frame drops it. The same goes for a lost gamepad, and `Gamepads` already reports the frame of a takeover as "no input".
- A destroyed weapon treats every word as `silent`. A tank that is destroyed says `silent` to its weapons once, otherwise its bar would stay full.
- **The barrier keeps its own path** (`isHeld` is `trigger === 'held'`). It uses the same pattern, but it is no `TriggeredEquipment` and has a place in the room.

## `Mount` instead of eight parameters

`follow` would need ten parameters. F-08 already named the way out: what a weapon has to know about its place becomes one object. The player builds it **once per hardpoint and room**, its functions read position and angle at the moment of the shot. So hearing the trigger in every frame allocates nothing. That relies on equipment not changing during a run, as the barrier does.

**The heat moves into the equipment.** Today, player and enemy both check `heatPerTrigger` and add it. That check moves into `trigger`, because a charge has other rules for its heat and the caller must not have to know them.

## Charge and heat

**The weapon owns the charge,** like the generator owns the state of the barrier. The bars belong to the run and need it there.

**It runs per frame, not per step of the physics.** The trigger is read once per frame, and shots leave there. Adding up the seconds of the frames gives the same at 30, 60 and 144 to within one frame.

- **What counts is the charge that the last frame has shown.** The frame of the press costs the first heat and adds no time, the frame of letting go adds neither time nor heat. If it added time, a tap at 30 frames would do 22 damage instead of 20.
- **Order in a frame:** cooling, barrier, then the weapons.
- **R5 is decided in the same call:** if the heat of this frame reaches the maximum, `charged` returns the heat, the shot and `needsPress`. Heat from elsewhere (a barrier, a second weapon) needs no listener: at the maximum, the next held frame reaches it again. **That only holds as long as holding heats more than the tank cools** (25 against 11). A weapon that heats less would need a listener like the barrier's.
- **The first heat has to be really less than what is left,** not equal. Otherwise the press itself would reach the maximum and fire.
- **A press whose first heat does not fit is used up** (`needsPress`). Otherwise a held trigger would start as soon as the tank has cooled a little, and fire a tap by itself at once. R2 does not say this clearly, `game-designer` has to confirm it.
- `silent` clears `needsPress` too: it cannot turn into `held` without letting go.

## The shot

**There is no second way to fire.** `trigger` is split into its check and the shot, and the charge laser uses the same shot with other factors. So `onShot`, the salvo, the cooldown and the check for a destroyed owner come with it.

- **`Launch` gets two factors, for damage and picture** (1 unless stated). The weapon turns the level into factors: damage from 1 to 6, picture from 1 to 1.6, both evenly. The template of the bolt holds the values of a tap.
- **`Projectile.damage` includes its factor,** so hits and the heat of a barrier (`BarrierLine.stop`) follow by themselves.
- **The body stays the same:** the constructor already divides the size of the body by `pictureScale`. Now it has to be `pictureScale` times the factor, in **both** places. If only the picture gets the factor, the hit area grows by 1.6 as well.

**Enemies never charge,** because they only call `trigger`. An enemy with a charge laser would fire taps.

## What is drawn from where

| What | Who | How |
| --- | --- | --- |
| Ball at the muzzle | `PlayerEntity`, one per weapon, created with its first charge | reads `charge` once per frame. A child of the tank above the turret, at the muzzle in the coordinates of the tank. So it does not lag behind a driving tank, and goes with it when it is destroyed |
| White flash when full | the ball | ages with the frames, not with a timer of the scene: a room change removes those |
| Blinking from 80 % heat | the ball, the limit is in `charge.ts` | from heat and time like the barrier, only while it charges |
| Larger bolt | `Projectile` | the factor in `Launch` |
| Bar | `MiniCooldownBar` | a callback of the weapon, like those for cooldown and reload: the level on every change, and once `undefined` at the end. Then the bar goes back to the scale of the cooldown |

The ball does not follow the rocking of F-08: the muzzle does not either.

## Steps

1. **`Mount`, `Trigger` and the heat in the equipment.** Nothing changes in the game, and no weapon charges yet.
2. **`charge.ts`, the charge laser and the factors in `Launch`,** with ball and bar, in the turret of the Hornet.

Without Phaser: the three words over several frames, including a room change, a lost and a changed gamepad; charge, heat and firing by itself at 30, 60 and 144 frames. In the running game: that the hit area does not grow, that no charge survives a room, and that all other weapons fire as before.

## Costs and what would change this

- Step 1 touches every call of `trigger`, also in the tests. In return, a new weapon can react to its trigger as it likes, without a change in the player.
- Per frame and weapon: one call, and for the charge laser one small object.
- A charge that must follow the heat at the very moment of a hit, or a tank whose equipment changes during a run, would need the listener and a new `Mount`.
