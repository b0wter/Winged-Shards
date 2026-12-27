/** Deflection of the left stick that is still taken for a stick at rest, per axis (F-02 R8). */
const DeadZone = 0.2
/** The right stick aims from this deflection on (F-02 R9). */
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
    /** Whether the trigger is held, the index is the trigger group. */
    readonly triggers: readonly boolean[]
}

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
 * @param silent Buttons that do nothing, although they are held.
 */
export function readPad(pad: Pad, silent: readonly number[] = []) : PlayerInput
{
    const [leftX = 0, leftY = 0, rightX = 0, rightY = 0] = pad.axes
    const held = heldButtons(pad).filter(button => !silent.includes(button))
    return {
        // Sticks report down as positive.
        throttle: withDeadZone(-leftY),
        steering: withDeadZone(leftX),
        aim: Math.hypot(rightX, rightY) > AimThreshold ? { direction: Math.atan2(rightY, rightX) * 180 / Math.PI, distance: AimDistance } : undefined,
        triggers: ButtonOfGroup.map(button => held.includes(button))
    }
}

function withDeadZone(deflection: number) : number
{
    const input = (Math.abs(deflection) - DeadZone) / (1 - DeadZone)
    return input <= 0 ? 0 : Math.sign(deflection) * Math.min(1, input)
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
