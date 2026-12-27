# F-04 Armour per side: architecture

- **Status:** accepted. The user agreed on 27 Dec 2026 and decided that the edge a shot enters is the side it hits
- **Feature:** [F-04](../features/F-04-armour-per-side.md)
- **Builds on:** [ADR-001](ADR-001-game-rules.md) (rules apart from Phaser), [F-01](F-01-movement.md) (sides of a hit), [F-02](F-02-local-coop.md) (bars as a scene of their own)
- **Starting point:** `master` with the hit detection of [F-03](F-03-barrier.md) and the hit area of F-01 R16, whose edges are the sides. The barrier itself is not affected

## Overview

One type carries the whole feature: `Sides<T>`, one value for each of the four sides. The rules use it with numbers, the live state with the pools (`ClampedNumber`) that bars and tanks listen to today.

| State | Lives in | Changed by |
| --- | --- | --- |
| Hull points of a player, `Sides<ClampedNumber>` | `PlayerState`, next to shield and structure | the `PlayerEntity` of the active room, in `takeDamage` |
| Hull points of an enemy, the same type | the `Enemy` | itself |
| Maximum per side | the pools, calculated from template and equipment | a change of equipment |
| Strokes and their flash | `HullFrame`, one per tank and room | itself, listens to the four pools |

## Rules in `src/rules/`

```ts
// shots.ts
export interface Contact { readonly at: number; readonly side: HitSide; readonly angle: number }    // angle to the edge, 90 is straight
export function contact(shot: Path, tank: Path, angle: number, area: HitArea, thickness: number): Contact | undefined    // R1

// damage.ts
export type HitSide = 'front' | 'left' | 'right' | 'rear'
export type Sides<T> = { readonly [side in HitSide]: T }
export interface HitPoints { readonly shield: number; readonly hull: Sides<number>; readonly structure: number }

export function takeHit(points: HitPoints, damage: Damage, side: HitSide): HitPoints                // R2, R3, R5
export function angleFactor(angle: number): number                                                  // R12, the sine
export function hullPoints(hull: Sides<number>, bonus: number): Sides<number>                       // R8, the maximum of each side
export function condition(points: number, max: number): 'good' | 'worn' | 'weak' | 'broken'         // Feedback, for bars and frame
```

- **`HitPoints` is what would be stored or sent (R11):** six plain numbers with names. The pools are not: they carry listeners and belong to this computer. There is no code for storing yet, because nobody needs it.
- **The whole hull goes into `takeHit`,** not only the points of the side that is hit. That is one more object per hit, but then R2 is a rule with a check, and a server could call it with the complete state.
- **The rear factor goes completely.** In `takeHit`, the side only selects the points that are hit. The doubled chance to lose equipment disappears by itself, because it follows from the structure damage.
- `condition` decides colour and hole in one place, so that bars and frame cannot disagree. Rounding errors can leave a side at 1e-14: that counts as broken. It looks at the points before the share, because a side may have a maximum of 0 (the feature file allows that for the rear), and then there is no share.

## Which side is hit (R1)

**`contact` decides it, and everybody after it only passes it on:** `RoomShots` keeps it with the meeting, then `shot.hit(tank, side, factor)`, `takeDamage(damage, side)`, `takeHit`. The shot no longer tells its direction of flight, and the tank no longer works out a side. `hitSide` is removed, also as a fallback: two rules for one question would drift apart.

- **The edge is the one of the later entry.** A shot is inside when it is inside along both axes of the hull, so the axis it enters last names the edge, and the direction along that axis tells which of the two. `contact` calculates both entries already.
- **Shots that start inside need no case of their own.** The edge has to be chosen before the share is limited to 0: then both entries are negative, and the later one is the edge that the line of flight, extended backwards, came through. This also covers a piercing shot that hits again in the next step, and a hull that turns onto a shot.
- **Exactly at a corner, front or rear counts,** with a small margin for rounding errors. Without it, the direction of the hull would decide by chance. A shot that does not move relative to the tank has no edge: it counts as front.
- **What counts is the movement relative to the tank,** as for the contact itself. A tank that drives faster than a shot and catches up with it is hit in the front.
- The edges are those of the enlarged rectangle (F-01 R16), so side and contact can never contradict each other.

**Flat hits (R12) are an experiment and can be taken out in one place.** `contact` only measures the angle between the way of the shot and the edge, `angleFactor` turns it into a part of the damage, and `RoomShots` multiplies it with the factor for friendly fire. Nobody else knows about it, so without that one multiplication the game is the one of step 1b. The factor applies before `takeHit`, so the shield takes less too. A shot that does not move relative to the tank has an angle of 90 degrees. A barrier stops a shot before any tank has an edge, so its heat does not change.

