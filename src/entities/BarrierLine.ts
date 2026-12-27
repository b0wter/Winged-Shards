import Phaser from 'phaser'
import { BarrierGenerator } from './BarrierGenerator'
import PhysicalEntity from './PhysicalEntity'
import { Projectile } from './Projectile'
import { heatOfStoppedShot } from '~/rules/barrier'
import { BarrierDistance, BarrierLength, Pose } from '~/rules/shots'

/**
 * The barrier of a tank in one room: where it is, and what it looks like.
 */
export default class BarrierLine
{
    private static readonly Thickness = 5

    /**
     * Not a child of the tank, because enemies would cover it.
     */
    private readonly line: Phaser.GameObjects.Rectangle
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

    constructor(scene: Phaser.Scene, private readonly carrier: PhysicalEntity, private readonly generator: BarrierGenerator, color: number)
    {
        // Above the tanks and below the ring of the turret.
        this.line = scene.add.rectangle(0, 0, BarrierLine.Thickness, BarrierLength, color).setDepth(0.5).setVisible(false)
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
        this.line.setPosition(x + Math.cos(direction) * BarrierDistance, y + Math.sin(direction) * BarrierDistance).setAngle(angle).setVisible(this.isUp)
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
     */
    public stop(shot: Projectile, damageFactor: number)
    {
        const heat = heatOfStoppedShot(shot.damage.scale(damageFactor))
        shot.kill()
        this.carrier.heatValue.add(heat)
    }

    public lower()
    {
        this.generator.lower()
        this.line.setVisible(false)
    }

    public destroy()
    {
        this.lower()
        this.line.destroy()
    }
}
