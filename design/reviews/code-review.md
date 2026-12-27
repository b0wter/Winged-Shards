# Code review: Winged Shards

- Date: 2026-12-26
- Scope: the working tree on `master` including uncommitted changes: all of `src/`, `tests/`, tooling config and the map JSON. Phaser behaviour was checked in `node_modules/phaser` 3.87.0.
- Structure and restructuring are covered by `architecture-review.md`. Where a finding overlaps, its ID there is given (A1, A2, ...).

## Fixed since this review (2026-12-26)

- C1, C2, C3, C4, C7, C8, C9, C10, C11, C12, C13, C14, C16, C17, C19, C22, C26, C28 to C31. C5 was resolved by the upgrade to Phaser 4, C35 by removing Inversify.
- C1: hull turn rates in `Tanks.ts` were doubled and the Wasp cools 8/s, so handling feels as before. Everything else now runs at its written value.
- C32: only for the missiles. `Tank.ts` and `PhysicalEntity.ts` still write to the console.
- C4: enemies back off at 45 px/s, slower than every tank.
- C11: enemies still fire on the way to the last known position (`shootAlways`), but give up once they arrive.

The findings below are unchanged and describe the state at the time of the review.

## Checks

| Check | Result |
|---|---|
| `npm run typecheck` | passes, but `StatsScene.ts` is excluded and `noImplicitAny` is off (227 errors with it on) |
| `npm run lint` | 0 errors, 174 warnings |
| `npm test` | passes; covers damage calculation only |
| Vite build (copy of the tree, outside the repo) | passes |
| Browser runs of that build (headless Chromium, Canvas renderer) | campaign rooms 1 and 3, defense room, room switch, defeat; no page errors in any run |

"Reproduced" means measured in those runs, partly by placing entities and firing weapons by script. "From code" means proven by reading. WebGL was not run, and there was no full manual playthrough. The headless browser ran at about 18 to 25 fps, so CPU times below are indicative.

## Verdict

The game runs through tank selection, combat, room changes and defeat without errors, and today's migration and damage fixes hold up. Combat is less sound than it looks: rates run at twice their configured value, shots miss that should hit, and enemies drive into the player instead of backing off. Equipment state is wrong after a room change. Fix C1 to C5 before tuning any balance values, because they distort every number in the templates.

## Bugs

### C1. Players and enemies are updated twice per frame (high, confirmed: reproduced) [A2]
`src/scenes/ColliderCollection.ts:41,43`, `src/scenes/GameplayScene.ts:363-366`

The physics groups have `runChildUpdate: true` and the scene also calls `update` itself. Measured: 138 player updates in 69 frames. The Wasp turned at 274 degrees/s (template: 135), and shields and cooling ran at about 7.3/s (configured: 4). Enemy AI, turning and cooling are doubled too.

Fix: remove `runChildUpdate` from the player and enemy groups. This halves the rates players feel today, so decide on the values in the same change.

### C2. Rooms share hardpoints and equipment (high, confirmed: reproduced) [A1]
`src/entities/Tank.ts:179`, `src/entities/templates/PrefitTanks.ts:43-46`, `src/scenes/GameplayScene.ts:298-313`

`instantiate()` hands the template's own `hardpoints` array to every tank. Scenario: fire missiles in room 1, enter room 2, return to room 1.
- Room 2 starts with full ammo (3 left became 36), so changing rooms refills ammo and repairs weapons.
- A destroyed shield generator stays destroyed, because it is one shared instance.
- Back in room 1 the tank fires room 2's launcher, but the HUD listens to the old one. It showed 36 while 19 were left.

Fix: create hardpoints and equipment per instantiation, and carry the tank across rooms.

### C3. Shots fired at close range pass through the target (high, confirmed: reproduced)
`src/scenes/ColliderCollection.ts:51-54`