## State

- `hull` becomes `Sides<ClampedNumber>` in `PlayerState` and in `PhysicalEntity`. The shortcuts `hull` (a number) and its setter go away. **There is no sum in their place:** no rule knows one, and it would invite code that ignores the sides.
- Pools instead of plain numbers with a new way of listening, because shield, structure and heat work like that too. If the network needs another kind of state one day, it needs it for all of them.
- **`takeDamage` writes only the side that was hit.** A pool reports every write, also one without a change, so writing all four would redraw all four fields.
- `DamageDealt` keeps `side`, now with four values. What the feedback needs is already there: the stroke flashes for hull or structure damage, the burst only comes for structure damage. `hurtRear` goes away together with the flash of the orange bar (step 3).

## Templates and equipment (R8)

- **Tanks and enemies state all four values,** `hull = { front: 100, left: 75, right: 75, rear: 20 }`, as `Sides<number>`. A short form with one value for both sides would save one number in each of the eight templates, but cost a second type and a conversion, and a tank with unequal sides (R2 allows it) would need a third.
- **A bonus on the hull stays a number of points and counts for the front.** The other sides grow by the same percentage: 10 points on 100 / 75 / 20 make 110 / 82.5 / 22. So `MaxStatusChange` stays as it is. The front must have more than 0 points for that.
- **`CurrentStatusChange` loses `hull`.** It has no side to go to, and nobody uses it. If it stayed and `updateEquipment` ignored it, the first repair equipment would silently do nothing. Repair brings its own way in its own feature.

## Frame

**Four plain rectangles per tank, one per side, each with a dark outline of its own.** Like the orange bar they are children of the tank.

| What happens | What is done |
| --- | --- |
| Every frame, turning | nothing by our code: the strokes turn, move and hide with the tank |
| The condition of a side changes | another fill colour, or the stroke is hidden |
| Hit through the shield | white for 200 ms, then what `condition` says |

- **Prepared pictures are not worth it.** A straight stroke covers little more than its own area. For ten tanks, that is 40 objects and less than 20,000 pixels per frame, 1 % of the screen. Estimated, not measured. Changing the fill colour works the same with WebGL and Canvas.
- **Position and length follow the size of the picture** of the tank, not its hit area (F-01 R16) and not its body (F-01 R17). They are set once, when the tank is created.
- **Frame and glow of the shield do not depend on each other** ([F-01](F-01-movement.md)): the frame only listens to the four pools of the hull, the glow only to the shield. The one thing they share is space: the distance of the strokes, including their outline, has to be larger than the reach of the glow.
- Every room has its own tank for the same player. All of them listen to the same pools, so a broken side is also missing after a room change. The shield does the same today.
- The end of a flash must not hang on a timer of the scene (F-01), and it must not touch a stroke that was destroyed with its tank.
- The orange bar stays, moves 6 px inwards onto the picture and loses its flash.

## Bars

- Four fields replace the hull bar, each listens to its own pool. The block keeps its place and its 300 x 78 px, so nothing to the right of it moves, neither weapons nor barrier.
- A field blinks by colour, because `showCondition` sets the alpha of all parts. Timers of `HudScene` are allowed here: that scene stays when the room changes.
- The number is rounded up. Otherwise a side with 0.4 points shows "0" and is not broken.

## Steps

0. **The edge decides,** a commit of its own. Still three sides (`contact` says "side" for left and right), one pool and the rear factor. So the only thing that changes in the game is which hits count as rear, and the comparison before and after can judge that alone.
1. a. **The new shape, the same game as after step 0.** `contact` tells left and right apart, `Sides` everywhere, but all four sides point to **the same pool**, with the points of today, and the rear factor still applies. All tests keep what they expect of the game and only change their access.
   b. **Points of their own:** templates with four values, four pools, and the rear factor goes, all in one commit: without the factor but with the old points, the rear would be as strong as the front. Only here do the expectations about damage change. The hull bar shows the side with the lowest share.
   c. **Flat hits do less damage** (R12), a commit of its own, so that it can be reverted alone.
2. The bars.
3. The frame, flash and burst, and the orange bar moves inwards. Until then, bar and burst react to hits in the rear as today, so no step is without a sign.

## Tests

**Step 0, the edge:**

| Test | Change |
| --- | --- |
| `shots.check.js` | `contact` returns an object, so its exact expectations change. New: all edges for every direction of the hull, just beside and exactly at a corner, starts inside, a tank that drives into a shot, the same edge with every length of a step |
| `damage.check.js` | the loop over all angles goes away with `hitSide`, hits name their side instead of a direction |
| `gameplay.check.js` | calls of `hit` name a side |
| `armour.spec.js` | the direction of the hull, the spinning image and the curved missile should keep their expectations, but the last one has to be looked at: its edge counts now, not its last direction |

