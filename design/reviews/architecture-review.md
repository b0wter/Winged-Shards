# Architecture review: Winged Shards

- Date: 2026-12-26
- Scope: the working tree on `master` including uncommitted changes: all of `src/`, the campaign and defense map JSON, `tests/`, and the Phaser sources where a claim depends on engine behaviour
- Method: reading only. The game, the tests and the build were not run. Code-level bugs, performance and tooling are covered by `code-review.md`; bugs appear here only when the structure causes them.

## Verdict

The base is sound and does not need a rewrite. Content templates, the equipment model and the provider interfaces are good boundaries. The problems are about **ownership**: nobody owns the state of a run, two mechanisms own the entity update, and the HUD belongs to a room's world. These cause faults in the campaign today and block defense mode.

Fix ownership first (A1 to A4), then build defense mode on a small wave module (A5). Drop the Inversify container (A9). Splitting `GameplayScene` is worthwhile, but only one part (visibility) is worth extracting for its own sake.

## Findings

### A1. No owner for run state; rooms write into shared tank templates (high)

**Evidence**
- `TankTemplate.instantiate()` passes its own `hardpoints` array to every `Tank` (`src/entities/Tank.ts:177-180`). The templates are module-level singletons (`src/entities/templates/Tanks.ts:28,51,73,96,121,144`).
- Each room creates its own player and assigns new weapons to those hardpoints (`src/scenes/GameplayScene.ts:298-306`).
- Passive equipment is one shared instance per prefit (`src/entities/templates/PrefitTanks.ts:43-46,91`).
- `PlayerState` carries only shield, hull, structure and heat. A TODO says equipment is missing (`src/entities/Player.ts:175-189`).

**Consequence**
- Entering a new room replaces the weapons on the tanks of all earlier rooms. When the player returns, the tank fires the newest room's weapons, but that room's HUD still listens to its original ones (`GameplayScene.ts:320`), so ammo and cooldown displays are wrong.
- Ammo refills and destroyed weapons are repaired in each new room, while destroyed passive equipment stays destroyed.
- Every new tank adds listeners to the shared hardpoints (`Tank.ts:103`).
- A new run without a page reload would inherit the old loadout.

**Change**: create the tank and its values once per run and pass them to the `PlayerEntity` of each room. Templates must create fresh hardpoints and equipment on each instantiation. This replaces `exportState`/`importState`.

```ts
// src/run/RunState.ts, no Phaser import
export interface PlayerRunState {
    readonly tank: Tank              // owns hardpoints, ammo and equipment damage
    readonly shield: ClampedNumber
    readonly hull: ClampedNumber
    readonly structure: ClampedNumber
    readonly heat: ClampedNumber
}

export interface RunState {
    readonly startRoom: string
    readonly players: readonly PlayerRunState[]   // the index is the stable player id
}
```

Owner: `TankSelectionScene` creates it and stores it in the registry (which already carries the prefit, `TankSelectionScene.ts:189`). Rooms read it. The defeat flow discards it.

### A2. Players and enemies are updated twice per frame (high)

**Evidence**
- `ColliderCollection` creates the player and enemy groups with `runChildUpdate: true` (`src/scenes/ColliderCollection.ts:41,43`). Phaser then calls `update` on each active child (`node_modules/phaser/src/gameobjects/group/Group.js:554-573`) and registers the group for updates (`node_modules/phaser/src/physics/arcade/Factory.js:251`).
- `GameplayScene.update` also updates both lists itself (`src/scenes/GameplayScene.ts:363-366`).

**Consequence**: everything scaled by `dt` runs at double speed: hull turning (`Player.ts:137-139`), shield recharge and heat (`Player.ts:91-95`), enemy turning and cooling (`Enemy.ts:79,95`). The AI also computes twice. The values in the templates are therefore not the values in the game.

**Change**: the scene owns the update of players and enemies, so set `runChildUpdate: false` for those two groups. Projectiles keep it, since only their groups update them. This halves the affected rates, so decide on the balance in the same commit (question 1).

