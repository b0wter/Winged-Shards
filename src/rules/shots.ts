import { Vector } from './movement'

/** The barrier is a line across the hull, this far in front of the centre of its carrier (F-03 R6). */
export const BarrierDistance = 60
export const BarrierLength = 160

/** What a centre covers in one step of the physics. */
export interface Path
{
    readonly from: Vector
    readonly to: Vector
}

/** Position and direction of the hull in degrees. */
export interface Pose extends Vector
{
    readonly angle: number
}

/**
 * When a shot crosses a barrier from the front to the back (F-03 R6 to R8). What counts is the movement as seen from the barrier,
 * so it also stops a shot that it is driven or turned into.
 * @param before The carrier in the last step.
 * @returns The share of the step, or undefined.
 */
export function crossing(shot: Path, before: Pose, after: Pose) : number | undefined
{
    const from = seenFrom(before, shot.from)
    const to = seenFrom(after, shot.to)
    // Exactly on the line is behind it. The margin is for rounding errors.
    if(from.x <= 1e-6 || to.x > 1e-6)
        return undefined
    const at = Math.min(1, from.x / (from.x - to.x))
    return Math.abs(from.y + (to.y - from.y) * at) <= BarrierLength / 2 ? at : undefined
}

/** x: how far in front of the line a point is, y: how far beside its middle. */
function seenFrom({ x, y, angle }: Pose, point: Vector) : Vector
{
    const [cos, sin] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
    const [dx, dy] = [point.x - x, point.y - y]
    return { x: dx * cos + dy * sin - BarrierDistance, y: dy * cos - dx * sin }
}

/**
 * When a shot touches a tank for the first time, also if it only cuts a corner between two steps (F-03 R9).
 * @param reach Half of the sizes of both bodies, added.
 * @returns The share of the step, 0 for a shot that starts inside, or undefined. Touching at an edge does not count.
 */
export function contact(shot: Path, tank: Path, reach: Vector) : number | undefined
{
    const x = shot.from.x - tank.from.x
    const y = shot.from.y - tank.from.y
    const dx = shot.to.x - tank.to.x - x
    const dy = shot.to.y - tank.to.y - y
    // Without movement along an axis these are infinite, or NaN exactly at an edge. Both compare as they should.
    const [left, right, top, bottom] = [(-reach.x - x) / dx, (reach.x - x) / dx, (-reach.y - y) / dy, (reach.y - y) / dy]
    const start = Math.max(0, Math.min(left, right), Math.min(top, bottom))
    const end = Math.min(1, Math.max(left, right), Math.max(top, bottom))
    return start < end ? start : undefined
}
