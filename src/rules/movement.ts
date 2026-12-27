// The rules of F-01 for movement. Angles are degrees, clockwise positive.

export interface DriveValues
{
    readonly angularSpeed: number
    readonly turretAngularSpeed: number
}

export interface DriveInput
{
    /** From -1 (left) to 1 (right). */
    readonly steering: number
    /** Direction in the room. */
    readonly aim: number
}

export interface Motion
{
    /** Direction in the room. */
    readonly hull: number
    /** Relative to the hull. */
    readonly turret: number
}

/**
 * Turns hull and turret for the given time. The turret sits on the hull, so its own rate comes on top (R1, R2).
 */
export function drive(motion: Motion, values: DriveValues, input: DriveInput, seconds: number) : Motion
{
    const hull = motion.hull + values.angularSpeed * input.steering * seconds
    const maxTurn = values.turretAngularSpeed * seconds
    const turn = shortestTurn(motion.turret, input.aim - hull)
    return { hull, turret: motion.turret + Math.max(-maxTurn, Math.min(maxTurn, turn)) }
}

/**
 * The shorter way from one direction to another: from -180 to 180 degrees, clockwise if they are opposite.
 */
export function shortestTurn(from: number, to: number) : number
{
    const clockwise = ((to - from) % 360 + 360) % 360
    // The margin keeps rounding errors from deciding the way to the opposite direction.
    return clockwise > 180 + 1e-6 ? clockwise - 360 : clockwise
}
