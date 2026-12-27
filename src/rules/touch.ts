import { PlayerInput, readAim, withDeadZone } from './input'
import { Vector, shortestTurn } from './movement'

// The rules of F-05. All positions are in pixels of the picture, also those beside it.

export const PictureWidth = 1920
/** From the centre of a stick to its edge. */
export const StickRadius = 150
/** The right stick aims from this part of the radius on (R3). Less than for a gamepad, because a thumb does not spring back. */
const AimLevel = 0.05
/** The right stick fires from this part of the radius on (R4). */
const FireLevel = 0.9
/** In degrees between the hull and the direction to drive to. Below it the tank turns slower, so that it does not swing past (R3). */
const FullSteeringFrom = 10
/** In degrees between the hull and the stick. Two limits, so that the tank does not change its mind at one of them (R3). */
const [ReverseFrom, ForwardsUpTo] = [135, 90]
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
    /** Whether the tank backs off (R3). */
    readonly isReversing: boolean
}

export const NoTouches: Touches = { isSwitchOn: false, isReversing: false }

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
 * Drives to where the left stick points on the screen, forwards or backwards (R3).
 * @param hull Direction in the room.
 */
export function steer({ left, isReversing: wasReversing }: Touches, hull: number)
{
    const { x, y } = deflection(left)
    const push = withDeadZone(Math.hypot(x, y))
    if(push === 0)
        return { throttle: 0, steering: 0, isReversing: false }
    const direction = Math.atan2(y, x) * 180 / Math.PI
    const isReversing = Math.abs(shortestTurn(hull, direction)) > (wasReversing ? ForwardsUpTo : ReverseFrom)
    const turn = shortestTurn(hull, isReversing ? direction + 180 : direction)
    const throttle = push * Math.max(0, Math.cos(turn * Math.PI / 180))
    return { throttle: isReversing ? -throttle : throttle, steering: Math.max(-1, Math.min(1, turn / FullSteeringFrom)), isReversing }
}

/**
 * The right stick aims (R3), its edge holds the trigger of group 0 (R4), the switch the one of group 1 (R5).
 * @param hull Direction in the room.
 */
export function readTouches(touches: Touches, hull: number) : PlayerInput
{
    const { throttle, steering } = steer(touches, hull)
    const aim = deflection(touches.right)
    const isAtEdge = Math.hypot(aim.x, aim.y) >= FireLevel
    return { throttle, steering, aim: readAim(aim.x, aim.y, AimLevel), triggers: [isAtEdge, touches.isSwitchOn, false, false, false, false] }
}
