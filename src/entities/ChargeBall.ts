import Phaser from 'phaser'
import { Vector } from '~/rules/movement'

/**
 * Shows the charge of a weapon at its muzzle, for everybody.
 */
export default class ChargeBall
{
    private static readonly Color = 0x2ce8f5
    private static readonly SmallestRadius = 2
    private static readonly LargestRadius = 7
    /** In milliseconds, like the times below. */
    private static readonly FlashTime = 100
    private static readonly BlinkTime = 200

    private readonly ball: Phaser.GameObjects.Arc
    private wasFull = false
    /**
     * Ages with the frames of the room. Its timers would be gone after a room change.
     */
    private flashLeft = 0

    constructor(private readonly scene: Phaser.Scene, tank: Phaser.GameObjects.Container)
    {
        this.ball = scene.add.circle(0, 0, ChargeBall.SmallestRadius, ChargeBall.Color)
        tank.add(this.ball)
    }

    /**
     * Has to be called once per frame while the weapon charges.
     * @param muzzle As seen from the tank.
     */
    public show(level: number, { x, y }: Vector, isBlinking: boolean, ms: number)
    {
        const { Color, SmallestRadius, LargestRadius, FlashTime, BlinkTime } = ChargeBall
        this.flashLeft = level === 1 && !this.wasFull ? FlashTime : this.flashLeft - ms
        this.wasFull = level === 1
        const isDim = isBlinking && this.scene.time.now % BlinkTime >= BlinkTime / 2
        this.ball.setPosition(x, y).setRadius(SmallestRadius + level * (LargestRadius - SmallestRadius))
            .setFillStyle(this.flashLeft > 0 ? 0xffffff : Color).setAlpha(isDim ? 0.2 : 1).setVisible(true)
    }

    public hide()
    {
        this.ball.setVisible(false)
        this.wasFull = false
        this.flashLeft = 0
    }
}
