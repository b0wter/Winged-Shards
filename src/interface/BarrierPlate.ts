import Phaser from 'phaser'
import { BarrierGenerator } from '~/entities/BarrierGenerator'
import { PlayerState } from '~/entities/Player'
import { secondsUntilReady } from '~/rules/barrier'

/**
 * Shows whether the barrier can be raised: a line in front of a dot, like in the room.
 */
export default class BarrierPlate
{
    private static readonly Size = 51
    private static readonly Margin = 2
    private static readonly DimmedColor = 0x606060
    /**
     * The colour of destroyed weapons.
     */
    private static readonly DestroyedColor = 0x7f0000

    private readonly drawing: Phaser.GameObjects.Shape[]
    private readonly condition: Phaser.GameObjects.Text
    private readonly countdown: Phaser.GameObjects.Text

    public get width() { return BarrierPlate.Size + BarrierPlate.Margin }

    constructor(scene: Phaser.Scene, x: number, y: number, private readonly state: PlayerState, private readonly generator: BarrierGenerator, private readonly color: number)
    {
        const [middleX, middleY] = [x + BarrierPlate.Size / 2, y + BarrierPlate.Size / 2]
        // The frame is transparent, and the bars reach over the walls of the room.
        scene.add.rectangle(middleX, middleY, BarrierPlate.Size - 4, BarrierPlate.Size - 4, 0x000000)
        scene.add.image(x, y, 'ability_frame').setOrigin(0, 0)
        this.drawing = [scene.add.rectangle(middleX, y + 13, 33, 5), scene.add.circle(middleX, y + 34, 6)]
        this.condition = scene.add.text(middleX, y + BarrierPlate.Size + 5, "").setOrigin(0.5, 0).setStroke('#000000', 1)
        this.countdown = scene.add.text(middleX, middleY, "", { fontSize: 20, fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5)
        this.update()
    }

    /**
     * Has to be called once per frame. Texts and shapes only change if something else is to be seen.
     */
    public update()
    {
        const { isUp, isCollapsed, isDestroyed } = this.generator
        const { heat, tank } = this.state
        const isReady = isUp || this.generator.canBeRaised(heat)
        const color = isDestroyed ? BarrierPlate.DestroyedColor : isReady ? this.color : BarrierPlate.DimmedColor
        // By colour, because the alpha belongs to the bars as a whole.
        if(this.drawing[0].fillColor !== color)
            this.drawing.forEach(d => d.setFillStyle(color))
        this.condition.setText(isUp ? "UP" : isReady ? "READY" : "")
        // Rounded up, so that it never shows 0.
        this.countdown.setText(isCollapsed ? (Math.ceil(secondsUntilReady(heat, tank.heatDissipation) * 10) / 10).toFixed(1) : "")
    }
}