**The browser tests cannot tell the two rules apart today.** They shoot at the centre of the Bulwark, whose hit area is a square, and there edge and direction of flight agree. At least one new test in the running game has to hit off the centre: a shot from behind at an angle that enters through the side.

**Access:** two helpers in `tests/browser/game.js`, next to `toughen`: the sum of all sides, and setting all sides at once. Most tests only ask how much a tank has lost, and with separate pools the sum gives the same answer for one hit. In step 1a, where all sides share a pool, the helper reads one side, and with step 1b it adds up. The sum belongs in the tests, not in the game.

**Without the factor, the amount of damage no longer tells which side was hit.** Tests about sides (`armour.spec.js`: every projectile, the spinning image, the curved missile, the direction of the hull) must therefore read the points of the side. With the sum they would pass even if every hit landed in the front.

| Only the access changes (step 1a) | The expectation changes (step 1b) |
| --- | --- |
| `combat.spec.js`, `team.spec.js`, `campaign.spec.js`, `barrier.spec.js`, `hud.spec.js`, `toughen` | `armour.spec.js`, damage: a hit in the rear takes as much as in the front, but from the rear. 20 energy at 5 shield leave 89.44 of 100 instead of 78.88, a teammate's first bullet takes 6.19 instead of 12.38 |
| `armour.spec.js`: finding Bulwark and fighter by their points. It still works in 1b, by the front | `armour.spec.js`, bullets to destroy a tank: front and rear stay (Broadsword 27 and 14, Bulwark 31 and 16), the sides are new (23 for both) |
| `shots.check.js`, `damage.check.js`: "side" becomes left and right | `coop.spec.js`, bullets of the second player: rear / front is 1 instead of 2 |
| | `damage.check.js`: the section on the rear factor is replaced by "the same from every side". 100 physical into a rear with 25 points leave 120 of 200 structure instead of 20. New are the tables of the feature file |

In step 3, the two tests in `armour.spec.js` about flash and burst change: every side flashes at its stroke, the burst needs a hit on the structure, and the orange bar no longer changes. New is that shield and frame do not influence each other: a hit that the shield absorbs changes no stroke, a broken side does not change the glow.

`hud.spec.js` changes again with the bars in step 2: a hit redraws one field. `campaign.spec.js` takes every text that is only a number for ammunition, so there the numbers of the fields have to be left out.

Without Phaser: all rules above, including the tables of the feature file. In the running game: one hit per side, room change and return for players and enemies, frame and bars. **Before and after step 3,** measure the time per frame in Firefox with ten tanks, with WebGL and with Canvas.

## What is hard to undo

**The shape of `HitPoints` and of the hull in `PlayerState`: four sides with these names.** Network, storage and equipment per side will build on it. The user has decided on exactly these four sides. Everything else (which side is hit, values, bars, frame) can be changed later in one place each, also a factor per side if it is wanted again: `takeHit` knows the side.

The structure stays one pool for good, one shield is right for F-04 but not for good (see below). Two assumptions of the feature file are still open:

| Assumption | If the user decides otherwise |
| --- | --- |
| 7 (enemies do not react) | the AI, nothing here |
| 9 (front at the top) | only the bars, but noticeably: `HudScene` knows no direction of the hull today, and the fields would be redrawn all the time |

## What comes later

The user wants shields per side, without a date. **F-04 does nothing differently for what is listed here.**

- **Shields per side:** `shield` becomes `Sides` like the hull, in `HitPoints` (nine numbers instead of six), in `takeHit` (one line, the side is already there) and in the pools of players and enemies. That follows the way F-04 lays for the hull. The real work is in what needs a design first: how a generator spreads its points and its recharge over the sides (the percentage rule of R8 does not help, because a tank has no shield of its own), a place for four more values in the bars, and a glow in four parts next to the frame.
- **Glancing hits that depend on chance** (a shot bounces off or not): not wanted now, R12 has no chance in it. If it comes, the random number is an argument (ADR-001, point 3), drawn by whoever decides the hits, today `RoomShots`: in network co-op only that computer rolls, and the others get the result.

## What would change this design

- **Equipment that belongs to a side:** it gets a `HitSide`. Nothing is prepared for it, because nobody has decided how a side is chosen.
- **The measurement in step 3:** if the frame costs noticeably more than the estimate, strokes with their outline as prepared pictures, one per colour.