Projectiles use `collider`. For colliders, Phaser ignores an overlap deeper than one step of movement plus 4 px (`GetOverlapX.js`), so a projectile that starts inside a body never hits. Measured: with the enemy 20, 35 or 45 px away, 0 of 10 shots hit. This situation is common because tanks do not block each other (C6) and enemies close in (C4).

Fix: use `physics.add.overlap` for projectiles against entities. Fix C7 in the same change, otherwise every shot is scaled down by its own shooter.

### C4. Enemies drive towards the player when they want to back off (high, confirmed: reproduced)
`src/ai/DefaultEnemyAi.ts:66`

The angle is multiplied by -1, which mirrors it instead of reversing it. At about 190 px (they want 300), an enemy to the left or right of the player came within 75 to 86 px in half a second. Above and below it works by coincidence.

Fix: add 180 degrees. Then check walls: enemies have no collider with the environment (`ColliderCollection.ts:80` is commented out), so a correct retreat can push them into walls.

### C5. Projectiles that hit in the same step can be lost (high, confirmed: reproduced)
`src/scenes/GameplayScene.ts:548-564`, `src/entities/Projectile.ts:142-146`

`hit()` destroys the projectile inside the collision callback. That removes it from the group array Phaser is iterating (`World.js:2420-2425`), so the next projectile is skipped for a step. It is then too deep to count (see C3). Measured with the Wasp's Multi Laser (three parallel shots) at -35 degrees: 6 of 9 hits. The other five angles tested gave 9 of 9.

Fix: `overlap` as in C3 also solves this. The same test gave 9 of 9 at all angles.

### C6. Tanks do not block each other (medium, confirmed: reproduced)
`src/entities/PhysicalEntity.ts:128`, `src/scenes/ColliderCollection.ts:55-57`

Both bodies are immovable, so Phaser never separates them. The callback only zeroes the velocity, which the next update sets again. A tank driven at an enemy ended up inside it. Fix: decide which side yields and make it movable, or block movement explicitly.

### C7. Own shots can drop to 33 % damage (medium, confirmed: reproduced)
`src/scenes/GameplayScene.ts:541-546`

The friendly fire factor is applied before `hit()` checks the owner, and it stays on the projectile. When a stationary tank fires at exactly 0, 90, 180 or -90 degrees, the projectile collides with its own shooter first. Reproduced at all four angles; at other angles and in 120 random shots it did not occur. Fix: check owner and team before scaling.

### C8. Every projectile leaves a collider behind (medium, confirmed: reproduced)
`src/scenes/ColliderCollection.ts:128,140`

Each projectile gets its own environment collider that is never removed. After 1000 shots there were 1010 colliders and no live projectiles, and the physics step rose from 0.03 to 0.16 ms. The destroyed sprites stay in memory.

Fix: remove the per-projectile colliders. They currently hide the skipping from C5 for walls, so collect hits and destroy the projectiles after the step, or verify wall hits with several projectiles at once.

### C9. The HUD can be below the visible page (medium, confirmed: reproduced)
`src/main.ts:42`, `src/scenes/GameplayScene.ts:248`

`WIDTH_CONTROLS_HEIGHT` ignores the window height. In a 1920 x 950 window, normal for a maximised browser, the canvas is 1080 px high and the HUD starts at 998, so it is off screen until the page is scrolled. This may be part of the reported HUD problem. Fix: `Phaser.Scale.FIT`.

### C10. Homing missiles choose and keep targets wrongly (medium, confirmed: target choice reproduced, rest from code)
`src/providers/LineOfSightProdiver.ts:28-31`, `src/entities/Missile.ts:106-129`, `src/scenes/GameplayScene.ts:493`

- `isVisiblePoint` lacks a `return`, so a target is never considered lost.
- The nearest target is taken from all foes in range, not from the visible ones. As soon as one enemy is visible, the missile turns to a nearer one behind a wall.
- `tileVisiblity` is never cleared, because `map` returns new rows. After the player had moved, 1683 dark tiles still counted as visible. Fixing only the `return` would therefore change little.

