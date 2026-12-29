import Phaser from 'phaser';
import BaseScene from './BaseScene';
import { PlayerEntity, PlayerState, TeamKey } from '~/entities/Player';
import { Enemy } from '~/entities/Enemy';
import { PlayerInput } from '~/rules/input';
import { ColliderCollection } from './ColliderCollection';
import * as Weapons from '~/entities/templates/Weapons';
import { Teams } from '~/entities/Teams';
import KeyboardMouseInput from '~/input/KeyboardMouseInput';
import Gamepads, { GamepadsKey } from '~/input/Gamepads';
import TouchControls, { TouchControlsKey } from '~/input/TouchControls';
import TilemapDefinition from './TilemapDefinition';
import EnemyTiledObject from '~/utilities/EnemyTiledObject';
import { MediumTankTemplate, LightHoverTankTemplate, HoverScoutTemplate, SupportHoverTankTemplate, MediumTank } from '~/entities/templates/Tanks';
import { SmallShieldGenerator } from '~/entities/templates/ShieldGenerators';
import { Navigation } from '~/utilities/Navigation';
import PhysicalEntity from '~/entities/PhysicalEntity';
import { EnemyTemplates, EnemyTemplate } from '~/entities/templates/Enemies';
import { WeaponTemplate } from '~/entities/Weapon';
import { Equipment } from '~/entities/Equipment';
import { DefeatScene } from './DefeatScene';
import { EnemyMarker } from '~/entities/EnemyMarker';
import { ScenePlayerProvider, SceneEnemyProvider, IEnemyProvider, IPlayerProvider, PlayerProviderCollection, EnemyProviderCollection, IProviderCollection } from '~/providers/EntityProvider';
import { IInputProvider, SceneInputProvider } from '~/providers/InputProvider';
import InitialPosition from '~/utilities/InitialPosition';
import RoomVisibility from './RoomVisibility'
import RoomExits from './RoomExits'
import RoomShots from './RoomShots'
import { DummySpawner, Spawner } from '~/entities/Spawner';

export default abstract class GameplayScene extends BaseScene
{
    private static readonly PlayerSpawnTag = "spawn_player"
    private static readonly EnemySpawnTag = "spawn_enemy"
    private static readonly EnemySpawnerTag = "enemy_spawner"
    private static readonly EntitiesTag = "entities"
    /**
     * Enlargement on a phone (F-05 R8).
     */
    private static readonly TouchZoom = 1.5

    /**
     * Contains all active PlayerEntity instances.
     * This collection is irrelevant for collision detection.
     */
    protected players: PlayerEntity[] = []
    /**
     * Contains all active Enemy instances.
     * This collection is irrelevant for collision detection.
     */
    protected enemies: Enemy[] = []
    protected spawners: Spawner[] = []
    /**
     * The input device of player number 0. Undefined if this player was destroyed before the room was entered.
     */
    private keyboardMouse?: KeyboardMouseInput
    /**
     * Handles all collision interaction.
     */
    protected colliders!: ColliderCollection
    /**
     * The complete tilemap. Contains all layers (inclusing object layers).
     */
    protected map!: Phaser.Tilemaps.Tilemap
    /**
     * Main layer of this level's tilemap.
     */
    protected readonly layers: Phaser.Tilemaps.TilemapLayer[] = []

    /**
     * Tilemap layer used for collisions with the map itself.
     */
    protected collisionLayer!: Phaser.Tilemaps.TilemapLayer

    /**
     * Name of this map's ressource key.
     */
    protected abstract get mapName()

    /**
     * Contains the definitions of all tilesets required to render this map.
     */
    protected abstract get tilemapDefinitions() : TilemapDefinition[]

    /**
     * Single tilemap definition for the collision layer.
     */
    protected abstract get collisionTilemapDefinition()

    /**
     * Single tilemap definition for the heights layer.
     */
    protected abstract get heightTilemapDefition()

    protected navmeshLayer!: Phaser.Tilemaps.ObjectLayer

    private exits!: RoomExits

    private finishedInitialization = false

    public navigation!: Navigation

    private playerProvider : IPlayerProvider = new ScenePlayerProvider(() => this.players)
    private enemyProvider : IEnemyProvider = new SceneEnemyProvider(() => this.enemies)
    private visibility!: RoomVisibility
    private playerProviderCollection! : IProviderCollection
    private enemyProviderCollection! : IProviderCollection

    constructor(name: string)
    {
        super(name)
    }
    
