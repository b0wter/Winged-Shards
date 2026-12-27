# F-04 Armour per side: architecture

- **Status:** draft. In the foundation lane the user agrees before code is written
- **Feature:** [F-04](../features/F-04-armour-per-side.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-01](F-01-movement.md) (sides of a hit), [F-02](F-02-local-coop.md) (bars as a scene of their own)
- **Starting point:** `master` with the barrier of [F-03](F-03-barrier.md). The two hardly touch: `RoomShots` calls `shot.hit(tank, factor)` and knows no sides, and the plate of the barrier stands next to the block that changes here

## Overview

One type carries the whole feature: `Sides<T>`, one value for each of the four sides. The rules use it with numbers, the live state with the pools (`ClampedNumber`) that bars and tanks listen to today.

| State | Lives in | Changed by |
| --- | --- | --- |
| Hull points of a player, `Sides<ClampedNumber>` | `PlayerState`, next to shield and structure | the `PlayerEntity` of the active room, in `takeDamage` |
| Hull points of an enemy, the same type | the `Enemy` | itself |
| Maximum per side | the pools, calculated from template and equipment | a change of equipment |
| Arcs and their flash | `HullRing`, one per tank and room | itself, listens to the four pools |

## Rules in `src/rules/damage.ts`

```ts
export type HitSide = 'front' | 'left' | 'right' | 'rear'
export type Sides<T> = { readonly [side in HitSide]: T }
export interface HitPoints { readonly shield: number; readonly hull: Sides<number>; readonly structure: number }
export interface Armour { readonly front: number; readonly side: number; readonly rear: number }    // what templates state

export function hitSide(flightDirection: number, hullDirection: number): HitSide                    // R1
export function takeHit(points: HitPoints, damage: Damage, side: HitSide): HitPoints                // R2 to R5
export function hullPoints(armour: Armour, bonus: number): Sides<number>                            // R8, the maximum of each side
export function condition(points: number, max: number): 'good' | 'worn' | 'weak' | 'broken'         // Feedback, for bars and ring
```

- **`HitPoints` is what would be stored or sent (R11):** six plain numbers with names. The pools are not: they carry listeners and belong to this computer. There is no code for storing yet, because nobody needs it.
- **The whole hull goes into `takeHit`,** not only the points of the side that is hit. That is one more object per hit, but then R2 is a rule with a check, and a server could call it with the complete state.
- **The factor of the rear only applies to the structure (R4).** It stays one constant.
- `condition` decides colour and hole in one place, so that bars and ring cannot disagree. Rounding errors can leave a side at 1e-14: that counts as broken.

## State

- `hull` becomes `Sides<ClampedNumber>` in `PlayerState` and in `PhysicalEntity`. The shortcuts `hull` (a number) and its setter go away. **There is no sum in their place:** no rule knows one, and it would invite code that ignores the sides.
- Pools instead of plain numbers with a new way of listening, because shield, structure and heat work like that too. If the network needs another kind of state one day, it needs it for all of them.
- **`takeDamage` writes only the side that was hit.** A pool reports every write, also one without a change, so writing all four would redraw all four fields.
- `DamageDealt` keeps `side`, now with four values. `hurtRear` stays for the bar at the rear. New is whether the hit got through the shield (the arc flashes), and the burst comes with `hurtRear` or structure damage.

## Templates and equipment (R8)

- Tanks and enemies state `hull = { front, side, rear }`. That left and right have the same maximum (R2) is thereby fixed in the type, and a different decision on assumption 1 or 4 changes nothing but these numbers.
- **A bonus on the hull stays a number of points and counts for the front.** The other sides grow by the same percentage: 10 points on 100 / 75 / 50 make 110 / 82.5 / 55. So `MaxStatusChange` stays as it is.
- **`CurrentStatusChange` loses `hull`.** It has no side to go to, and nobody uses it. If it stayed and `updateEquipment` ignored it, the first repair equipment would silently do nothing. Repair brings its own way in its own feature.

## Ring

**Four images per tank, from a picture that the game draws itself once at the start.** One arc with its dark outline, in four versions (green, yellow, red, white). The four sides are the same picture, turned by 90 degrees.

| What happens | What is done |
| --- | --- |
| Every frame, turning | nothing: the arcs are children of the tank, like the bar at the rear |
| The condition of a side changes | another version, or the arc is hidden |
| Hit through the shield | the white version for 200 ms, then what `condition` says |

