import Phaser from 'phaser'
import { Teams } from './Teams'
import ClampedNumber from '~/utilities/ClampedNumber'
import { Guid } from "guid-typescript";
import { AddEntityFunc } from '~/scenes/ColliderCollection'
import GameplayScene from '~/scenes/GameplayScene'
import DamageDealt from './DamageDealt'
import InitialPosition from '~/utilities/InitialPosition'
import { Damage, HitSide, Sides, eachSide, takeHit } from '~/rules/damage'
import { HitArea } from '~/rules/shots'
import { glowOf } from '~/helpers/Glow'
import { Vector, movedCloser, velocityInContact } from '~/rules/movement'

type PhysicalEntityCallbacks = (_: PhysicalEntity) => void

export default abstract class PhysicalEntity extends Phaser.GameObjects.Container
{
    public readonly team: Teams

    private _isInvulnerable = false
    get isInvulnerable() {
        return this._isInvulnerable
    }
    set isInvulnerable(value: boolean) {
        this._isInvulnerable = value
    }
    
    private _isMassive = false
    get isMassive() {
        return this._isMassive
    }
    set isMassive(value: boolean) {
        this._isMassive = value
    }

    get shields() {
        return this._shields.current
    }
    set shields(value: number) {
        this._shields.current = value
    }
    public get shieldValue() { return this._shields }
    private _shields: ClampedNumber

    get structure() {
        return this._structure.current
    } 
    set structure(value: number) {
        this._structure.current = value
    }
    public get structureValue() { return this._structure }
    private _structure: ClampedNumber

    get heat() {
        return this._heat.current
    }
    set heat(value: number) {
        this._heat.current = value
    }
    public get heatValue() { return this._heat }
    public get remainingHeatBudget() { return this.heatValue.remaining }
    private _heat: ClampedNumber

    public get point() { return new Phaser.Math.Vector2(this.x, this.y) }

    public get vector() { return new Phaser.Math.Vector2(this.x, this.y) }

    public readonly mainSprite: Phaser.Physics.Arcade.Sprite
    protected readonly _shieldGlow: Phaser.GameObjects.Image

    private static readonly RearBarColor = 0xff8800
    private static readonly RearBarAlpha = 0.6
    /**
     * Shows where the weak rear armour is.
     */
    private readonly _rearBar: Phaser.GameObjects.Rectangle
    private _rearFlash?: ReturnType<typeof setTimeout>

    private readonly killedCallbacks: PhysicalEntityCallbacks[] = []

    protected gameplayScene = this.scene as GameplayScene

    constructor(scene: GameplayScene, 
                position: InitialPosition,
                spriteKey, 
                team, 
                shields: ClampedNumber,
                public readonly hull: Sides<ClampedNumber>,
                structure: ClampedNumber,
                heat: ClampedNumber,
                /**
                 * Of the square body, which does not turn.
                 */
                size: number,
                /**
                 * Only for shots.
                 */
                public readonly hitArea: HitArea,
                colliderGroupFunc: AddEntityFunc
               )
    {
        super(scene, position.x, position.y, undefined)
        this.name = Guid.create().toString()

        this._shields = shields
        this._structure = structure
        this._heat = heat

        // Before the body is created: Phaser cannot centre it on a container afterwards.
        this.setSize(size, size)
        scene.physics.world.enable(this)
        this.team = team

        this._shieldGlow = scene.add.image(0, 0, glowOf(scene, spriteKey)).setAlpha(this._shields.percentage)
        this._shields.addChangeListener(v => this._shieldGlow.setAlpha(v.percentage))
        this.add(this._shieldGlow)

        this.mainSprite = new Phaser.Physics.Arcade.Sprite(scene, 0, 0, spriteKey)
        this.add(this.mainSprite)

        this._rearBar = scene.add.rectangle(-this.mainSprite.width / 2, 0, 4, 32)
        this.showRearBar(PhysicalEntity.RearBarColor, PhysicalEntity.RearBarAlpha)
        this.add(this._rearBar)

        colliderGroupFunc(this, team)
        scene.add.existing(this)

        this.setAngleAndVelocity(position.angle, position.velocity)
    }

