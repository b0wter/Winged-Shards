import Phaser from 'phaser'
import { PlayerEntity } from '~/entities/Player'
import { Projectile } from '~/entities/Projectile'
import PhysicalEntity from '~/entities/PhysicalEntity'
import { Teams } from '~/entities/Teams'

export type AddPlayerProjectileFunc = (_: Projectile) => void
export type AddEnemyProjectileFunc = (_: Projectile) => void
export type AddEntityFunc = (_: PhysicalEntity, __: Teams) => void
export type AddProjectileFunc = (_: Projectile) => void

export class ColliderCollection
{
    public get allProjectiles()
    {
        return [ ...this.playerProjectiles.getChildren(), ...this.enemyProjectiles.getChildren() ] as Projectile[]
    }

    protected playerProjectiles!: Phaser.Physics.Arcade.Group
    protected enemyProjectiles!: Phaser.Physics.Arcade.Group
    protected readonly environment : Phaser.Tilemaps.TilemapLayer

    private _scene: Phaser.Scene

    constructor(scene: Phaser.Scene, environment: Phaser.Tilemaps.TilemapLayer)
    {
        this._scene = scene
        this.environment = environment
        this.createGroups(scene)
        this.addWallColliders()
    }

    private createGroups(scene: Phaser.Scene)
    {
        // Players and enemies are updated by the scene, projectiles by their group.
        this.playerProjectiles = scene.physics.add.group({ classType: Projectile, runChildUpdate: true, collideWorldBounds: false})
        this.enemyProjectiles = scene.physics.add.group({ classType: Projectile, runChildUpdate: true, collideWorldBounds: false})
    }

    private addWallColliders()
    {
        this._scene.physics.add.collider(this.playerProjectiles, this.environment, (a, _) => { this.playerProjectiles.remove(a as Projectile); (a as Projectile).kill()})
        this._scene.physics.add.collider(this.enemyProjectiles, this.environment, (a, _) => { this.enemyProjectiles.remove(a as Projectile); (a as Projectile).kill()})
    }

    public addPlayer(player: PlayerEntity)
    {
        const walls = this._scene.physics.add.collider(player, this.environment)
        player.addKilledCallback(() => walls.destroy())
    }

    public addEntity(p: PhysicalEntity, t: Teams)
    {
        switch(t)
        {
            case Teams.Players:
                this.addPlayer(p as PlayerEntity)
                break
            case Teams.Enemies:
                // Walls do not stop enemies.
                break
            case Teams.Allies:
                console.warn("addProjectile is not defined for allies")
                break
            case Teams.Neutral:
                console.warn("addProjectile is not defined for neutrals")
                break
            case Teams.World:
                console.warn("addProjectile is not defined for world")
                break
            default:
                console.warn("addEntity called with a team that is not implemented!", t)
                break
        }
    }

    public get addEntityFunc() : AddEntityFunc
    {
        return this.addEntity.bind(this)
    }

    public addPlayerProjectile(projectile: Projectile)
    {
        this.playerProjectiles.add(projectile)
        //TODO: add kill callback
    }

    public get addPlayerProjectileFunc() : AddPlayerProjectileFunc
    {
        return this.addPlayerProjectile.bind(this)
    }

    public addEnemyProjectile(projectile: Projectile)
    {
        this.enemyProjectiles.add(projectile)
        //TODO: add kill callback
    }

    public get addEnemyProjectileFunc() : AddEnemyProjectileFunc
    {
        return this.addEnemyProjectile.bind(this)
    }

    public addProjectile(projectile: Projectile)
    {
        switch(projectile.team)
        {
            case Teams.Players:
                this.addPlayerProjectile(projectile)
                break
            case Teams.Enemies:
                this.addEnemyProjectile(projectile)
                break
            case Teams.Allies:
                console.warn("addProjectile is not defined for allies")
                break
            case Teams.Neutral:
                console.warn("addProjectile is not defined for neutrals")
                break
            case Teams.World:
                console.warn("addProjectile is not defined for world")
                break
            default:
                console.warn("addEntity called with a team that is not implemented!", projectile.team)
                break
        }
    }

    public get addProjectileFunc() : AddProjectileFunc
    {
        return this.addProjectile.bind(this)
    }
}