- **Why not Phaser's arcs:** with WebGL an open arc is drawn as a square over the whole circle, and with the outline there are eight per tank. For ten tanks that is about 650,000 pixels per frame, a third of the screen, calculated by the processor on a computer without a graphics card. As pictures it is about 40,000. Estimated, not measured.
- **Why four versions instead of a tint:** so that Canvas shows the same without depending on tinting.
- Every room has its own tank for the same player. All of them listen to the same pools, so a broken side is also missing after a room change. The shield does the same today.
- The end of a flash must not hang on a timer of the scene (F-01), and it must not touch an arc that was destroyed with its tank.

## Bars

- Four fields replace the hull bar, each listens to its own pool. The block keeps its place and its 300 x 78 px, so nothing to the right of it moves, neither weapons nor barrier.
- A field blinks by colour, because `showCondition` sets the alpha of all parts. Timers of `HudScene` are allowed here: that scene stays when the room changes.
- The number is rounded up. Otherwise a side with 0.4 points shows "0" and is not broken.

## Steps

Ordered so that a different decision on assumptions 1 to 3 costs as little as possible.

1. a. **The new shape, the same game.** `Sides` everywhere, but all four sides point to **the same pool**, with the points of today, and the rear factor still applies to the hull. All tests keep what they expect of the game and only change their access.
   b. **Points of their own:** templates with three values, four pools, R4. Only here do expectations change. The hull bar shows the side with the lowest share. **Assumptions 1 to 3 should be decided before this commit.**
2. The bars.
3. The ring, flash and burst.

## Tests

**Access:** two helpers in `tests/browser/game.js`, next to `toughen`: the sum of all sides, and setting all sides at once. Most tests only ask how much a tank has lost, and with separate pools the sum gives the same answer for one hit. In step 1a, where all sides share a pool, the helper reads one side, and with step 1b it adds up. The sum belongs in the tests, not in the game.

| Only the access changes (step 1a) | The expectation changes (step 1b) |
| --- | --- |
| `combat.spec.js`, `team.spec.js`, `campaign.spec.js`, `barrier.spec.js`, `hud.spec.js`, `toughen` | `armour.spec.js`: double hull damage in the rear becomes the same as in the front, in four tests. The numbers of bullets (27, 14, 31, 16) stay |
| `armour.spec.js`: finding Bulwark and fighter by their points | `coop.spec.js`: bullets of the second player, rear / front is 1 instead of 2 |
| `damage.check.js`: "side" becomes left and right | `damage.check.js`: rear factor of the hull |

`hud.spec.js` changes again with the bars in step 2: a hit redraws one field. `campaign.spec.js` takes every text that is only a number for ammunition, so there the numbers of the fields have to be left out.

Without Phaser: all rules above, including the tables of the feature file. In the running game: one hit per side, room change and return for players and enemies, ring and bars. **Before and after step 3,** measure the time per frame in Firefox with ten tanks, with WebGL and with Canvas.

## What is hard to undo

**The shape of `HitPoints` and of the hull in `PlayerState`: four sides with these names.** Network, storage and equipment per side will build on it. Everything else (values, factor, bars, ring) can be changed later in one place each.

| Assumption | If the user decides otherwise |
| --- | --- |
| 1 (points of today in the front), 4 (values per tank) | numbers in the templates |
| **2 (left and right separate)** | **structure:** `HitSide` gets three values. Everything is keyed by it, so the compiler shows most places. Before step 1b it costs almost nothing, after step 3 also the bars and the ring |
| 3 (rear) | numbers and one constant |
| 5 (a broken side has no effect) | slower: one value for `drive`. Costs equipment: **structure**, equipment needs a side |
| **6 (one shield)** | **structure:** the shield becomes `Sides` as well, with its recharge, its bar and its picture |
| 7 (enemies do not react) | the AI, nothing here |
| 8 (ring) | leave out step 3 |
| 9 (front at the top) | only the bars, but noticeably: `HudScene` knows no direction of the hull today, and the fields would be redrawn all the time |

## What would change this design

- **Equipment that belongs to a side:** it gets a `HitSide`. Nothing is prepared for it, because nobody has decided how a side is chosen.
- **The measurement in step 3:** if the ring costs noticeably more than the estimate, one picture per tank that is only redrawn when a condition changes.