    private setAngleAndVelocity(angle, velocity)
    {
        this.setAngle(angle ?? 0 )
        const v = velocity ?? 0
        const vX = v * Math.cos(this.angle * Phaser.Math.DEG_TO_RAD)
        const vY = v * Math.sin(this.angle * Phaser.Math.DEG_TO_RAD)
        const body = this.body as Phaser.Physics.Arcade.Body
        body.setVelocity(vX, vY)
        body.setImmovable(true)
    }

    public takeDamage(damage: Damage, side: HitSide) : DamageDealt
    {
        const before = { shield: this.shields, hull: eachSide(s => this.hull[s].current), structure: this.structure }
        const after = takeHit(before, damage, side)
        this.shields = after.shield
        this.hull[side].current = after.hull[side]
        this.structure = after.structure

        const dealt = new DamageDealt(before.shield - after.shield, before.hull[side] - after.hull[side], before.structure - after.structure, side)
        if(this.structure <= 0)
            this.kill()
        else if(dealt.hurtRear)
            this.flashRearBar()

        return dealt
    }

    private showRearBar(color: number, alpha: number)
    {
        this._rearBar.setFillStyle(color).setAlpha(alpha)
    }

    private flashRearBar()
    {
        this.showRearBar(0xffffff, 1)
        // Not a timer of the scene: leaving the room would remove it, and the bar would stay white.
        clearTimeout(this._rearFlash)
        this._rearFlash = setTimeout(() => this.showRearBar(PhysicalEntity.RearBarColor, PhysicalEntity.RearBarAlpha), 200)
    }

    public kill()
    {
        console.log('An entity has been destroyed.', this)
        if(this.killEffect)
            this.killEffect()
        this.removeFromRoom()
    }

    /**
     * Takes this entity out of the room like a kill, but without effects.
     */
    protected removeFromRoom()
    {
        this.killInternal()
        this.destroy()
        this.active = false
        this.killedCallbacks.forEach(x => x(this))
    }

    protected abstract killInternal()

    protected killEffect() { }

    public setVelocity(x, y)
    {
        const body = this.body as Phaser.Physics.Arcade.Body
        body?.setVelocity(x, y)
    }

    /**
     * How it has moved in the last step of the physics, which took the given time. The velocity of the body already holds what it wants to do next.
     */
    public realVelocity(seconds: number) : Vector
    {
        const { position, prev } = this.body as Phaser.Physics.Arcade.Body
        return { x: (position.x - prev.x) / seconds, y: (position.y - prev.y) / seconds }
    }

    /**
     * Takes back what this tank itself moved in the last step of the physics if a wall has turned it towards a tank in contact.
     * The other tanks are taken where they were at the start of the step, so their own movement does not count.
     */
    protected undoMoveIntoContact(others: PhysicalEntity[])
    {
        const body = this.body as Phaser.Physics.Arcade.Body
        const startOf = (e: PhysicalEntity) => {
            const { prev, halfWidth, halfHeight } = e.body as Phaser.Physics.Arcade.Body
            return { x: prev.x + halfWidth, y: prev.y + halfHeight }
        }
        if(!movedCloser(startOf(this), body.center, others.map(startOf)))
            return
        body.position.copy(body.prev)
        body.updateCenter()
        this.setVelocity(0, 0)
    }

    /**
     * Sets the velocity for the next step of the physics, without the part that leads into contact with other tanks.
     */
    protected moveAround(others: PhysicalEntity[], velocity: Vector)
    {
        // The positions of the tanks themselves follow their bodies only after the last step of a frame.
        const centerOf = (e: PhysicalEntity) => (e.body as Phaser.Physics.Arcade.Body).center
        const { x, y } = velocityInContact(centerOf(this), velocity, others.map(centerOf))
        this.setVelocity(x, y)
    }

    public addKilledCallback(c: PhysicalEntityCallbacks)
    {
        this.killedCallbacks.push(c)
    }

    public removeKilledCallback(c: PhysicalEntityCallbacks)
    {
        this.killedCallbacks.forEach( (item, index) => {
            if(item === c) this.killedCallbacks.splice(index,1);
          });        
    }
}