### A3. Rooms cannot be restarted; the page reload hides it (high)

**Evidence**
- `create()` skips all setup once `finishedInitialization` is set (`GameplayScene.ts:133,166`). Phaser reuses the scene instance, so the flag survives stop and start.
- Players, enemies, spawners, inputs, layers and the visibility map are never reset (`GameplayScene.ts:45-68,121`).
- `DefeatScene` reloads the page (`src/scenes/DefeatScene.ts:22`).
- The flag is not needed for room switches: `switch` wakes a sleeping scene without calling `create` (`SceneManager.js:1321-1341`).
- `resume()` is both a method called directly by the previous room (`GameplayScene.ts:422`) and an unbound handler for Phaser's `resume` event (`GameplayScene.ts:136`). Phaser would pass its `Systems` object as the player states (`Systems.js:471`). Nothing in `src` pauses a scene, so this is a trap and not yet a fault.

**Consequence**: "retry", "back to tank selection" and "next defense run" are impossible without a reload. A stopped room that is started again would come up empty.

**Change**: make the lifecycle explicit and remove the flag.

| Phase | Trigger | Responsibility |
|---|---|---|
| `create` | first entry, or start after stop | reset all fields, build map, entities and collaborators |
| `wake` | return to a visited room | activate input, show HUD |
| `sleep` | leaving a room | deactivate input |
| `shutdown` | run ends | dispose of listeners and collaborators |

On defeat, stop all rooms, not only the active one, because visited rooms are asleep.

### A4. The HUD lives in the world of a room (high)

**Evidence**
- Plates are created in the gameplay scene at the fixed position (32, 998) (`GameplayScene.ts:246-254`).
- On maps larger than the screen the camera zooms to 1.25 and follows the player (`GameplayScene.ts:161-164,316-318`). The defense map is 100 x 56 tiles of 32 px, so this applies. The campaign maps are 60 x 32 tiles (1920 x 1024) and keep the fixed camera.
- `PlayerPlate` and its bars subscribe to entity values and equipment but never unsubscribe (`src/interface/PlayerPlate.ts:55-58`, `src/interface/MiniCooldownBar.ts:28-70`).

**Consequence**: no usable HUD in defense mode, and one HUD per room. Setting the scroll factor to 0 is not enough, because the camera zoom would still scale and shift the HUD.

**Change**: one parallel `HudScene`. The interface classes already take a plain `Phaser.Scene` and values, so they move almost unchanged.

```ts
// owned by the HUD; PlayerEntity already satisfies it structurally
export interface HudPlayer {
    readonly shieldValue: ClampedNumber
    readonly hullValue: ClampedNumber
    readonly structureValue: ClampedNumber
    readonly heatValue: ClampedNumber
    readonly indexedEquipment: [number, TriggeredEquipment[]][]
}

export interface HudData { readonly players: readonly HudPlayer[] }

// room, on create and on wake:
this.scene.launch(HudScene.SceneName, { players: this.players })
```

- `launch` on a running scene shuts it down and starts it with the new data (`ScenePlugin.js:481-485`, `SceneManager.js:1225-1232`), so rebinding needs no extra API.
- `PlayerPlate`, `MiniCooldownBar` and `AbilityEquipmentPlate` need a `dispose()` that removes their listeners, called on HUD shutdown. Without it, callbacks would write to destroyed text objects.
- Register `HudScene` after all rooms in `main.ts` so it renders on top, and stop it on defeat.
- Cost: camera fades of a room no longer cover the HUD.

### A5. Defense mode has no rules layer (high for defense, none for the campaign)

