import { Vector } from './movement'

/** What a centre covers in one step of the physics. */
export interface Path
{
    readonly from: Vector
    readonly to: Vector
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
