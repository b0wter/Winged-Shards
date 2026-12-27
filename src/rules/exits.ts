import { Vector } from './movement'

export interface Area
{
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
}

/** Borders belong to the area: some start points lie exactly on the border of the entrance. */
const contains = ({ x, y, width, height }: Area, p: Vector) => p.x >= x && p.x <= x + width && p.y >= y && p.y <= y + height

/**
 * Which exit the team takes (F-02 R16).
 * @param counted The players who have to be in the exit.
 * @param isArmed Whether somebody has left the entrance since the team came in. Pass on the result of the last call.
 * @returns `inside`: the number of players in each exit. `open`: the index of the exit that everybody is in.
 */
export function checkExits(exits: readonly Area[], counted: readonly Vector[], isArmed: boolean) : { readonly isArmed: boolean, readonly inside: readonly number[], readonly open?: number }
{
    const inside = exits.map(exit => counted.filter(p => contains(exit, p)).length)
    if(counted.length === 0)
        return { isArmed, inside }
    const shared = inside.indexOf(counted.length)
    if(shared === -1)
        return { isArmed: true, inside }
    return { isArmed, inside, open: isArmed ? shared : undefined }
}