**Evidence**
- `Stage` is never used, and `Spawn.count` and `Spawn.delay` are ignored (`src/entities/Spawner.ts:14-17,37-43`).
- `Wave.spawn` discards the created enemies and `Spawner.nextWave` returns an empty list, so the scene would never track them (`Spawner.ts:28-31,64-69`).
- Only `DummySpawner` works. The scene asks every spawner for a wave whenever no enemy is alive, without end (`GameplayScene.ts:368-371`).
- Spawned enemies receive the player's provider collection (`GameplayScene.ts:287`), which reverses friend and foe for them.
- The map defines an `enemy_objective`, the "Driller" (`public/maps/defense_01_room_001.json:615-636`). The code only handles room exits (`GameplayScene.ts:400`).
- `Defense_01_Room_001` is identical in structure to a campaign room, and its `sceneSpecificUpdate` is empty (`src/scenes/defense_01/Defense_01_Room_001.ts:25-28`).

**Consequence**: progress, victory and defeat have no place to live. Extending `Spawner` would mix wave timing, enemy creation and Phaser objects in one class.

**Change**: a plain `WaveDirector` decides *what* spawns *when*; the scene creates and tracks enemies as it already does. The defense room owns the director and calls it from `sceneSpecificUpdate`. No game mode interface is needed yet: the existing hook is enough for two modes.

```ts
// src/defense/WaveDirector.ts, no Phaser import
export interface SpawnDefinition { template: string; count: number; delayMs: number; spawner?: string }
export interface WaveDefinition { spawns: readonly SpawnDefinition[] }
export interface StageDefinition { waves: readonly WaveDefinition[] }
export interface SpawnOrder { template: string; spawner?: string }

export class WaveDirector {
    constructor(stages: readonly StageDefinition[])
    update(dt: number, enemiesAlive: number): readonly SpawnOrder[]   // return a shared empty array when idle
    readonly stage: number
    readonly wave: number
    readonly isCleared: boolean
}
```

`Spawner` shrinks to a named position from the map. `GameplayScene` offers a protected `spawnEnemy(template, position)`, which always passes the enemy provider collection. Remove `Stage`, `Wave`, `Spawn` and `DummySpawner` once the director is in use.

### A6. `GameplayScene` mixes about nine responsibilities (medium)

**Evidence** (565 lines): map setup (140-154), field of view and visibility (197-228, 426-522), HUD placement (246-254), object layer parsing (256-292), player assembly (294-325), enemy lifecycle and markers (327-358), spawning (368-371), objectives and room switching (383-424), defeat (524-537), hit callbacks (541-564). `createCollisionCollection` (230-239) has no caller.

**Consequence**: every feature touches this file, and defense work collides with campaign work.

**Change**: A1, A4 and A5 already move loadout, HUD and waves out. Beyond that, extract only visibility. It is about 130 lines, has its own state, and already has a consumer interface:

```ts
export class RoomVisibility implements ILineOfSightProvider {
    constructor(map: Phaser.Tilemaps.Tilemap, terrain: Phaser.Tilemaps.TilemapLayer,
                collision: Phaser.Tilemaps.TilemapLayer, heights: HeightLayer)
    seesPoint(from: Phaser.Geom.Point, to: Phaser.Geom.Point): boolean
    isVisiblePoint(p: Phaser.Geom.Point): boolean
    update(t: number, players: readonly PlayerEntity[], enemies: readonly Enemy[],
           projectiles: readonly Projectile[]): void
}
```

The room creates it in `create` and drops it on shutdown. `update` runs every frame, and the tile pass keeps its 333 ms interval. `SceneLineOfSightProvider` and its closures become unnecessary. Leave the hit callbacks, objectives and map setup where they are.

### A7. Entities depend on the concrete `GameplayScene` (medium)

**Evidence**
- Eight files under `src/entities` import it: `PhysicalEntity.ts:7`, `Player.ts:11`, `Enemy.ts:9`, `Weapon.ts:9`, `TriggeredEquipment.ts:5`, `AbilityEquipment.ts:2`, `Spawner.ts:8`, `templates/Enemies.ts:2`.
- Only one place uses anything beyond `Phaser.Scene`: enemy navigation (`Enemy.ts:87`).
- Type cycles follow: `GameplayScene` and `Enemy`; `ColliderCollection` and `Player` (`ColliderCollection.ts:2`, `Player.ts:8`); `EntityProvider` and `Enemy` (`EntityProvider.ts:2`, `Enemy.ts:12`); `DefaultEnemyAi` and `Enemy` (`DefaultEnemyAi.ts:4`, `Enemy.ts:6`).

