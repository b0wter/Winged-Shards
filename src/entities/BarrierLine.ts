import Phaser from 'phaser'
import { BarrierGenerator } from './BarrierGenerator'
import PhysicalEntity from './PhysicalEntity'
import { Projectile } from './Projectile'
import { heatOfStoppedShot, isCloseToCollapse } from '~/rules/barrier'
import { Vector } from '~/rules/movement'
import { BarrierDistance, BarrierLength, Pose } from '~/rules/shots'

/**
 * Something that is seen for a moment. Times are milliseconds, the drift is in pixels per second.
 */
interface Effect
{
    readonly shape: Phaser.GameObjects.Shape
    readonly lifetime: number
    readonly drift?: Vector & { readonly turn: number }
    age: number
}

/**
 * The barrier of a tank in one room: where it is, and what it looks like.
 */
export default class BarrierLine
{
    private static readonly Thickness = 5
    private static readonly EndLength = 16
    /**
     * Above the tanks and below the ring of the turret.
     */
    private static readonly Depth = 0.5
    private static readonly FlashTime = 50
    private static readonly BlinkTime = 200
    private static readonly Pieces = 5

    /**
     * The line and its two ends. Not a child of the tank, because enemies would cover it.
     */
    private readonly sign: Phaser.GameObjects.Container
    /**
     * Shows that there is no cover after a collapse. Apart from the line, because it does not turn: at 45 degrees an X would be a plus.
     */
    private readonly cross: Phaser.GameObjects.Container
    private readonly line: Phaser.GameObjects.Rectangle
    private readonly ends: Phaser.GameObjects.Rectangle[]
    /**
     * They age with the frames of the room. Its timers would be gone after a room change.
     */
    private effects: Effect[] = []
    private flashLeft = 0
    private wasCollapsed = false
    /**
     * The carrier in the last step of the physics.
     */
    private lastPose: Pose

    public get isUp() { return this.generator.isUp }

    private get pose() : Pose
    {
        // The position of the tank itself follows the body only after the last step of a frame.
        const { x, y } = (this.carrier.body as Phaser.Physics.Arcade.Body).center
        return { x, y, angle: this.carrier.angle }
    }

    constructor(private readonly scene: Phaser.Scene, private readonly carrier: PhysicalEntity, private readonly generator: BarrierGenerator, private readonly color: number)
    {
        const { Thickness, EndLength } = BarrierLine
        this.line = scene.add.rectangle(0, 0, Thickness, BarrierLength, color)
        this.ends = [-1, 1].map(side => scene.add.rectangle((Thickness - EndLength) / 2, side * (BarrierLength - Thickness) / 2, EndLength, Thickness, color))
        this.sign = scene.add.container(0, 0, [this.line, ...this.ends]).setDepth(BarrierLine.Depth)
        // Both outlines first, so that they do not cut through the other stroke.
        const strokes = [[30, 7, 0x202020], [28, 5, color]].flatMap(([width, height, fill]) => [-45, 45].map(angle => scene.add.rectangle(0, 0, width, height, fill).setAngle(angle)))
        this.cross = scene.add.container(0, 0, strokes).setDepth(BarrierLine.Depth)
        this.lastPose = this.pose
        // It can still be up in the room that the team comes from.
        this.lower()
    }

    /**
     * Has to be called once per frame.
     */
    public update(isHeld: boolean, seconds: number)
    {
        const wasUp = this.isUp
        this.generator.hold(isHeld, this.carrier.heatValue, seconds)
        if(!wasUp)
            this.lastPose = this.pose

        const { x, y, angle } = this.pose
        const direction = angle * Phaser.Math.DEG_TO_RAD
        this.sign.setPosition(x + Math.cos(direction) * BarrierDistance, y + Math.sin(direction) * BarrierDistance).setAngle(angle)
        this.cross.setPosition(this.sign.x, this.sign.y)
        this.playEffects(seconds * 1000)
        this.showCondition()
        this.flashLeft -= seconds * 1000
    }

