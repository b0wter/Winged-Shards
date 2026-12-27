import Phaser from 'phaser'
import TouchControls from '~/input/TouchControls'
import { Vector } from '~/rules/movement'
import { RestingSticks, StickRadius, Switch, deflection } from '~/rules/touch'

const Color = 0xffffff
const ActiveColor = 0xffaa00
const KnobRadius = 55

/**
 * Shows the sticks and the switch of the touch controls (F-05 R10).
 */
export default class TouchPlate
{
    private readonly left: Phaser.GameObjects.Arc[]
    private readonly right: Phaser.GameObjects.Arc[]
    private readonly switch?: Phaser.GameObjects.Arc

    constructor(scene: Phaser.Scene, private readonly controls: TouchControls)
    {
        const circle = ({ x, y }: Vector, radius: number) => scene.add.circle(x, y, radius)
        this.left = [circle(RestingSticks.left, StickRadius), circle(RestingSticks.left, KnobRadius)]
        this.right = [circle(RestingSticks.right, StickRadius), circle(RestingSticks.right, KnobRadius)]
        if(controls.hasSwitch)
            this.switch = circle(Switch, Switch.radius)
    }

    public update()
    {
        const { touches, isFiring } = this.controls
        for(const [[ring, knob], stick, rest, isActive] of [
            [this.left, touches.left, RestingSticks.left, false],
            [this.right, touches.right, RestingSticks.right, isFiring]
        ] as const)
        {
            const { x, y } = stick?.centre ?? rest, thumb = deflection(stick)
            light(ring.setPosition(x, y), isActive)
            light(knob.setPosition(x + thumb.x * StickRadius, y + thumb.y * StickRadius), isActive)
        }
        if(this.switch)
            light(this.switch, touches.isSwitchOn)
    }
}

function light(arc: Phaser.GameObjects.Arc, isActive: boolean)
{
    const color = isActive ? ActiveColor : Color
    arc.setFillStyle(color, isActive ? 0.3 : 0.08).setStrokeStyle(4, color, isActive ? 0.9 : 0.35)
}