**Consequence**: an entity cannot be used in another scene, such as a test range or tank preview, without a cast. From reading, one direction of each cycle is used only as a type, so this is coupling and not an initialization order problem.

**Change**: use `Phaser.Scene` in all eight files and add the existing `NavigateBetween` function type (`src/ai/EnemyAi.ts:9`) to `IProviderCollection`. Use `import type` where only the type is needed. The remaining type cycles between entities and providers are acceptable.

### A8. Rules are close to engine-free, but not separated (medium)

**Evidence**
- The damage rule is pure arithmetic inside a `Phaser.GameObjects.Container` subclass (`PhysicalEntity.ts:131-192`). Its test has to stub Phaser and build the entity with `Object.create` (`tests/damage.check.js:13-29`).
- Magazine reload runs on `setTimeout` (`Weapon.ts:227-231`), while cooldowns use game time (`TriggeredEquipment.ts:60-61`).
- Weapons also use `setTimeout` in constructors to wait for subclass fields (`Weapon.ts:159,194`). For the same reason the project depends on `useDefineForClassFields: false` (`tsconfig.json:10-11`).

**Consequence**: reloads ignore pause and sleep and cannot be tested with a simulated clock. New rules will be written inside entities, because there is no other place for them.

**Change**
- Move the damage calculation to a pure function next to `DamageType.ts`; `takeDamage` applies the result and handles the kill.
- Drive reload from `internalUpdate(t, dt)`, which already tracks the start time (`Weapon.ts:200-208`).
- Do not separate every entity into model and view. `Tank`, `Equipment`, `StatusChanges` and `ClampedNumber` already hold no scene.

### A9. Drop the Inversify container (medium, cheap)

**Evidence**
- Nothing imports `src/helpers/DiContainer.ts`.
- It binds classes with `.to(Class)` (`DiContainer.ts:10-14`), but their constructors take scene closures (`EntityProvider.ts:72`, `InputProvider.ts:12`, `LineOfSightProdiver.ts:11-12`) and no class is marked `@injectable`. The bindings cannot be resolved as written.
- The container is global, while providers belong to one room, and up to eight room instances exist side by side.

**Consequence**: finishing it would require a child container per room, decorators and factory bindings to replace about five lines of explicit construction (`GameplayScene.ts:117-120,138-139`).

**Change**: keep constructor injection with the scene as composition root. Remove `DiContainer.ts`, `Types.ts`, `inversify`, `reflect-metadata` and the two decorator options in `tsconfig.json`. The two source files are uncommitted user work, so this needs the user's approval (question 5).

**What would change this advice**: many services with a lifetime longer than a room and several interchangeable implementations.

### A10. Mode, start room and player count are hard-wired (medium)

**Evidence**
- Tank selection imports and starts the first campaign room (`TankSelectionScene.ts:9,195`).
- `numberOfPlayers` is a private default of 1 in each scene instance and is not shared (`BaseScene.ts:12-14`).
- Tank selection creates gamepad inputs for further players (`TankSelectionScene.ts:247-257`), but rooms only create a keyboard input for player 0 (`GameplayScene.ts:156`).
- Player state is matched by position in a list from which killed players are removed (`GameplayScene.ts:183-184,527-529`).

**Consequence**: switching modes needs a code change, and local multiplayer would lose input and mix up player states after a death.

**Change**: `RunState` from A1 solves all four: it holds the start room, the players and their stable index. The mode choice then only sets `startRoom`. The nearly identical room classes are harmless; merge them into a table of definitions only when more rooms are added.

### A11. The enemy AI cannot be chosen, and map settings are ignored (low)

