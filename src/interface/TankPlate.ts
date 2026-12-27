import Phaser from 'phaser'
import { PlayerState } from '~/entities/Player'
import { GlowColor } from '~/helpers/Glow'
import { Condition, HitSide, Sides, condition, eachSide } from '~/rules/damage'
import { ConditionColors } from '~/utilities/Constants'
import ClampedNumber from '~/utilities/ClampedNumber'

const toNumber = (color: string) => Phaser.Display.Color.HexStringToColor(color).color

/**
 * Shows the shield and the four sides of the hull: a drawing of the tank from above that turns with it, and the points left.
 */
export default class TankPlate
{
    // Half of the hull, along and across the direction of the tank.
    private static readonly Length = 23
    private static readonly Width = 20
    private static readonly ShieldDistance = 3
    private static readonly ShieldThickness = 6
    private static readonly MinShield = 1
    private static readonly MinFilling = 3
    private static readonly LineWidth = 0.7

    private static readonly EmptyColor = 0x151515
    private static readonly EmptyFrameColor = 0x777777
    private static readonly EmptyShieldColor = 0x1d2a35
    private static readonly NameColor = '#aaaaaa'

    private static readonly FlashTime = 300
    /**
     * Share of the shield above which its loss flashes again. The recharge starts at once, so under fire every hit would flash.
     */
    private static readonly FlashAgainAbove = 0.1

    private static readonly BlinkTime = 200
    /**
     * Odd, so that the side is empty at the end. Together 1 s.
     */
    private static readonly BlinkChanges = 5

    /**
     * Corners of the hull at both ends of a side.
     */
    private static readonly Corners = {
        front: [[1, -1], [1, 1]], right: [[1, 1], [-1, 1]], rear: [[-1, 1], [-1, -1]], left: [[-1, -1], [1, -1]]
    }

    private readonly drawing: Phaser.GameObjects.Container
    /**
     * What is left of the shield. Undefined for a tank that cannot have one.
     */
    private readonly box?: Phaser.GameObjects.Rectangle
    private readonly emptyBox?: Phaser.GameObjects.Rectangle
    private mayFlash = false
    private readonly shieldNumber?: Phaser.GameObjects.Text
    private readonly fillings: Sides<Phaser.GameObjects.Triangle>
    private readonly frames: Sides<Phaser.GameObjects.Triangle>
    private readonly numbers: Sides<Phaser.GameObjects.Text>

    /**
     * @param x Left edge of the drawing, which stays inside a circle of 88 px while it turns.
     */
    constructor(private readonly scene: Phaser.Scene, x: number, y: number, private readonly state: PlayerState)
    {
        const { shield, hull } = state
        this.drawing = scene.add.container(x + 44, y + 44)
        // Broken sides are framed on top of their neighbours.
        const empty = eachSide(side => this.addPart(side).setFillStyle(TankPlate.EmptyColor).setStrokeStyle(1, TankPlate.EmptyFrameColor))
        this.fillings = eachSide(side => this.addPart(side))
        this.frames = eachSide(side => this.addPart(side).setStrokeStyle(1.5, toNumber(ConditionColors.broken)).setVisible(false))
        this.drawing.add(Object.values(empty))
        this.drawing.add(Object.values(this.fillings))
        this.drawing.add(Object.values(this.frames))
        const tip = TankPlate.Length + TankPlate.ShieldDistance + TankPlate.ShieldThickness + 9
        this.drawing.add(scene.add.triangle(0, 0, tip - 7, -5, tip, 0, tip - 7, 5, 0xffffff).setOrigin(0, 0))

        if(shield.max > 0) {
            this.box = this.addBox(toNumber(GlowColor))
            this.emptyBox = this.addBox(TankPlate.EmptyShieldColor)
            this.shieldNumber = this.addNumber(x + 98, y + 2, "Shield", 44).setColor(GlowColor)
            // The tank writes its shield in every frame, mostly without a change.
            shield.addChangeListener(() => this.showShield(this.box!, this.shieldNumber!))
            this.showShield(this.box, this.shieldNumber)
        }
        this.numbers = {
            front: this.addNumber(x + 98, y + 50, "Front", 38), left: this.addNumber(x + 200, y + 50, "Left", 38),
            rear: this.addNumber(x + 98, y + 69, "Rear", 38), right: this.addNumber(x + 200, y + 69, "Right", 38)
        }
        eachSide(side => this.showSide(side, hull[side]))
    }

