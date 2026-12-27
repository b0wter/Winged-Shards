import Phaser from 'phaser'
import PhysicalEntity from './PhysicalEntity'
import { Damage, angleFactor, glancesOff } from '~/rules/damage'
import { Vector } from '~/rules/movement'
import { Contact } from '~/rules/shots'
import { AddProjectileFunc } from '~/scenes/ColliderCollection'
import { IProviderCollection } from '~/providers/EntityProvider'
import { ParticleHelpers } from '~/helpers/Particles'

/**
 * What a weapon hands over with every projectile. Everything else is a property of the projectile.
 */
export interface Launch
{
    readonly position: Vector
    /** In the room, in degrees. */
    readonly direction: number
    readonly owner: Pick<PhysicalEntity, 'team' | 'name'>
    /** What the side of the owner may see. */
    readonly providers: IProviderCollection
    readonly colliderFunc: AddProjectileFunc
}

export class Projectile extends Phaser.Physics.Arcade.Sprite
{
    get damage() { return this._template.damage }
    get team() { return this._launch.owner.team }

    private piercedEnemyIds: string[] = []
    private _maxLifetimeInMs: number
    protected readonly _createdAt: number

    constructor(scene: Phaser.Scene, protected readonly _template: ProjectileTemplate, protected readonly _launch: Launch)
    {
        super(scene, _launch.position.x, _launch.position.y, _template.spriteKey)
        const { velocity, range, size } = _template
        scene.add.existing(this)
        scene.physics.add.existing(this)
        _launch.colliderFunc(this)
        this.setAngle(_launch.direction)
        this.setImmovable(true)
        this._maxLifetimeInMs = range / velocity * 1000 * 2 // give some extra leeway; this is mainly to prevent infinitely running projectiles
        const vX = velocity * Math.cos(this.angle * Phaser.Math.DEG_TO_RAD)
        const vY = velocity * Math.sin(this.angle * Phaser.Math.DEG_TO_RAD)
        this.setVelocity(vX, vY)
        this.setCollideWorldBounds(false)
        this.body!.setSize(size.x, size.y)
        this._createdAt = scene.time.now
    }

    public update(t: number, dt: number)
    {
        const distance = Phaser.Math.Distance.BetweenPoints(this, this._launch.position)
        if(distance >= this._template.range)
            this.kill()

        if(t - this._createdAt > this._maxLifetimeInMs)
            this.kill()

        this.angle += dt * this._template.innerRotationSpeed / 1000

        this.internalUpdate(t, dt, this._launch.providers)
    }

    public internalUpdate(t: number, dt: number, providerCollection: IProviderCollection)
    {
        // This is here to be overwritten if necessary.
    }

    /**
     * Decides whether touching the given entity counts as a hit.
     * Projectiles fly through their owner, through friends (unless friendly fire is on) and through targets they have already pierced.
     */
    public canHit(e: PhysicalEntity) : boolean
    {
        const isOwner = this._launch.owner.name === e.name
        const isProtectedFriend = this.team === e.team && this._template.friendlyFire === false
        return !isOwner && !isProtectedFriend && !this.piercedEnemyIds.includes(e.name)
    }

    /**
     * Damages the given entity. Only call this for entities that this projectile can hit, see `canHit`.
     * @param e Entity that was hit by this projectile.
     * @param met Where and at which angle the projectile has hit it.
     * @param damageFactor Multiplier for the damage of this hit, in addition to the one for the angle.
     */
    public hit(e: PhysicalEntity, met: Contact, damageFactor = 1)
    {
        const { center } = this.body as Phaser.Physics.Arcade.Body
        // A destroyed target is no longer visible.
        const isVisible = e.visible
        const dealt = e.takeDamage(this.damage.scale(damageFactor * angleFactor(met.angle)), met.side)
        if(isVisible) {
            // One sign per hit: an open side is the more important news.
            if(dealt.dealtStructureDamage)
                ParticleHelpers.structureHit(this.scene, center.x, center.y)
            else if(glancesOff(met.angle))
                ParticleHelpers.spark(this.scene, center.x, center.y, met.along)
        }
        if(this._template.pierces === false)
            this.kill()
        else if(this._template.pierceHitsContinuously === false)
            this.piercedEnemyIds.push(e.name)
    }

    public takeDamage(_)
    {
        // regular projectile cannot take damage
    }

    public kill()
    {
        this.killEffect()
        this.destroy()
    }

    protected killEffect()
    {
        //
    }
}

export abstract class ProjectileTemplate
{
    public abstract spriteKey: string
    /**
     * At the launch.
     */
    public abstract velocity: number
    public abstract damage: Damage
    public abstract friendlyFire: boolean
    public abstract ignoresShields: boolean
    public abstract ignoresHull: boolean
    public abstract range: number
    public abstract pierces: boolean
    public abstract pierceHitsContinuously: boolean
    public abstract innerRotationSpeed: number
    public abstract size: Phaser.Math.Vector2

    public instantiate(scene: Phaser.Scene, launch: Launch) : Projectile
    {
        return new Projectile(scene, this, launch)
    }
}
