# Current state and potential: Winged Shards

- Date: 2026-12-26
- Basis: the same working tree and test runs as `code-review.md`. IDs with C refer to that file, IDs with A to `architecture-review.md`.
- Engineering view only. Questions of fun, balance and direction are marked **open** for the user or the game-designer agent.
- Sizes are relative: S (local change), M (several files or a new small module), L (new system or rework).

## Summary

There is a complete core loop: choose a tank, fight, change rooms, lose. The strongest part is the content model: new weapons, tanks and rooms are mostly data. What is missing is everything around a fight: a goal, victory, progression, sound and variety among enemies. Much of what seems missing is prepared, but not connected.

## 1. Inventory

### Systems

| System | State | Evidence |
|---|---|---|
| Tank selection | working, one player | `src/scenes/TankSelectionScene.ts` |
| Movement, turret aiming | working | `src/entities/Player.ts:126-145` |
| Damage in three layers, four damage types | working, tested | `src/entities/PhysicalEntity.ts:131-165`, `DamageType.ts` |
| Heat, shield recharge, ammo | working, rates doubled (C1) | `src/entities/Tank.ts:139-145`, `Weapon.ts:145-176` |
| Random equipment loss on structure damage | working | `src/entities/Player.ts:147-166` |
| Projectiles and spread patterns | working, with lost hits (C3, C5) | `src/entities/Projectile.ts`, `Weapon.ts:84-123` |
| Homing missiles | partial (C10) | `src/entities/Missile.ts` |
| Magazine weapons with reload | present, unused | `src/entities/Weapon.ts:178-268` |
| Abilities | partial: slot, cooldown, heat and HUD work, the effect is empty and uses never decrease | `src/entities/AbilityEquipment.ts:23-31`, `templates/Abilities.ts` |
| Engines | present, unused | `src/entities/Engine.ts` |
| Enemy AI with pathfinding | working, faulty retreat and firing (C4, C11) | `src/ai/DefaultEnemyAi.ts` |
| State-based AI | present, unused | `src/ai/StateBasedEnemyAi.ts` |
| Fog, enemy markers | working | `src/scenes/GameplayScene.ts:444-522`, `EnemyMarker.ts` |
| Height levels | partial: affect only what the player sees | `src/utilities/HeightLayer.ts`, `GameplayScene.ts:210-228` |
| Room changes with visited rooms kept | working, equipment state wrong (C2) | `src/scenes/GameplayScene.ts:383-424` |
| Waves | partial: endless dummy spawner; stages, counts and delays unused | `src/entities/Spawner.ts` |
| Objectives | partial: only room exits; the defense map already has an `enemy_objective` | `src/scenes/GameplayScene.ts:396-414` |
| HUD | working on screen-sized maps (C9, A4) | `src/interface/PlayerPlate.ts` |
| Co-op | partial: up to 3 players prepared, only one input | `src/scenes/BaseScene.ts:12-14`, `GamePadInput.ts` |
| Prices | present, unused | `price` in `src/entities/templates/` |
| Defeat | working, by page reload (A3) | `src/scenes/DefeatScene.ts` |
| Victory, pause, saving, sound | missing | no code found |

### Content

| Type | Used | Present but unused |
|---|---|---|
| Tanks | 6, one of them a test tank with 1000 hull that comes first in the selection | 0 |
| Weapons | 8: test laser, multi laser, laser shotgun, three autocannons, missile launcher, light laser (enemies) | 6: Triple Tap, Fusion Master 2000, Boom (shotgun), Western Feeling (revolver), SML-4H, SML-3D |
| Passive equipment | small shield generator, small heat exchanger | medium and large versions of both |
| Abilities | 1 without effect | 0 |
| Enemies | 1 (light fighter) | none defined, but there are sprites |
| Rooms | 7 campaign, all connected and each with 4 to 7 enemies | defense room 1 (registered, not reachable), `test.json`, `city.tmx` (in progress) |
| Images | about 40 loaded | about 45 ships in several colours and sizes, exhaust and explosion animations, more tiles and projectiles |
| Sounds | none | 210 effects in 21 groups, each as Ogg and Wav |

The licences of the assets were not checked.

## 2. Strengths

- **Content is data.** A weapon combines a projectile, a spread, burst values, heat and ammo in about 15 lines (`templates/Weapons.ts`). Variety is cheap.
- **The equipment model carries more than it is used for.** Hardpoints have size, type, position and firing group. Equipment changes maximum values and rates and can be destroyed. That is most of a loadout system.
- **Damage, heat and shields interact.** The rules are small, free of engine code apart from one base class, and tested.
- **Entities use narrow interfaces** for players, enemies and line of sight (`src/providers/`). A second AI or a missile type needs no scene access.
- **Rooms come from Tiled.** Spawns, exits, collision, heights and navmesh are layers, so a campaign room needs only a map, a class of about 24 lines and two registrations.
- **The tool chain is current** and gives fast feedback.

