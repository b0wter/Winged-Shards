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
| Direction that the bars show | `PlayerState`, a plain number | the `PlayerEntity` of the active room, once per frame |
| Whether the box of the shield may flash again | the drawing in the bars | itself, listens to the shield |

## Rules in `src/rules/`

```ts
// shots.ts
export interface Contact { readonly at: number; readonly side: HitSide; readonly angle: number; readonly along: number }
                                                 // angle to the edge, 90 is straight. along: direction in the room along the edge
export function contact(shot: Path, tank: Path, angle: number, area: HitArea, thickness: number): Contact | undefined    // R1

// damage.ts
export type HitSide = 'front' | 'left' | 'right' | 'rear'
export type Sides<T> = { readonly [side in HitSide]: T }
export interface HitPoints { readonly shield: number; readonly hull: Sides<number>; readonly structure: number }

export function takeHit(points: HitPoints, damage: Damage, side: HitSide): HitPoints                // R2, R3, R5
export function angleFactor(angle: number): number                                                  // R12, the sine
export function glancesOff(angle: number): boolean                                                  // R13, less than half of the damage
export function hullPoints(hull: Sides<number>, bonus: number): Sides<number>                       // R8, the maximum of each side
export function condition(points: number, max: number): 'good' | 'worn' | 'weak' | 'broken'         // Feedback
```

- **`HitPoints` is what would be stored or sent (R11):** six plain numbers with names. The pools are not: they carry listeners and belong to this computer. There is no code for storing yet, because nobody needs it.
- **The whole hull goes into `takeHit`,** not only the points of the side that is hit. That is one more object per hit, but then R2 is a rule with a check, and a server could call it with the complete state.
- **The rear factor goes completely.** In `takeHit`, the side only selects the points that are hit. The doubled chance to lose equipment disappears by itself, because it follows from the structure damage.
- `condition` decides colour and hole in one place, so that number, filling and frame in the bars cannot disagree. Rounding errors can leave a side at 1e-14: that counts as broken. It looks at the points before the share, because a side may have a maximum of 0 (the feature file allows that for the rear), and then there is no share.

## Which side is hit (R1)

**`contact` decides it, and everybody after it only passes it on:** `RoomShots` keeps it with the meeting, then `shot.hit(tank, contact, factor)`, `takeDamage(damage, side)`, `takeHit`. The shot no longer tells its direction of flight, and the tank no longer works out a side. `hitSide` is removed, also as a fallback: two rules for one question would drift apart.

- **The edge is the one of the later entry.** A shot is inside when it is inside along both axes of the hull, so the axis it enters last names the edge, and the direction along that axis tells which of the two. `contact` calculates both entries already.
- **Shots that start inside need no case of their own.** The edge has to be chosen before the share is limited to 0: then both entries are negative, and the later one is the edge that the line of flight, extended backwards, came through. This also covers a piercing shot that hits again in the next step, and a hull that turns onto a shot.
- **Exactly at a corner, front or rear counts,** with a small margin for rounding errors. Without it, the direction of the hull would decide by chance. A shot that does not move relative to the tank has no edge: it counts as front.
- **What counts is the movement relative to the tank,** as for the contact itself. A tank that drives faster than a shot and catches up with it is hit in the front.
- The edges are those of the enlarged rectangle (F-01 R16), so side and contact can never contradict each other.

**Flat hits (R12) are an experiment and can be taken out in one place.** `contact` only measures the angle between the way of the shot and the edge, and `Projectile.hit` makes everything of it: the damage (`angleFactor`) and the spark (`glancesOff`, R13). `RoomShots` only passes on the factor for friendly fire. Without the multiplication in `hit`, the damage is the one of step 1b. The spark has to go with it, otherwise it reports lost damage that was not lost. The factor applies before `takeHit`, so the shield takes less too. A shot that does not move relative to the tank has an angle of 90 degrees. A barrier stops a shot before any tank has an edge, so its heat does not change.

## State

- `hull` becomes `Sides<ClampedNumber>` in `PlayerState` and in `PhysicalEntity`. The shortcuts `hull` (a number) and its setter go away. **There is no sum in their place:** no rule knows one, and it would invite code that ignores the sides.
- Pools instead of plain numbers with a new way of listening, because shield, structure and heat work like that too. If the network needs another kind of state one day, it needs it for all of them.
- **`takeDamage` writes only the side that was hit.** A pool reports every write, also one without a change, so writing all four would update all four parts of the bars.
- `DamageDealt` keeps `side`, now with four values. What the feedback needs is already there (see "Signs at the tank").

## Templates and equipment (R8)

