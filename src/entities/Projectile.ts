import Phaser, { Physics } from 'phaser'
import PhysicalEntity from './PhysicalEntity'
import { Damage, angleFactor, glancesOff } from '~/rules/damage'
import { Contact } from '~/rules/shots'
import { Teams } from './Teams'
import { AddProjectileFunc } from '~/scenes/ColliderCollection'
import InitialPosition from '~/utilities/InitialPosition'
import { IEnemyProvider, IPlayerProvider, IPhysicalEntityProvider, IProviderCollection, ProviderCollection } from '~/providers/EntityProvider'
import { ILineOfSightProvider } from '~/providers/LineOfSightProdiver'
import { ParticleHelpers } from '~/helpers/Particles'

export class Projectile extends Phaser.Physics.Arcade.Sprite
{
    get damage() { return this._damage.scale(this._scale) }
    get friendlyFire() { return this._friendlyFire }
    get ignoresShields() { return this._ignoresShields }
    get ignoresHull() { return this._ignoresHull }
    get team() { return this._team }
    get range() { return this._range }
    get pierces() { return this._pierces }
    get pierceHitsContinuously() { return this._pierceHitsContinuously }

    private piercedEnemyIds: string[] = []
    private _originX: number
    private _originY: number
    private _velocity: number
    private _maxLifetimeInMs: number
    protected readonly _createdAt: number

    constructor(scene: Phaser.Scene, 
                position: InitialPosition,
                spriteKey: string, 
                protected _team: Teams,
                protected _damage: Damage,
                private _colliderFunc: AddProjectileFunc,
                protected _friendlyFire: boolean,
                protected _ignoresShields: boolean,
                protected _ignoresHull: boolean,
                protected _range: number,
                protected _pierces: boolean,
                protected _pierceHitsContinuously: boolean,
                protected _ownerId: string,
                protected _innerRotationSpeed: number,
                protected _size: Phaser.Math.Vector2,
                protected _providerCollection: IProviderCollection,
                currentTime: number,
                private _scale = 1
                )
    {
        // the super call needs to be the first thing that is done, thus we cannot compute v_x and v_y beforehand.
        super(scene, position.x, position.y, spriteKey)
        scene.add.existing(this)
        scene.physics.add.existing(this)
        this._colliderFunc(this)
        this.setAngle(position.angle)
        this.setImmovable(true)
        this._velocity = position.velocity
        this._maxLifetimeInMs = _range / this._velocity * 1000 * 2 // give some extra leeway; this is mainly to prevent infinitely running projectiles
        const v = position.velocity ?? 0
        const vX = v * Math.cos(this.angle * Phaser.Math.DEG_TO_RAD)
        const vY = v * Math.sin(this.angle * Phaser.Math.DEG_TO_RAD)
        this.setVelocity(vX, vY)
        this.setCollideWorldBounds(false)
        this._originX = position.x
        this._originY = position.y
        if(_size !== Phaser.Math.Vector2.ZERO)
            this.body!.setSize(_size.x, _size.y)
        this._createdAt = currentTime
    }

    public update(t: number, dt: number)
    {
        const distance = Phaser.Math.Distance.Between(this.x, this.y, this._originX, this._originY)
        if(distance >= this._range)
            this.kill()

        if(t - this._createdAt > this._maxLifetimeInMs)
            this.kill()

        this.angle += dt * this._innerRotationSpeed / 1000

        this.internalUpdate(t, dt, this._providerCollection)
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
        const isOwner = this._ownerId === e.name
        const isProtectedFriend = this.team === e.team && this.friendlyFire === false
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
        if(this.pierces === false)
            this.kill()
        else if(this.pierceHitsContinuously === false)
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
    public abstract spriteKey
    public abstract velocity 
    public abstract damage
    public abstract friendlyFire
    public abstract ignoresShields
    public abstract ignoresHull
    public abstract range
    public abstract pierces
    public abstract pierceHitsContinuously
    public abstract innerRotationSpeed
    public abstract size

    public instantiate(scene: Phaser.Scene, x: number, y: number, team: Teams, angle: number, colliderFunc: AddProjectileFunc, ownerId: string, providerCollection: IProviderCollection, currentTime: number)
    {
        return new Projectile(
            scene,
            new InitialPosition(x, y, angle, this.velocity),
            this.spriteKey, 
            team, 
            this.damage, 
            colliderFunc,
            this.friendlyFire, 
            this.ignoresShields, 
            this.ignoresHull,
            this.range,
            this.pierces,
            this.pierceHitsContinuously,
            ownerId,
            this.innerRotationSpeed,
            this.size,
            providerCollection,
            currentTime
            )        
    }
}

