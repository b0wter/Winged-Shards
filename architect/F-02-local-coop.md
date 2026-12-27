# F-02 Local co-op: architecture

- **Status:** accepted for building on 27 Dec 2026, the user confirms it afterwards
- **Feature:** [F-02](../features/F-02-local-coop.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [ADR-002](ADR-002-input.md) (input as values, gamepads read directly)

## Overview

The player number (0 to 2) is the key for everything that belongs to a player: state, input, start point, colour, bars, view. The list `players` of a room stays what it is today, the tanks that are left in this room. Its order means nothing any more.

| State | Lives in | Changed by |
| --- | --- | --- |
| Team: `PlayerState[]`, the index is the player number. Fixed length once the run starts | registry, key `team` | created by the tank selection, once per run |
| Tank, hit points, `isDestroyed` | `PlayerState` | the `PlayerEntity` of the active room. `isDestroyed` is set when the tank is killed and never taken back |
| Which gamepad belongs to which player | `Gamepads`, one per game, created in `main.ts` | itself, once per frame |
| Speed, turret, **last aim**, **silent triggers** | `PlayerEntity` | itself, reset by `enterRoom()` |
| Who has been away from which exit, and for how long everybody has been in it | `RoomExits`, one per room | itself, once per frame, reset by `enterRoom()` |
| Current target | the AI of the enemy | itself |
| Tiles each player sees | `RoomVisibility`, one per room | itself |

Nothing has to be reset between runs: the defeat screen reloads the page. `numberOfPlayers` in `BaseScene` goes away.

## Rules in `src/rules/`

```ts
// input.ts
export interface PlayerInput {
    readonly throttle: number                                                   // 1 forwards, -1 backwards
    readonly steering: number                                                   // 1 right, -1 left
    readonly aim?: { readonly direction: number; readonly distance: number }    // none: the last aim stays
    readonly triggers: readonly boolean[]                                       // held, index is the trigger group
}
export interface Pad {                                                          // the browser's Gamepad fits this
    readonly index: number
    readonly axes: readonly number[]
    readonly buttons: readonly { readonly value: number }[]
}
export function readPad(pad: Pad): PlayerInput                                  // R7 to R10
export function stillSilent(silent: readonly boolean[], held: readonly boolean[] | undefined): readonly boolean[]    // R12, R20, no input: all silent
export function reassign(padOf: readonly (number | undefined)[], playersLeft: readonly number[],
    connected: readonly number[], pressed: readonly number[]): readonly (number | undefined)[]    // R11, R12

// selection.ts, the index of a slot is the player number, no pad means keyboard
export interface Slot { readonly pad?: number; readonly tank: number; readonly confirmed: boolean }
export interface MenuInput { readonly pad?: number; readonly push: -1 | 0 | 1; readonly confirm: boolean; readonly leave: boolean }
export function select(slots: readonly Slot[], before: readonly MenuInput[], now: readonly MenuInput[], tanks: number): readonly Slot[]    // R2 to R5

// targeting.ts
export function chooseTarget<T extends { readonly distance: number }>(seen: readonly T[], current: T | undefined): T | undefined    // R15

// exits.ts
export interface Area { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export interface CountedPlayer extends Vector { readonly playerNumber: number }
export type Away = readonly (readonly number[])[]                               // per exit: the player numbers that have been 64 px away
export function checkExits(exits: readonly Area[], counted: readonly CountedPlayer[], away: Away):
    { readonly away: Away; readonly inside: readonly number[]; readonly open?: number }           // R16
export function checkSign(inside: number, counted: number, waited: number, dt: number):           // Feedback "Exit", times in milliseconds
    { readonly waited: number; readonly text?: string }

// sight.ts
export function isClear(from: Vector, to: Vector, tileSize: number, isWall: (column: number, row: number) => boolean): boolean
```

R17 needs no function: the run ends when every `PlayerState` is destroyed.

## Input

- `Gamepads` reads the browser once per frame on the game's `PRE_STEP` event, before any scene and before the physics. So a gamepad that is gone counts from that frame on (R11), and a room change does not matter.
- A room asks for the input by player number: number 0 is its own `KeyboardMouseInput`, the others come from `Gamepads.inputOf(number)`. `undefined` means no device. `IInputProvider` stays. `KeyboardMouseInput` stays per room, because Phaser's keys belong to a scene. It gets the tank of player number 0, not `players[0]`.
- `request()` runs several times per frame (physics steps), so reading an input must not change anything. "Pressed just now" exists only in `select` and `Gamepads`, which compare with the frame before.
- **Devices report what is held, the tank decides what counts (R12, R20).** `PlayerEntity` keeps one flag per trigger group. All groups are silent when the tank enters a room, for the first time or again, and for as long as it has no input. A group becomes free in the first frame in which it is not held. This happens once per frame in `update`, never in `request()`.
  - One mechanism covers mouse, keys, gamepad, the start of the run and taking over a tank. Per group is the same as per control, because every device has exactly one control per group. `Gamepads` no longer knows silent buttons.
  - During a run, buttons only feed trigger groups, so silent groups are enough for R12, also for A. In the tank selection, `select` handles the joining press by itself (R2).
  - In the frame in which a gamepad takes over a tank, `inputOf` still returns `undefined`. So the tank always sees at least one frame without input, also when the old gamepad disappears in that very frame.
  - Everything that uses a trigger, also equipment that is held, gets the groups without the silent ones and never `PlayerInput.triggers` directly.
- **The repeat of a held key is not a press.** Each room creates its keys anew, so they start as released, and Phaser would set them to held with the next repeated `keydown`. `KeyboardMouseInput` therefore ignores events with `event.repeat` for the four trigger keys. The driving keys keep Phaser's behaviour. The tank cannot do this: it has already seen the key as released.
- A gamepad that was not there in the last frame counts as "nothing was pressed". Firefox shows a gamepad only after its first press, and that press has to join (R2) or take over (R12).
- Destroyed tanks do not wait for a gamepad. A gamepad whose player is destroyed still belongs to that player until it is unplugged. `reassign` then releases it like any other, so after it has been plugged in again it can take over a waiting tank.
- The tank keeps the last aim, not the device. That gives R9 and "keeps its aim" (R11) in one place. Without an aim the turret is "straight ahead", so `DriveInput.aim` becomes optional. Ring and cross are drawn from the aim of the tank, also without a device. Today the ring stays behind when there is no input (`Player.ts:166-169`).

## Tank selection

`select` holds all rules, the scene only draws the slots and builds `MenuInput` from keyboard and gamepads. Joining is a press of A from a gamepad without a slot, leaving is a slot whose gamepad is missing or presses B. Removing a slot moves the others up and takes back all confirmations, after those of the same frame have been handled (R5). The gap between 0.5 and 0.3 (R3) needs the push of the frame before, so it is an argument when the stick is read, not a state of the device. The endless loop and C28 disappear with the old code. The step with W and S goes too: all tanks are in one row.

## Bars: a scene of their own

`HudScene` runs on top of all rooms, from the start of the run until the defeat screen. It draws one plate per player number from `PlayerState` and asks `Gamepads` who has lost a device. Rooms know nothing about bars. This is A4 of the architecture review.

- Today every visited room has its own bars, all listening to the same state. With three players and seven rooms, up to 21 plates would redraw for every change, most of them invisible.
- Each value redraws only its own bar (C30).
- Register the scene last in `main.ts`: it is drawn on top, and the first active scene is still the room (the browser tests rely on that).
- Visible change: the bars no longer fade with the room.
- The number at an exit and the aim cross belong to the room.

## View (R14)

`RoomVisibility` takes over everything about seeing from `GameplayScene` and implements `ILineOfSightProvider` (A6). For the tiles it keeps one layer per player number and their sum.

- **Clean sum:** each run uses only the height of its own player and its own layer. A tile is lit if any layer has it. What lets a player look through depends only on the height, so there is one `Mrpas` per height, with its data calculated once.
- **Spread:** at most one run per frame, for the player whose layer is oldest, once it is older than 333 ms. When a tank is destroyed, its layer is dropped at once.
- For one player the lit tiles are exactly the same as before (compared at every free tile of all seven rooms). The only exception: when the last tank is destroyed, the room gets dark at once and not up to 333 ms later.

**Measured** in room 3 with seven enemies, the whole frame without drawing, average:

| | 1 player before | after | 3 players before | after |
| --- | --- | --- | --- | --- |
| Firefox | 0.32 ms | 0.07 ms | 0.79 ms | 0.15 ms |
| Chromium | 0.18 ms | 0.05 ms | 0.36 ms | 0.09 ms |

**Cost per frame**, as estimated before building from the measurements in the code review (C29, C31):

| | Today, 1 player | Three players, unchanged code | This design |
| --- | --- | --- | --- |
| Tiles, worst frame | 4.9 ms | 15 ms and more, all in one frame | 5 ms at most, 9 runs per second |
| Lines of sight of 7 enemies | 35 rays, 1.2 ms | 105 rays, 3.5 ms, every frame | 105 rays, far below 1 ms |

The second row is the larger problem, because it comes every frame. Each ray looks at all tiles in its bounding box today. `isClear` walks along the ray over a wall grid that is built once per room. A tile owns its left and top border, not the right and bottom one, which matches the old results for tanks exactly at a wall. Results differ from the old search only for rays close to the border of a wall: along it, over a corner, or a fraction of a pixel inside. The old search let some of them pass, in one measured case through 11 tiles of wall (QA-02-r1-7), and could give different answers for the two directions of the same ray. Now every wall that the ray enters or touches on its way blocks it, in both directions. R18 names this difference.

## Enemies (R15) and exits (R16)

- `DefaultEnemyAi` measures who is seen, `chooseTarget` decides, the AI remembers the target. Who is seen only partly never becomes the target, the enemy only drives there.
- **Edges inside a wall do not count for seeing** (QA-01-r3-1). An enemy a fraction of a pixel too close to a wall takes everybody for hidden and pushes. Now it sees the player and backs off. The centre always counts. Letting enemies back off only while in contact would not help: 1 px further away they would push again.
- **An enemy never takes a step to a place from which it finds no route** (backlog, enemies at walls). The route search accepts 16 px outside the walkable area, sliding along a tank led 20 px out, and from there nothing brought it back. The check belongs in `Enemy.step`, applies to every step and uses the same 16 px. The enemy then stands still until the way is free. So the walkable area itself must not reach into walls: `gameplay.check.js` checks that, and the narrow passage in room 5 got a corrected area (routes there led up to 22 px into the wall). Real wall collisions for enemies would change all their routes.
- `checkExits` gets only the players that count, with their numbers. It notes for each exit who has been 64 px away, and opens an exit when everybody who counts is in it and at least one of them is noted there. Notes of players who no longer count stay but open nothing, so losing the one who drove ahead does not throw the others back (QA-02-r1-2). If nobody counts, nothing changes. Borders belong to the exit: in rooms 2 to 7 start points lie exactly on them.
- No exit is marked as the entrance. The other exits are further away than 64 px on entry, so they are usable from the first frame.
- `RoomExits` keeps the notes and forgets them when the team enters the room (`GameplayScene.resume()`), not when it leaves. So it does not matter how the room was left.
- **Running salvos (R20)** end in `GameplayScene.switchScene`, which drops all timers of the room it leaves, active and pending. It must run after all tanks have fired in that frame. Weapons know nothing about rooms, and nothing that has to survive a room change may use a timer of the scene.
- `GameplayScene.resume()` runs when a room wakes up, not when the old room is left, so it also sees a tank that was destroyed in between. It removes tanks that were destroyed elsewhere, on the same way as a kill but without effects. `createEntities` counts start points, not tanks, and skips destroyed players. The wall collider of a tank has to go with it, because the game now continues after a tank is destroyed.

## Steps

Three instead of two. The first changes nothing in the game, so the existing tests can judge it alone.

1. **Foundation:** team in the registry, input as values, `HudScene`. One player, same game.
2. **Joining:** R1 to R13 and R17. R11 and R12 are part of `Gamepads` anyway, and without R17 destroyed tanks would come back.
3. **Between the players:** R14 to R16, `RoomVisibility`, enemies at walls. First move the code, then change the rules, in separate commits.

Tests that break because they reach into the code, not because the game changes: `addTeammate` in `game.js:58` (registry and plate), `userInputs` in `movement.spec.js:189`, and the bars in `campaign.spec.js:8` and `view.spec.js:58`, which move to `HudScene`. In step 3 the enemy in `gameplay.check.js:37` may need more fields. What the tests expect stays the same.

## What is checked where

| Without Phaser | In the running game |
| --- | --- |
| Dead zone, thresholds, layout, reassigning, all of `select` | joining, playing, unplugging and taking over with simulated gamepads, also without `navigator.getGamepads` |
| `chooseTarget` at just above and below half the distance, target lost | R15 with walls, QA-01-r3-1 in room 5, sliding along a tank next to a wall |
| `checkExits`: partly inside, nobody counts, just below and at 64 px, the only one who was away no longer counts | R16 and R17 over several rooms, player 1 destroyed first |
| `stillSilent`: held, released, pressed again, no input | R20 for mouse, keys with repeat and gamepad, on the first visit and on return; a gamepad that takes over in the frame in which the old one disappears |
| `isClear`: along walls, corners, start inside a wall | `isClear` against today's result for random rays in all rooms; R14 as an exact sum |

## Costs and risks

- Moving the bars and the input touches code that works. Step 1 is the price for not building both a second time in F-03 and F-04.
- Enemies next to walls keep their distance more often. That also changes the game for one player, slightly.
- **Real gamepads:** Firefox offers them only on `https` or `localhost`. Opened as `http://<server>:8000` from another computer, there are none. On gamepads without the standard layout, axis 2 can be a trigger that rests at -1: the tank would then always aim to the left.

## What would change this design

- **Network co-op:** `inputOf(number)` gets a second source, the state is already apart from scenes, and the layers per player allow a view per player.
- Bars per side (F-04) only change `HudScene` and `PlayerState`.
- If overlapping a wall by up to 16 px looks wrong, enemies need the wall collision after all.