    /**
     * Has to be called once per frame, after the rooms have run.
     */
    public turn()
    {
        this.drawing.setAngle(this.state.angle)
    }

    /**
     * One of the four parts of the hull. Its tip is at the centre of the drawing.
     */
    private addPart(side: HitSide)
    {
        const [[x1, y1], [x2, y2]] = TankPlate.Corners[side], { Length, Width } = TankPlate
        return this.scene.add.triangle(0, 0, 0, 0, x1 * Length, y1 * Width, x2 * Length, y2 * Width).setOrigin(0, 0)
    }

    /**
     * @returns The text for the number. It is 18 px high like its name.
     */
    private addNumber(x: number, y: number, name: string, distance: number)
    {
        this.scene.add.text(x, y + 10, name, { fontSize: 11, color: TankPlate.NameColor }).setOrigin(0, 0.5)
        return this.scene.add.text(x + distance, y + 9, "", { fontSize: 15, fontStyle: 'bold' }).setOrigin(0, 0.5)
    }

    /**
     * The box of a full shield, below everything that is there already.
     */
    private addBox(color: number)
    {
        const box = this.scene.add.rectangle(0, 0, 0, 0).setStrokeStyle(TankPlate.ShieldThickness, color)
        this.drawing.addAt(box, 0)
        return this.setThickness(box, TankPlate.ShieldThickness)
    }

    private setThickness(box: Phaser.GameObjects.Rectangle, thickness: number)
    {
        const { Length, Width, ShieldDistance } = TankPlate
        box.lineWidth = thickness
        // An outline is centred on its path, so the size has to follow the thickness to keep the inner edge in place.
        return box.setSize(2 * (Length + ShieldDistance) + thickness, 2 * (Width + ShieldDistance) + thickness)
    }

    private showShield(box: Phaser.GameObjects.Rectangle, number: Phaser.GameObjects.Text)
    {
        const { current, max, percentage } = this.state.shield
        const isEmpty = condition(current, max) === 'broken'
        this.setThickness(box, Math.max(TankPlate.MinShield, TankPlate.ShieldThickness * percentage)).setVisible(!isEmpty)
        number.setText(isEmpty ? "0" : Math.ceil(current).toString())

        if(percentage > TankPlate.FlashAgainAbove)
            this.mayFlash = true
        else if(isEmpty && this.mayFlash) {
            this.mayFlash = false
            this.colorBoxes(0xffffff, 0xffffff)
            this.scene.time.delayedCall(TankPlate.FlashTime, () => this.colorBoxes(toNumber(GlowColor), TankPlate.EmptyShieldColor))
        }
    }

    /**
     * Both, because the recharge brings the first one back in the frame in which the shield is lost.
     */
    private colorBoxes(left: number, empty: number)
    {
        this.box!.strokeColor = left
        this.emptyBox!.strokeColor = empty
    }

    private showSide(side: HitSide, points: ClampedNumber)
    {
        const [number, filling, frame] = [this.numbers[side], this.fillings[side], this.frames[side]]
        // The filling of a side that is almost broken still reaches 3 px far.
        const minShare = TankPlate.MinFilling / (side === 'front' || side === 'rear' ? TankPlate.Length : TankPlate.Width)
        let shown: Condition | undefined
        let blinking: Phaser.Time.TimerEvent | undefined
        const show = () => {
            const current = condition(points.current, points.max), isBroken = current === 'broken'
            number.setText(isBroken ? "0" : Math.ceil(points.current).toString())
            const share = Math.max(points.percentage, minShare)
            // A thin line between two sides of the same colour. The scale would change its thickness.
            filling.setScale(share).setStrokeStyle(TankPlate.LineWidth / share, TankPlate.EmptyColor)
            if(current === shown)
                return
            // By colour, because the alpha belongs to the bars as a whole.
            const color = toNumber(ConditionColors[current])
            number.setColor(ConditionColors[current])
            filling.setFillStyle(color).setVisible(!isBroken)
            frame.setVisible(isBroken)
            blinking?.remove()
            frame.isFilled = false
            if(isBroken && shown) {
                frame.setFillStyle(color)
                blinking = this.scene.time.addEvent({ delay: TankPlate.BlinkTime, repeat: TankPlate.BlinkChanges - 1, callback: () => { frame.isFilled = !frame.isFilled } })
            }
            shown = current
        }
        points.addChangeListener(show)
        show()
    }
}