- **Tanks and enemies state all four values,** `hull = { front: 100, left: 75, right: 75, rear: 20 }`, as `Sides<number>`. A short form with one value for both sides would save one number in each of the eight templates, but cost a second type and a conversion, and a tank with unequal sides (R2 allows it) would need a third.
- **A bonus on the hull stays a number of points and counts for the front.** The other sides grow by the same percentage: 10 points on 100 / 75 / 20 make 110 / 82.5 / 22. So `MaxStatusChange` stays as it is. The front must have more than 0 points for that.
- **`CurrentStatusChange` loses `hull`.** It has no side to go to, and nobody uses it. If it stayed and `updateEquipment` ignored it, the first repair equipment would silently do nothing. Repair brings its own way in its own feature.

## Signs at the tank

**Bar and burst separate.** The orange bar and its flash stay as they are, for hits in the rear that get through the shield (`hurtRear`). The burst asks for structure damage instead, from any side. Both already know what they need from `DamageDealt`.

## Strokes for testing

**The game does not know about them.** They live in one file of their own that only `main.ts` uses, and neither `PhysicalEntity` nor a room changes for them.

```ts
// main.ts, after the game was created
if(import.meta.env.DEV && new URLSearchParams(window.location.search).has('debug'))
    showHullStrokes(game)
```

- **`import.meta` only appears in `main.ts`.** The rule checks load the files of `src/` as CommonJS, where one `import.meta` is a syntax error for the whole file. They never load `main.ts`.
- **The published build drops both.** Vite replaces `import.meta.env.DEV` by `false`, so the condition with the word `debug` goes, and then nobody uses the function any more. For that, its file must do nothing when it is loaded, only define functions. To be checked once with a real build: the file must not be among the sources of the source map.
- **The strokes find the tanks through Phaser.** Every scene reports what is added to it (`ADDED_TO_SCENE`), and a `PhysicalEntity` adds itself at the end of its constructor, when its hull and picture exist. That covers players, enemies and later waves of a spawner. The scenes only exist when the game reports `READY`, so the listeners are added then. A field for it in the registry or a parameter of the tanks would have been part of the published game.
- **They are children of the tank,** so they turn, hide and disappear with it. They listen to the four pools and take colour and hole from `condition` and the colours of the bars. The pools of a player outlive the room, so a broken side is also missing after a room change.
- **They lie on the edges of the hit area** (F-01 R16), not of the picture. That is what decides the side, so it is what a test wants to see.
- **They do not flash.** From outside, only a change of the pools can be seen, and a hit on a broken side changes none.

This is a switch for this one tool, not a place for later ones.

## Bars

**A drawing of the tank replaces the bars of shield and hull.** It is one container of plain shapes per player, a part of `PlayerPlate` with a class of its own. The numbers stand outside of the container, because they do not turn.

| What happens | What is done |
| --- | --- |
| Every frame | the container gets the angle of the hull |
| The points of a side change | scale and colour of its filling, and its number |
| A side breaks | no filling, red frame, blinks for 1 s |
| The shield changes | thickness and size of one rectangle, and its four numbers if the rounded value is another one |

**The direction comes through `PlayerState`.** The tank writes its angle there once per frame, the bars read it. They know `PlayerState` already, and neither room nor tank has to know the bars.

- **A room change and a destroyed tank need no code of their own.** Only the tank of the active room is updated, so it is the only one that writes, and a destroyed tank stops writing. What is left is its last direction.
- **It is a copy for the display.** The angle of the Phaser object stays the truth, and nothing in a room reads the copy back. A tank that enters a room keeps the direction it has there.
- **The bars have to read it after the rooms have run.** Phaser updates the scenes in reverse order, so `HudScene.update` comes before the room and would show the direction of the frame before: for a turning Wasp 2.5 degrees off at 60 frames per second, 5 at 30, and 2 are allowed. So the drawings turn on the game's `POST_STEP` event, which comes after all scenes. It belongs to the game and not to the scene, so `HudScene` has to remove its listener when it shuts down.

**Filling:** a triangle with its tip at the centre, and its scale is the share of the points. That is exactly "from the centre outwards". The frame of a side is an object of its own, because scaling would change its thickness.

**Shield:** two rectangles without a filling, only with an outline: a dark blue one that never changes, and the blue one on top. Phaser centres an outline on its path, so the size of the blue one has to change together with its thickness. Only then does the inner edge stay in place. Whether a tank has a box at all is decided once: the maximum does not change when a generator is destroyed.

**The recharge needs no steps and no limit.** Phaser draws every shape anew in every frame anyway, with WebGL and with Canvas, so a new thickness adds only a few assignments. What costs is a text: it is drawn into a picture of its own, which WebGL then uploads again. The number is rounded up, so the recharge changes it only a few times per second (a generator gives 2 to 6 points). Measured in step 2 with three players in Firefox with Canvas, the new bars together cost about 1 ms more per drawn frame than the old ones (11 instead of 10). The four numbers of the shield from step 4 make no measurable difference to that (10.8 against 10.7).

**Numbers:** they are centred in their places, but by whole pixels. Centring by half would put a text with an odd width between two pixels and blur it.