**Evidence**: `Enemy` creates `DefaultEnemyAi` itself (`Enemy.ts:27`). Maps specify `ai` and the starting percentages, and `EnemyTiledObject` reads them (`src/utilities/EnemyTiledObject.ts:11-14`), but the scene uses only angle and template (`GameplayScene.ts:268-269,284-285`). `StateBasedEnemyAi` returns a constant result and is not used (`src/ai/StateBasedEnemyAi.ts:10-16`).

**Consequence**: editing these values in Tiled has no effect. Defense mode will need this, because `DefaultEnemyAi` only targets players and cannot attack the driller.

**Change**: let `EnemyTemplate` supply the AI and pass it into `Enemy` when the second behaviour is built, not earlier.

### A12. Provider leftovers (low)

**Evidence**: `isVisiblePoint` declares no return type, which hides that the implementation returns nothing (`LineOfSightProdiver.ts:6,28-31`); the check in `Missile.ts:109` can therefore never be true. `ColliderProvider.ts` is empty. `SceneProjectileProvider` is used only by the unused container.

**Change**: declare `: boolean` on the interface (A6 replaces the implementation) and delete the leftovers with A9.

## What is good and should stay

- **Templates separate content from behaviour** (`src/entities/templates/`). New weapons and tanks need no engine code. Only the shared mutable instances in A1 need fixing.
- **`IProviderCollection` with friendlies and foes relative to the owner** (`EntityProvider.ts:19-68`). Homing missiles work for both sides without knowing teams.
- **`Tank`, `HardPoint` and `Equipment` by composition**, free of scene state. This is what makes A1 affordable.
- **The AI returns a decision (`AiResult`) and `Enemy` applies it** (`Enemy.ts:87-101`).
- **`ColliderCollection` holds the collision matrix in one place**, and entities receive only narrow registration functions.
- **Rooms are driven by Tiled object layers**, including room exits.
- **HUD widgets depend on values and equipment, not on the gameplay scene.**

## Roadmap

Each step can be committed by itself and leaves the campaign playable.

1. **Clean up**: remove the container and leftovers after approval (A9, A12), and fix the `isVisiblePoint` return type.
2. **One update owner** (A2), with the balance decision.
3. **Fresh hardpoints and equipment per tank** (first half of A1). Check: visit room 2, return to room 1, compare the HUD with the weapon fired. Ammo is still separate per room at this point.
4. **Loosen entities from `GameplayScene`** (A7). Mechanical, no change in behaviour.
5. **`RunState`** (rest of A1, and A10): the tank is created once, `exportState`/`importState` go away, and tank selection starts `startRoom`.
6. **Explicit scene lifecycle** (A3). Replace the page reload with a return to tank selection.
7. **`HudScene`** (A4). The defense map becomes usable for testing.
8. **Extract `RoomVisibility`** (A6).
9. **Pure damage function and game-time reload** (A8), with tests that need no Phaser stub.
10. **`WaveDirector`** with tests, then wire it into the defense room (A5).
11. **Objective and AI choice for defense** (A11), after questions 3 and 4 are answered.

If defense mode is urgent, do steps 1 to 7 and then 10. Steps 8 and 9 can wait.

Main cost: steps 5 and 6 change how rooms start and hand over, so every room transition and the defeat flow need a manual playthrough.

## Open questions for the user

1. **Balance (A2)**: should the game keep its current feel (double the affected template values) or use the values as written (slower turning, recharge and cooling)?
2. **Ammo and equipment damage (A1)**: should both carry over between rooms? This review assumes yes. If so, should there be a way to repair or resupply?
3. **Defense rules (A5)**: is the driller what the player defends, and does its loss end the run? Does the next wave start on a timer or when the field is clear?
4. **Enemy targets (A11)**: do defense enemies attack the driller, the players, or whichever is closer?
5. **Inversify (A9)**: may the two uncommitted files be deleted, or was there a goal for the container that this review does not see?
6. **Local multiplayer (A10)**: is it still a goal? If not, the player count and gamepad paths can be simplified.