Fix all three together and declare the return type `boolean` in the interface.

### C11. Enemies fire without end at the last known position (medium, confirmed: reproduced)
`src/ai/DefaultEnemyAi.ts:51-69,114-117`

`lastPlayerSeenAt` is never cleared and `active` stays true. An enemy that lost the player drove to the last position and fired 9 shots in 5 seconds without line of sight. `activityDistance` is stored but never used. Fix: clear the position on arrival and require line of sight and range to fire.

### Smaller bugs

| ID | Severity | Location | Problem and scenario | Fix | Status |
|---|---|---|---|---|---|
| C12 | medium | `Player.ts:45-46` | Tanks start with 0 shields of 100 or 200: the maximum is set after creation, the current value is not. Possibly unintended. | set current as well, if a full shield is wanted | reproduced |
| C13 | medium | `ClampedValue.ts:45`, `PhysicalEntity.ts:111` | Tanks without a shield (Broadsword, Claymore) compute 0/0 = NaN as alpha. Canvas ignores NaN and draws a full shield. | return 0 when max is 0 | reproduced |
| C14 | medium | `Weapon.ts:129,136` | Bursts continue after death: a tank killed after 4 of 20 shots still fired the other 16. | stop when the owner is inactive | reproduced |
| C15 | medium | `Spawner.ts:66-68`, `GameplayScene.ts:287` | Defense: the base `nextWave` returns an empty list, so its enemies would not be tracked. Spawned enemies get the player's provider, so their homing missiles would target enemies. | return enemies, pass the enemy provider | from code; provider reproduced |
| C16 | medium | `campaign_01_room_006.json` (objectives) | Room 5 leads to room 6 at its left side, but room 6's left exit goes to room 1 and the right exit to room 5. The targets look swapped. | check the map | suspected |
| C17 | low | `Projectile.ts:72-80` | `update` continues after `kill()`. A missile then sets the velocity of a missing body; the empty `catch` in `Missile.ts:95-98` hides the error. | return after `kill()`, remove the `catch` | from code |
| C18 | low | `Enemy.ts:84` | Without players, enemies keep their last velocity and drift during the defeat fade. | set velocity to 0 | reproduced |
| C19 | low | `DefaultEnemyAi.ts:93-94`, `Enemy.ts:27` | Distance uses `p.x` twice, the comparator does not compare, and weapon ranges are sorted as text. Harmless with one player and one weapon. | fix with co-op or new enemies | from code |
| C20 | low | `EnemyTiledObject.ts:40` | `find(p => p === undefined)` always returns `undefined`, so missing map properties are not reported and lead to a later crash. | `mappedProperties.includes(undefined)` | from code |
| C21 | low | `GameplayScene.ts:269` | `ai`, `group` and the heat, shield, hull and structure percentages from the map are read but ignored. All campaign maps use defaults. | apply or remove | from code |
| C22 | low | `GameplayScene.ts:136` | The `resume` listener has no context and would crash if a scene were ever paused and resumed. | bind it, use another name | from code |
| C23 | low | `GameplayScene.ts:317` | The camera follows the body, whose position is its top left corner, so the view is 32 px off. | follow `player` | reproduced |
| C24 | low | `GameplayScene.ts:339-347` | Each time an enemy is hidden, callbacks are added and never removed (5 after 5 changes). | keep one marker per enemy | reproduced |
| C25 | low | `Weapon.ts:227` | Magazine reload uses `setTimeout`, so it ignores game time. Only affects the unused Revolver. | use game time | from code |
| C26 | low | `KeyboardMouseInput.ts:186-205` | `setDigital1` to `4` return their value but nobody stores it, so keys 1 to 4 never register. Unused so far. | assign it | from code |
| C27 | low | `PlayerPlate.ts:87` | `forEach(e => (...) => {...})` creates a function without calling it, so the warning never appears. | remove the outer arrow | from code |
| C28 | low | `TankSelectionScene.ts:131,249` | `return` instead of `continue` blocks later players once one is finished; `inputs.slice()` does nothing. | matters for co-op | from code |

