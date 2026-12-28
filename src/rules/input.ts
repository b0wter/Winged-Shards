import { Vector } from './movement'

/** Deflection of the left stick that is still taken for a stick at rest, for a gamepad per axis (F-02 R8). */
const DeadZone = 0.2
/** From here on the input is full, also per axis: a round stick reaches this on the diagonal (F-02 R8). */
const FullDeflection = 0.7
/** The right stick of a gamepad aims from this deflection on (F-02 R9). */
const AimThreshold = 0.5
/** Triggers count as pressed from here on (F-02 R10). Buttons only know 0 and 1. */
const PressThreshold = 0.3
/** Buttons in the standard layout (RT, LT, RB, LB, A, X), the index is the trigger group (F-02 R7). */
const ButtonOfGroup = [7, 6, 5, 4, 0, 2]

/** Distance of the aim from the tank in pixels, if the device only gives a direction. */
export const AimDistance = 300

/** What a player wants to do right now, whatever device it comes from. */
export interface PlayerInput
{
    /** From -1 (backwards) to 1 (forwards). */
    readonly throttle: number
    /** From -1 (left) to 1 (right). */
    readonly steering: number
    /** `direction` in the room in degrees, `distance` from the tank to the aim point in pixels. Without it the last aim stays. */
    readonly aim?: { readonly direction: number, readonly distance: number }
    /**
     * Whether the trigger is held. That does not mean that it fires, see `triggersOf`. The index is the trigger group.
     * Undefined if the device cannot tell right now. That is not the same as letting go.
     */
    readonly triggers?: readonly boolean[]
}

/** What a trigger says to its equipment. `silent` is not the same as `free`: letting go means something only after `held`. */
export type Trigger = 'held' | 'free' | 'silent'

/** The gamepad of the browser fits this. */
export interface Pad
{
    readonly index: number
    readonly axes: readonly number[]
    readonly buttons: readonly { readonly value: number }[]
}

/** The buttons and triggers that are held. */
export function heldButtons(pad: Pad) : readonly number[]
{
    return pad.buttons.flatMap(({ value }, button) => value >= PressThreshold ? [button] : [])
}

/**
 * Reads a gamepad with the standard layout (F-02 R7 to R10).
 */
export function readPad(pad: Pad) : PlayerInput
{
    const [leftX = 0, leftY = 0, rightX = 0, rightY = 0] = pad.axes
    const held = heldButtons(pad)
    return {
        // Sticks report down as positive.
        throttle: withDeadZone(-leftY),
        steering: withDeadZone(leftX),
        aim: readAim(rightX, rightY, AimThreshold),
        triggers: ButtonOfGroup.map(button => held.includes(button))
    }
}

/**
 * Where a stick aims, undefined up to the threshold (F-02 R9).
 */
export function readAim(x: number, y: number, threshold: number) : PlayerInput['aim']
{
    return Math.hypot(x, y) > threshold ? { direction: Math.atan2(y, x) * 180 / Math.PI, distance: AimDistance } : undefined
}

export function withDeadZone(deflection: number) : number
{
    const input = (Math.abs(deflection) - DeadZone) / (FullDeflection - DeadZone)
    return input <= 0 ? 0 : Math.sign(deflection) * Math.min(1, input)
}

/**
 * Triggers that are held when a tank enters a room or gets a new gamepad do nothing until they have been released once (F-02 R12, R20).
 * @param silent Whether a trigger was silent in the last frame, the index is the trigger group.
 * @param held Whether it is held now. Without an input device all of them become silent.
 */
export function stillSilent(silent: readonly boolean[], held: readonly boolean[] | undefined) : readonly boolean[]
{
    return silent.map((isSilent, group) => held === undefined || isSilent && held[group])
}

/**
 * @param wasSilent The silent triggers of the last frame. In the frame in which `stillSilent` ends the silence,
 * the trigger has been let go without having done anything, so it is not free yet.
 */
export function triggersOf(wasSilent: readonly boolean[], held: PlayerInput['triggers']) : readonly Trigger[]
{
    return wasSilent.map((isSilent, group) => held === undefined || isSilent ? 'silent' : held[group] ? 'held' : 'free')
}

/**
 * Up to which distance a point in this direction stays in a room of the given size, away from its edges.
 */
export function distanceInRoom(from: Vector, direction: number, width: number, height: number, margin: number) : number
{
    const along = (position: number, way: number, size: number) => way === 0 ? Infinity : ((way > 0 ? size - margin : margin) - position) / way
    const angle = direction * Math.PI / 180
    return Math.max(0, Math.min(along(from.x, Math.cos(angle), width), along(from.y, Math.sin(angle), height)))
}

/**
 * Decides which gamepad belongs to which player during a run (F-02 R11, R12). The index of `padOf` is the player number.
 * @param playersLeft Numbers of the players whose tank is left. The others keep their gamepad, but do not get a new one.
 * @param connected Every gamepad there is.
 * @param pressed Gamepads on which a button has just been pressed.
 */
export function reassign(padOf: readonly (number | undefined)[], playersLeft: readonly number[], connected: readonly number[], pressed: readonly number[]) : readonly (number | undefined)[]
{
    const kept = padOf.map(pad => pad !== undefined && connected.includes(pad) ? pad : undefined)
    const free = pressed.filter(pad => !kept.includes(pad))
    // Player number 0 always uses keyboard and mouse (R1).
    return kept.map((pad, player) => pad === undefined && player > 0 && playersLeft.includes(player) ? free.shift() : pad)
}
