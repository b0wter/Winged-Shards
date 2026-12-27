import Phaser from 'phaser'
import PhysicalEntity from './PhysicalEntity'
import { Damage, angleFactor, glancesOff } from '~/rules/damage'
import { Flight, Stage, fly, hasEnded, stageAt } from '~/rules/flight'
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
    private _flight: Flight
    private _target?: PhysicalEntity

    constructor(scene: Phaser.Scene, private readonly _template: ProjectileTemplate, private readonly _launch: Launch)
    {
        super(scene, _launch.position.x, _launch.position.y, _template.spriteKey)
        scene.add.existing(this)
        scene.physics.add.existing(this)
        _launch.colliderFunc(this)
        this.setImmovable(true)
        this.setCollideWorldBounds(false)
        this.body!.setSize(_template.size.x, _template.size.y)
        this._flight = { speed: _template.velocity, direction: _launch.direction, age: 0, way: 0 }
        this.follow(this._flight)
    }

    /**
     * Has to run after every step of the physics, once the hits on the way that it has covered are decided.
     */
    public step(seconds: number)
    {
        const { stages, homing, range } = this._template
        const place = placeOf(this)
        const isTurning = stageAt(stages, this._flight.age + seconds)?.turnRate !== undefined
        const towards = homing && isTurning ? this.directionToTarget(place, homing) : undefined
        this._flight = fly(this._flight, stages, towards, seconds)
        if(hasEnded(this._flight, Phaser.Math.Distance.BetweenPoints(place, this._launch.position), range))
            this.kill()
        else
            this.follow(this._flight)
    }

    private follow({ speed, direction, age }: Flight)
    {
        const radians = direction * Phaser.Math.DEG_TO_RAD
        this.setVelocity(speed * Math.cos(radians), speed * Math.sin(radians))
        this.setAngle(direction + this._template.innerRotationSpeed * age)
    }

    private directionToTarget(place: Phaser.Math.Vector2, homing: Homing) : number | undefined
    {
        if(!this.keepsTarget())
            this._target = this.findTarget(place, homing)
        return this._target && Phaser.Math.Angle.BetweenPoints(place, placeOf(this._target)) * Phaser.Math.RAD_TO_DEG
    }

    /**
     * It is enough that the team sees the target.
     */
    private keepsTarget() : boolean
    {
        return this._target?.active === true && this._launch.providers.los.isVisiblePoint(placeOf(this._target))
    }

    private findTarget(place: Phaser.Math.Vector2, { acquisitionRange }: Homing) : PhysicalEntity | undefined
    {
        const { foes, los } = this._launch.providers
        const distanceTo = (e: PhysicalEntity) => Phaser.Math.Distance.BetweenPoints(place, placeOf(e))
        return foes.all()
            .filter(e => distanceTo(e) <= acquisitionRange && los.seesPoint(placeOf(e), place))
            .sort((a, b) => distanceTo(a) - distanceTo(b))[0]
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
        if(this._template.explodes && this.visible)
            ParticleHelpers.explosionRegular(this.scene, this.x, this.y)
        this.destroy()
    }
}

/**
 * The position of the picture follows the body only after the last step of a frame.
 */
function placeOf({ body }: Projectile | PhysicalEntity) : Phaser.Math.Vector2
{
    const { position, width, height } = body as Phaser.Physics.Arcade.Body
    return new Phaser.Math.Vector2(position.x + width / 2, position.y + height / 2)
}

export interface Homing
{
    /** How far away a target can be when it is chosen. */
    readonly acquisitionRange: number
}

export abstract class ProjectileTemplate
{
    public abstract spriteKey: string
    /**
     * At the launch.
     */
    public abstract velocity: number
    /**
     * How the flight goes on after the launch. Without any it is straight.
     */
    public stages: readonly Stage[] = []
    /**
     * Without it, it never has a target.
     */
    public homing?: Homing
    public explodes = false
    public abstract damage: Damage
    public abstract friendlyFire: boolean
    public abstract ignoresShields: boolean
    public abstract ignoresHull: boolean
    public abstract range: number
    public abstract pierces: boolean
    public abstract pierceHitsContinuously: boolean
    /**
     * Only the picture spins, in degrees per second.
     */
    public abstract innerRotationSpeed: number
    public abstract size: Phaser.Math.Vector2

    public instantiate(scene: Phaser.Scene, launch: Launch) : Projectile
    {
        return new Projectile(scene, this, launch)
    }
}
