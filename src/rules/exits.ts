import { Vector } from './movement'

export interface Area
{
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
}

export interface CountedPlayer extends Vector
{
    readonly playerNumber: number
}

/** For each exit the numbers of the players who have been away from it. */
export type Away = readonly (readonly number[])[]

/** Who was this many pixels away from an exit since entering the room can open it (F-02 R16). */
const AwayDistance = 64

/** Milliseconds. Keeps the hint from appearing at every arrival (F-02, Feedback "Exit"). */
const HintDelay = 3000

/** From a point to an area. 0 inside and on the border: some start points lie exactly on the border of the entrance. */
export function distanceTo({ x, y, width, height }: Area, p: Vector) : number
{
    return Math.hypot(Math.max(x - p.x, 0, p.x - x - width), Math.max(y - p.y, 0, p.y - y - height))
}

/**
 * Which exit the team takes (F-02 R16).
 * @param counted The players who have to be in the exit.
 * @param away Pass on the result of the last call, and an empty list when the team enters the room.
 * @returns `inside`: the number of players in each exit. `open`: the index of the exit that everybody is in, if one of them has been away from it.
 */
export function checkExits(exits: readonly Area[], counted: readonly CountedPlayer[], away: Away) : { readonly away: Away, readonly inside: readonly number[], readonly open?: number }
{
    const inside = exits.map(exit => counted.filter(p => distanceTo(exit, p) === 0).length)
    const awayNow = exits.map((exit, i) => {
        const before = away[i] ?? []
        return [...before, ...counted.filter(p => !before.includes(p.playerNumber) && distanceTo(exit, p) >= AwayDistance).map(p => p.playerNumber)]
    })
    const open = inside.findIndex((n, i) => n === counted.length && counted.some(p => awayNow[i].includes(p.playerNumber)))
    return { away: awayNow, inside, open: open === -1 ? undefined : open }
}

/**
 * What the sign of an exit that stays closed says (F-02, Feedback "Exit").
 * @param inside The number of players in the exit.
 * @param counted The number of players who have to be in it.
 * @param waited Pass on the result of the last call, and 0 when the team enters the room.
 * @param dt Milliseconds since the last call.
 * @returns `waited`: for how long everybody has been in the exit, in milliseconds. `text`: undefined if there is nothing to say.
 */
export function checkSign(inside: number, counted: number, waited: number, dt: number) : { readonly waited: number, readonly text?: string }
{
    if(inside === 0)
        return { waited: 0 }
    if(inside < counted)
        return { waited: 0, text: `${inside} / ${counted}` }
    const total = waited + dt
    return { waited: total, text: total >= HintDelay ? "DRIVE OUT\nAND BACK IN" : undefined }
}