## 3. Weaknesses

- **Combat results cannot be trusted yet** (C1, C3 to C7). Balancing before these fixes would be wasted.
- **Nothing owns a run** (C2, A1). Loadout, economy and saving all depend on this.
- **Rooms cannot restart** (A3). Retry and repeated defense runs need it.
- **The HUD is tied to screen-sized maps** (A4), which blocks defense mode and larger rooms.
- **No goal.** Rooms can be left without fighting, and there is no end to the campaign.
- **Little variety in opponents:** one enemy with one behaviour.
- **Little protection against regressions** (C33, C34).

## 4. Possibilities

### Cheap now

| Idea | Builds on | Missing or blocking | Size |
|---|---|---|---|
| Use the six unused weapons in prefits | finished classes | a tank slot for each; reload timing (C25); C3 and C5 for multi-shot weapons. Which tank gets what is **open** | S |
| Sound effects | 210 files, clear events (fire, hit, death, room change) | loading, volume, a mute key | S |
| More enemy types | `EnemyTemplate`, ship sprites, `template` in the maps | C4 and C11; sorting of weapon ranges for several weapons (C19). Values are **open** | S |
| More campaign rooms | the seven existing rooms | nothing technical while maps fit 1920 x 1080; larger maps need A4 | S per room |
| Exits that open when a room is cleared, campaign end | objectives layer, enemy list | a condition and a victory screen. Whether players must fight is **open** | S to M |
| Better explosions and exhaust | unused animation frames | loading as sprite sheets or atlas | S |

### Moderate work

| Idea | Builds on | Missing or blocking | Size |
|---|---|---|---|
| Defense mode with waves | map with three spawners and an objective, stage and wave classes, camera follow | HUD (A4), wave control (A5), an objective that can be damaged, victory and defeat, restart (A3), a way to choose the mode, C15. Enemies must also be able to target the objective. | M to L |
| Working abilities | slot, cooldown, icon, HUD | reducing uses, access to the owner (the trigger gets position and scene, not the tank). `isInvulnerable` suggests a shield ability. Which abilities is **open** | S for the base, S each |
| Height as a rule | height layer in all maps, visibility by height | today neither shots, enemy sight nor movement consider height. Heights vary in rooms 3, 4 and 7 only; the others are flat. Rules are **open** | M |
| Smarter enemies | state-based AI draft, group property in the maps, providers | choice of AI per enemy, groups that alert each other | M |
| Local co-op | up to 3 spawns per campaign room, player colours, selection for several players, HUD plates side by side | see below | M |

A test with two players in room 3 created both tanks and both HUD plates without errors. Missing for co-op:
- a real gamepad input (`GamePadInput.ts` returns only zeros) and an input per player in the room;
- one shared player count (now set per scene, A10) and unique tanks or fresh equipment (C2);
- HUD spacing, because the equipment of the first plate runs into the second;
- rules for a dead player at room changes: states are assigned by position in the list;
- C19 and C28.

All players must stand on an exit, which already suits co-op.

### Expensive because of the current state

| Idea | Why | Size |
|---|---|---|
| Loadout and economy | Prices and hardpoints exist, but no owner for equipment, currency, shop, storage or saving. Needs C2 and A1 first and a check of hardpoint compatibility, which the current prefits fail. With those done, a simple loadout screen is M. Economy rules are **open**. | L |
| Saving and continuing | Templates, tanks and equipment have no serialisable form or stable IDs. | M after A1, L now |
| Large open maps with many enemies | Needs A4. Line of sight costs grow with enemies and distance (C29), and every enemy searches its path in each update. | L |
| Online multiplayer | Input, simulation and display run together in Phaser, with real-time timers and random numbers. Not advisable. | far above L |

## 5. Recommendation

1. **Make combat correct** (C1, C3 to C8). Small changes that affect every later decision. Settle the intended rates in the same step (**open**: keep today's feel or the written values).
2. **Let a run own the tank** (C2, A1). This fixes a visible fault and unlocks loadout, saving, co-op and restart.
3. **Add sound, two or three enemy types and the unused weapons.** Best visible gain for the effort, and it shows whether the combat carries the game.
4. **Then choose one direction** (**open**):
   - *Defense mode* if short, repeatable runs are the aim. The map exists, but the HUD, restart and wave control must come first.
   - *Campaign* if exploration is the aim. It needs a goal, an end and more rooms, and is technically the cheaper path.

Co-op fits both and is best added after step 2. An economy should wait until one mode is fun without it.