**The flash when the shield is gone (step 3) hangs on the listener of the shield,** not on a look once per frame: the tank recharges in the same frame, so the bars would hardly ever see the 0. The drawing remembers whether the shield has been above 10 % since the last flash. It lives as long as the run, so a room change cannot trigger or allow a flash. Both rectangles turn white, because the blue one is back with 1 px in the same frame.

- **A listener must not take a write for a change.** A tank writes its shield in every frame, also when it is full or has none. So a colour of a text is only set when it changes, because Phaser draws the text again for that even if it is the same colour.
- **The blinking starts only when a side becomes broken,** not with every hit on a broken side. Its timer may belong to `HudScene`: that scene stays when the room changes.
- **State by colour, dimming by alpha.** `showCondition` sets the alpha of the whole container, so nothing inside may show its state by alpha.
- **`condition` decides for number, filling and frame alike.** Rounding up alone would show a rest of 1e-14 points as "1" on a broken side. The colours for the conditions are defined once, outside of the rules.
- **Places come from the place of the plate, not from the shield bar.** Heat bar, strip and the height of the weapons are worked out from the bars of shield and hull today, and both go away. Everything from the heat bar on stays where it is.

## Steps

0. **The edge decides,** a commit of its own. Still three sides (`contact` says "side" for left and right), one pool and the rear factor. So the only thing that changes in the game is which hits count as rear, and the comparison before and after can judge that alone.
1. a. **The new shape, the same game as after step 0.** `contact` tells left and right apart, `Sides` everywhere, but all four sides point to **the same pool**, with the points of today, and the rear factor still applies. All tests keep what they expect of the game and only change their access.
   b. **Points of their own:** templates with four values, four pools, and the rear factor goes, all in one commit: without the factor but with the old points, the rear would be as strong as the front. Only here do the expectations about damage change. The hull bar shows the side with the lowest share.
   c. **Flat hits do less damage** (R12), a commit of its own, so that it can be reverted alone.
2. The bars: the drawing with the box of the shield, and `condition`. `ShieldBar`, `HullBar` and "the side with the lowest share" go away.
3. The signs: the burst for structure damage, the flash of the shield in the bars, and the strokes for testing. These three do not depend on each other.
4. After the first look: the numbers as two diamonds, armour inside and shield outside, and the spark (R13). The two do not depend on each other.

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

**Step 2, the bars:**

| Test | Change |
| --- | --- |
| `hud.spec.js` | the bars of shield and hull go. New: a hit changes only the filling and the number of its side, the shield only its box and number. The direction is right while turning, after a room change in both directions and for a destroyed tank |
| `campaign.spec.js` | takes every text that is only a number for ammunition, so the numbers of shield and sides have to be left out |
| `coop.spec.js` | reads the place of the bars from the shield bar. That all parts are dimmed alike should stay true without a change |
| `view.spec.js` | finds the bars by a width of more than 200 px. The structure bar now has exactly 200, so the test could pass without having looked at any bar |

**Step 3, the signs:** in `armour.spec.js`, flash and burst no longer come together. A hit in the rear that only takes hull points flashes without a burst, and a hit on the structure from another side bursts without a flash. New are the flash of the shield in the bars, and the strokes with and without `?debug`.

Without Phaser: all rules above, including the tables of the feature file. In the running game: one hit per side, room change and return for players and enemies, and the bars.

## What is hard to undo

**The shape of `HitPoints` and of the hull in `PlayerState`: four sides with these names.** Network, storage and equipment per side will build on it. The user has decided on exactly these four sides. Everything else (which side is hit, values, bars, signs) can be changed later in one place each, also a factor per side if it is wanted again: `takeHit` knows the side.

The structure stays one pool for good, one shield is right for F-04 but not for good (see below). Of the assumptions that are still open in the feature file, 7 (enemies do not act on their sides) would only change the AI, 12 to 15 only the bars and the spark.

## What comes later

The user wants shields per side, without a date. **F-04 does nothing differently for what is listed here.**

- **Shields per side:** `shield` becomes `Sides` like the hull, in `HitPoints` (nine numbers instead of six), in `takeHit` (one line, the side is already there) and in the pools of players and enemies. That follows the way F-04 lays for the hull. The real work is in what needs a design first: how a generator spreads its points and its recharge over the sides (the percentage rule of R8 does not help, because a tank has no shield of its own), and a glow in four parts. In the bars, the user has decided on a box in four pieces, open at the corners: four shapes, each listening to its own pool, take the place of the one rectangle. Direction, container and hull stay as they are, and the four numbers of the shield already have their places.
- **Glancing hits that depend on chance** (a shot bounces off or not): not wanted now, R12 has no chance in it. If it comes, the random number is an argument (ADR-001, point 3), drawn by whoever decides the hits, today `RoomShots`: in network co-op only that computer rolls, and the others get the result.

## What would change this design

- **Equipment that belongs to a side:** it gets a `HitSide`. Nothing is prepared for it, because nobody has decided how a side is chosen.