    create()
    {
        if(this.finishedInitialization === false)
        {
            console.log("Initializing a scene.")
            this.events.on(Phaser.Scenes.Events.WAKE, this.resume, this)
            this.events.on("pause", () => console.log("paused"))
            this.map = this.createMap(this.mapName)
            this.collisionLayer = this.createCollisionTilemapLayer(this.map, this.collisionTilemapDefinition)!
            this.colliders = new ColliderCollection(this, this.collisionLayer)
            const walls = {
                tileSize: this.collisionLayer.tilemap.tileWidth,
                isWall: (column: number, row: number) => this.collisionLayer.getTileAt(column, row) !== null
            }
            const shots = new RoomShots(() => this.colliders.allProjectiles, this.playerProvider, this.enemyProvider, walls)
            const heights = this.createHeightTilemapLayer(this.map, this.heightTilemapDefition)
            this.exits = new RoomExits(this, this.map)
            this.navmeshLayer = this.map.getObjectLayer("navmesh")!
            this.navigation = new Navigation(this.navmeshLayer, 16)
            this.tilemapDefinitions.forEach(def => this.layers.push(this.createTilemapLayer(this.map, def)!))
            this.visibility = new RoomVisibility(this.playerProvider, this.layers.find(l => l.layer.name === "terrain")!, this.collisionLayer, heights)
            this.playerProviderCollection = new PlayerProviderCollection(this.playerProvider, this.enemyProvider, this.visibility)
            this.enemyProviderCollection = new EnemyProviderCollection(this.playerProvider, this.enemyProvider, this.visibility)
            this.createEntities(this.map.objects)
            this.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, (seconds: number) => {
                shots.step(seconds)
                this.players.forEach(p => p.step(seconds))
                this.enemies.forEach(e => e.step(seconds))
            })

            console.log(`map size (in pixels): ${this.map.widthInPixels}, ${this.map.heightInPixels}`)
            //this.cameras.main.setBounds(0, 0, this.map.widthInPixels, this.map.heightInPixels)
            if(this.touch.isActive)
                this.cameras.main.setZoom(GameplayScene.TouchZoom)
            else if(this.isMapLargerThanScreen) {
                this.cameras.main.setZoom(1.25)
                this.cameras.main.centerOn(this.map.widthInPixels / 2, this.map.heightInPixels / 2)
            }
        }
        this.finishedInitialization = true
    }

    /**
     * Runs on every return to this room, but not on the first visit.
     */
    private resume()
    {
        console.log("Resuming a previous scene.")
        this.keyboardMouse?.activate()
        this.exits.enterRoom()
        // A copy, because destroyed players leave the list.
        this.players.slice().forEach(p => p.enterRoom())
        this.enemies.forEach(e => e.forgetMovement())
    }

    /**
     * In pixels.
     */
    public get roomSize() { return { width: this.map.widthInPixels, height: this.map.heightInPixels } }

    private get isMapLargerThanScreen()
    {
        return this.map.widthInPixels > this.scale.width || this.map.heightInPixels > this.scale.height
    }

    protected createEntities(layers: Phaser.Tilemaps.ObjectLayer[])
    {
        const playerSpawn = GameplayScene.PlayerSpawnTag
        const enemySpawn = GameplayScene.EnemySpawnTag
        const enemySpawner = GameplayScene.EnemySpawnerTag
        const layer = layers.find(x => x.name === GameplayScene.EntitiesTag)
        let startPoints = 0
        // Every start point belongs to a player number, also if this player is missing.
        const startPlayer = (x: number, y: number) => {
            const playerNumber = startPoints++
            if(this.team[playerNumber]?.isDestroyed === false)
                this.players.push(this.createPlayer(x, y, 0, playerNumber))
        }
        layer?.objects.forEach(x => { 
            if(x.type === playerSpawn) { 
                startPlayer(x.x!, x.y!)
            }
            else if(x.type === enemySpawn) {
                const properties = EnemyTiledObject.fromTileObject(x)
                this.createEnemy(x.x, x.y, properties!.angle, EnemyTemplates[properties!.template])
            }
            else
            {
                const playerSpawnProperty = x.properties.find(p => p.value === playerSpawn)
                const enemySpawnProperty = x.properties.find(p => p.value === enemySpawn)
                const spawner = x.properties.find(p => p.value === enemySpawner)

                if(playerSpawnProperty) {
                    startPlayer(x.x!, x.y!)
                } else if(enemySpawnProperty) {
                    const properties = EnemyTiledObject.fromTileObject(x)
                    this.createEnemy(x.x, x.y, properties!.angle, EnemyTemplates[properties!.template])
                } else if(spawner) {
                    this.spawners.push(new DummySpawner(this, new InitialPosition(x.x, x.y, 0, 0), this.colliders.addEntityFunc, this.colliders.addProjectileFunc, this.playerProviderCollection));
                }
            }
        })
    }

    private get touch() { return this.registry.get(TouchControlsKey) as TouchControls }

    private get team() { return this.registry.get(TeamKey) as PlayerState[] }

    /**
     * Undefined for a player without an input device.
     */
    private inputOf({ playerNumber, angle }: PlayerEntity) : PlayerInput | undefined
    {
        if(playerNumber === 0)
            return this.touch.isActive ? this.touch.request(angle) : this.keyboardMouse?.request()
        return (this.registry.get(GamepadsKey) as Gamepads).inputOf(playerNumber)
    }

    private createPlayer(x, y, angle: number, index: number)
    {
        const player: PlayerEntity = new PlayerEntity(this, new InitialPosition(x, y, angle, 0), this.team[index], this.colliders.addEntityFunc, this.colliders.addPlayerProjectileFunc, index, new SceneInputProvider(() => this.inputOf(player), index === 0 && !this.touch.isActive), this.playerProviderCollection)

        if(index === 0) {
            this.keyboardMouse = new KeyboardMouseInput(this, player)
            if(this.touch.isActive)
                this.cameras.main.startFollow(player)
            else if(this.isMapLargerThanScreen)
                this.cameras.main.startFollow(player.body!)
        }

        player.addKilledCallback(this.onPlayerKilled.bind(this))
        return player
    }

    private createEnemy(x, y, angle, template: EnemyTemplate)
    {
        const enemy = template.instatiate(this, new InitialPosition(x, y, angle, 0), this.colliders.addEntityFunc, this.colliders.addProjectileFunc, this.enemyProviderCollection)
        this.attachEnemy(enemy);
    }

    /**
     * Adds all the necessary callbacks to an instantiated enemy so its lifecycle can be managed by this scene
     */
    private attachEnemy(enemy: Enemy)
    {
        enemy.addKilledCallback(x => this.removeEnemy(x as Enemy))
        enemy.addVisibilityChangedCallback((e, isVisible) => {
            if(!isVisible) {
                //TODO: should one remove the callback?
                const marker = new EnemyMarker(this, e.x, e.y, e)
                e.addKilledCallback(_ => marker.destroy(true))
                e.addVisibilityChangedCallback(_ => marker.destroy(true))
                this.add.existing(marker)
            }
        })
        this.enemies.push(enemy)
    }

    private removeEnemy(e: Enemy)
    {
        if(e === undefined) return
        this.enemies.forEach( (item, index) => {
            if(item === e) this.enemies.splice(index,1);
        }); 
        e.destroy()
    }

    update(t: number, dt: number)
    {
        for(let i = 0; i < this.players.length; i++)
            this.players[i].update(t, dt)

        const touchPlayer = this.players.find(p => p.playerNumber === 0)
        this.touch.follow(touchPlayer?.angle ?? 0, touchPlayer?.triggers ?? [], touchPlayer?.barrier?.isUp)

        this.enemies.forEach(x => x.update(t, dt))

        if(this.enemies.length === 0) {
            const spawnedEnemies = this.spawners.flatMap(x => x.nextWave())
            spawnedEnemies.forEach(x => this.attachEnemy(x));
        }

        this.visibility.update(t, this.enemies, this.colliders.allProjectiles)

        this.sceneSpecificUpdate(t, dt)

        // At the end of the frame, because it drops the timers of everything that has been fired.
        // A tank without an input device could never get to the exit.
        const target = this.exits.update(this.players.filter(p => p.hasInput), dt)
        if(target !== undefined)
            this.switchScene(target)
    }

    protected switchScene(sceneName)
    {
        console.log(`Changing room to '${sceneName}'.`)
        // What weapons still had to fire is lost (F-02 R20). The first call leaves out timers that were added in this frame.
        this.time.removeAllEvents()
        this.time.clearPendingEvents()
        // Shots in the air would wait here and hit the team when it returns. Not killed, because missiles would explode.
        this.colliders.allProjectiles.forEach(shot => shot.destroy())
        this.keyboardMouse?.deactivate()
        this.scene.switch(sceneName)
    }

    private onPlayerKilled(p: PhysicalEntity)
    {
        const player = p as PlayerEntity
        this.players.forEach( (item, index) => {
            if(item === player) this.players.splice(index,1);
        });
        if(this.team.every(state => state.isDestroyed))
        {
            this.cameras.main.fadeOut(2500, 0, 0, 0, (_, progress) => { if(progress >= 0.9999) { 
                this.scene.stop()
                this.scene.start(DefeatScene.SceneName)
            }})
        }
    }

    protected abstract sceneSpecificUpdate(t: number, dt: number)
}