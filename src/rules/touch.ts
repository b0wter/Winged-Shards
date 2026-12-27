import { PlayerInput, readPad } from './input'
import { Vector } from './movement'

// The rules of F-05. All positions are in pixels of the picture, also those beside it.

export const PictureWidth = 1920
/** From the centre of a stick to its edge. */
export const StickRadius = 150
/** The right stick fires from this part of the radius on (R4). */
const FireLevel = 0.9
/** Where the sticks are drawn while nobody uses them. */
export const RestingSticks = { left: { x: 260, y: 780 }, right: { x: 1660, y: 780 } }
export const Switch = { x: 1660, y: 480, radius: 70 }

interface Stick
{
    readonly finger: number
    readonly centre: Vector
    readonly thumb: Vector
}

export interface Touches
{
    readonly left?: Stick
    readonly right?: Stick
    /** Holds the trigger of group 1 (R5). */
    readonly isSwitchOn: boolean
}

export const NoTouches: Touches = { isSwitchOn: false }

/**
 * A finger lands on the switch or takes a free stick (R2, R5).
 */
export function land(touches: Touches, finger: number, at: Vector, hasSwitch: boolean) : Touches
{
    if(hasSwitch && Math.hypot(at.x - Switch.x, at.y - Switch.y) <= Switch.radius)
        return { ...touches, isSwitchOn: !touches.isSwitchOn }
    const side = at.x < PictureWidth / 2 ? 'left' : 'right'
    return touches[side] ? touches : { ...touches, [side]: { finger, centre: at, thumb: at } }
}

export function move(touches: Touches, finger: number, to: Vector) : Touches
{
    const moved = (stick?: Stick) => stick?.finger === finger ? { ...stick, thumb: to } : stick
    return { ...touches, left: moved(touches.left), right: moved(touches.right) }
}

/**
 * @param fingers Everyone who is still there. So a stick cannot get stuck if the browser forgets to report one that is gone.
 */
export function lift(touches: Touches, fingers: readonly number[]) : Touches
{
    const kept = (stick?: Stick) => stick && fingers.includes(stick.finger) ? stick : undefined
    return { ...touches, left: kept(touches.left), right: kept(touches.right) }
}

/** From the centre of the stick, with a length of at most 1. */
export function deflection(stick?: Stick) : Vector
{
    if(!stick)
        return { x: 0, y: 0 }
    const [x, y] = [stick.thumb.x - stick.centre.x, stick.thumb.y - stick.centre.y]
    const scale = 1 / Math.max(StickRadius, Math.hypot(x, y))
    return { x: x * scale, y: y * scale }
}

/**
 * The sticks act like those of a gamepad (R3), the edge of the right one and the switch like its triggers.
 */
export function readTouches({ left, right, isSwitchOn }: Touches) : PlayerInput
{
    const [drive, aim] = [deflection(left), deflection(right)]
    const buttons = Array.from({ length: 8 }, () => ({ value: 0 }))
    buttons[7].value = Math.hypot(aim.x, aim.y) >= FireLevel ? 1 : 0
    buttons[6].value = isSwitchOn ? 1 : 0
    return readPad({ index: 0, axes: [drive.x, drive.y, aim.x, aim.y], buttons })
}