    private showCondition()
    {
        const { isCollapsed } = this.generator
        if(isCollapsed && !this.wasCollapsed)
            this.breakApart()
        this.wasCollapsed = isCollapsed

        const isFlashing = this.flashLeft > 0
        const isDim = !isFlashing && isCloseToCollapse(this.carrier.heatValue) && this.scene.time.now % BarrierLine.BlinkTime >= BarrierLine.BlinkTime / 2
        const color = isFlashing ? 0xffffff : this.color
        this.cross.setVisible(isCollapsed)
        this.sign.setVisible(this.isUp).setAlpha(isDim ? 0.2 : 1)
        this.line.setFillStyle(color)
        this.ends.forEach(end => end.setFillStyle(color))
    }

    private breakApart()
    {
        const length = BarrierLength / BarrierLine.Pieces
        const { x, y, angle, rotation } = this.sign
        for(let i = 0; i < BarrierLine.Pieces; i++)
        {
            const fromMiddle = i - (BarrierLine.Pieces - 1) / 2
            const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)]
            const along = fromMiddle * length
            // Sideways and, every other one more, away from the carrier.
            const [away, aside] = [i % 2 ? 90 : 40, fromMiddle * 40]
            const shape = this.scene.add.rectangle(x - sin * along, y + cos * along, BarrierLine.Thickness, length - 4, this.color).setAngle(angle)
            this.addEffect(shape, 400, { x: cos * away - sin * aside, y: sin * away + cos * aside, turn: fromMiddle * 90 })
        }
    }

    private addEffect(shape: Phaser.GameObjects.Shape, lifetime: number, drift?: Effect['drift'])
    {
        this.effects.push({ shape: shape.setDepth(BarrierLine.Depth), lifetime, drift, age: 0 })
    }

    private playEffects(ms: number)
    {
        for(const effect of this.effects)
        {
            const { shape, lifetime, drift } = effect
            effect.age += ms
            if(effect.age >= lifetime)
                shape.destroy()
            else if(drift)
                shape.setPosition(shape.x + drift.x * ms / 1000, shape.y + drift.y * ms / 1000).setAngle(shape.angle + drift.turn * ms / 1000).setAlpha(1 - effect.age / lifetime)
        }
        this.effects = this.effects.filter(e => e.shape.active)
    }

    /**
     * How the carrier has moved since the last call. Has to be called in every step of the physics while the barrier is up.
     */
    public nextStep() : { readonly before: Pose, readonly after: Pose }
    {
        // Not the previous position of the body: the hull turns between two steps, and a tank can take back a movement.
        const before = this.lastPose
        this.lastPose = this.pose
        return { before, after: this.lastPose }
    }

    /**
     * @param damageFactor Multiplier for the damage that the shot would do to the carrier.
     * @param point Where the shot has crossed the line.
     */
    public stop(shot: Projectile, damageFactor: number, { x, y }: Vector)
    {
        const heat = heatOfStoppedShot(shot.damage.scale(damageFactor))
        shot.kill()
        this.addEffect(this.scene.add.circle(x, y, 10, 0xffffff), 100)
        this.flashLeft = BarrierLine.FlashTime
        this.carrier.heatValue.add(heat)
    }

    /**
     * For a room change: whatever is still to be seen has ended, only a collapse goes on.
     */
    public lower()
    {
        this.generator.lower()
        this.sign.setVisible(false)
        this.cross.setVisible(false)
        this.clearEffects()
        this.wasCollapsed = this.generator.isCollapsed
    }

    private clearEffects()
    {
        this.effects.forEach(e => e.shape.destroy())
        this.effects = []
        this.flashLeft = 0
    }

    public destroy()
    {
        this.lower()
        this.sign.destroy()
        this.cross.destroy()
    }
}