## Performance

Measured in room 3 with 6 enemies and about 40 shots per second. Nothing is urgent.

| ID | Severity | Location | Finding |
|---|---|---|---|
| C29 | low | `GameplayScene.ts:432-436` | 42 wall ray tests per frame, about 1.4 ms. Each one collects all tiles in the bounding box of the line. C1 doubles the share of the AI. For large waves, step along the ray instead. |
| C30 | low | `PlayerPlate.ts:114-158` | Each value change redraws all four bars: about 32 bar redraws per frame. Fixing C1 halves it; redrawing only the changed bar saves most of the rest. |
| C31 | low | `GameplayScene.ts:210-228,486-522` | The field of view runs every 333 ms and took up to 4.9 ms in one frame. Player heights are recomputed for every tile. Compute them once per run. |
| C32 | low | `Missile.ts:69,85`, `Tank.ts:61,108`, `PhysicalEntity.ts:196` | Console output in the game loop, including one line per inactive missile per frame. Logged objects also stay in memory while developer tools are open. |

## Type safety, tooling and tests

| ID | Severity | Finding | Suggestion |
|---|---|---|---|
| C33 | medium | `noImplicitAny: false` hid the missing `return` in C10. Navmesh, collision callbacks and all template values are `any`. | enable it step by step, interfaces in `src/providers/` first |
| C34 | medium | Only damage is tested. `Tank`, `StatusChanges`, `ClampedValue` and the AI angle are testable without a browser. | add checks with the fixes for C2, C4 and C13 |
| C35 | medium | `helpers/DiContainer.ts` (work in progress, not imported): the providers need callbacks, but the container creates them with `undefined` and reports no error. The first call of `all()` or `seesPoint()` then fails. | bind with `toConstantValue` or `toDynamicValue` per scene; A9 recommends dropping it |
| C36 | low | `tests/damage.check.js` relies on `require.extensions` and `Module._load`, which are deprecated or internal. | acceptable for one file; reconsider when adding more |
| C37 | low | `npm run lint` covers only `src`. Linting `tests` and `vite.config.mjs` gives 20 errors, since Node globals are not configured. | configure Node globals and include both |
| C38 | low | `docs/` still holds the build from 2021. Every build copies all of `public/` (22 MB), including unused assets. | rebuild when releasing |
| C39 | low | The package is still named `phaser3-parcel-template`; the readme asks for Node 22.13 but `engines` is missing; `.DS_Store` is not ignored. | tidy up |

## Dead code

`StatsScene.ts` (does not compile), `StateBasedEnemyAi.ts`, `ColliderProvider.ts` and `types/globals.d.ts` (both empty), `CooldownBar.ts`, `Engine.ts` with `templates/Engines.ts`, `GameplayScene.createCollisionCollection`, `Tank.heatDissipation`, `hardPointTypeOrBetter`.

Settings without effect: `isInvulnerable`, `isMassive`, `ignoresShields`, `ignoresHull`, `turretAngularSpeed` (the turret turns instantly). Hardpoint size and type are not checked, and the prefits already break them: the autocannons need `WithAmmoBox` but sit on `WithoutExtras`.

## Today's changes

- **Damage** (`DamageType.ts`, `PhysicalEntity.ts`): correct. The remainder now moves from layer to layer, and the check covers it.
- **Vite, TypeScript, ESLint**: no regressions found. `useDefineForClassFields: false` is required and correctly set. Removing the fixed base URL is right. Remaining points: C37, C39.
- **Campaign start and camera**: works. All campaign maps are 1920 x 1024 and keep the fixed camera. The defense map (3200 x 1792) has no HUD, as the code comment says (A4). C9 can still hide the HUD in the campaign.

## Suggested order

1. C3, C5, C7 and C8 together: they touch the same colliders.
2. C1 with a decision on the rates, then C4 and C6.
3. C2, then C9 to C15.
