import { HitSide } from './damage'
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

/** What shots have to touch: a rectangle around the centre of a tank that turns with its hull. */
export interface HitArea
{
    readonly length: number
    readonly width: number
}

/** How a shot gets into the hit area of a tank. */
export interface Contact
{
    /** The share of the step, 0 for a shot that starts inside. */
    readonly at: number
    readonly side: HitSide
    /** Between the way of the shot and that edge in degrees, 90 for a straight hit. */
    readonly angle: number
    /** Direction in the room along that edge, to where the shot goes, in degrees. */
    readonly along: number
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
    const seen = alongHull({ x: point.x - x, y: point.y - y }, angle)
    return { x: seen.x - BarrierDistance, y: seen.y }
}

/** Turns a vector into the coordinates of a hull: x is forward, y is sideways. */
function alongHull({ x, y }: Vector, angle: number) : Vector
{
    const [cos, sin] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
    return { x: x * cos + y * sin, y: y * cos - x * sin }
}

/** The angle to an edge in degrees, from the movement towards it and along it. */
function steepness(towards: number, along: number) : number
{
    return Math.atan2(Math.abs(towards), Math.abs(along)) * 180 / Math.PI
}

/**
 * When a shot gets into the hit area of a tank, also if it only cuts a corner between two steps (F-03 R9),
 * and through which edge and at which angle it comes as seen from the tank (F-04 R1, R12).
 * @param angle Of the hull in degrees. Its turning within a step does not count, that is 2 px at a corner at most.
 * @param thickness Of the shot. Its length does not count.
 * @returns Undefined without contact. Touching at an edge does not count.
 */
export function contact(shot: Path, tank: Path, angle: number, { length, width }: HitArea, thickness: number) : Contact | undefined
{
    const from = alongHull({ x: shot.from.x - tank.from.x, y: shot.from.y - tank.from.y }, angle)
    const to = alongHull({ x: shot.to.x - tank.to.x, y: shot.to.y - tank.to.y }, angle)
    const [dx, dy] = [to.x - from.x, to.y - from.y]
    const [x, y] = [(length + thickness) / 2, (width + thickness) / 2]
    // Without movement along an axis these are infinite, or NaN exactly at an edge. Both compare as they should.
    const [back, front, left, right] = [(-x - from.x) / dx, (x - from.x) / dx, (-y - from.y) / dy, (y - from.y) / dy]
    const [alongside, across] = [Math.min(back, front), Math.min(left, right)]
    const start = Math.max(0, alongside, across)
    const end = Math.min(1, Math.max(back, front), Math.max(left, right))
    if(!(start < end))
        return undefined

    // The edge it crosses last lets it in. Both can be in the past, for a shot that starts inside.
    // The margins are for rounding errors: exactly at a corner front or rear counts, and without movement the front.
    if(Math.hypot(dx, dy) <= 1e-6)
        return { at: start, side: 'front', angle: 90, along: angle }
    if(alongside < across - 1e-6)
        return { at: start, side: dy > 0 ? 'left' : 'right', angle: steepness(dy, dx), along: dx > 0 ? angle : angle + 180 }
    return { at: start, side: dx > 0 ? 'rear' : 'front', angle: steepness(dx, dy), along: dy > 0 ? angle + 90 : angle - 90 }
}

/**
 * When a shot hits a wall tile along its step, using its thickness as a square footprint.
 * A shot that starts overlapping a wall edge while moving away from it is not stopped.
 * @returns The earliest share of the step in [0, 1], or undefined.
 */
export function wallContact(shot: Path, thickness: number, tileSize: number, isWall: (column: number, row: number) => boolean) : number | undefined
{
    const radius = thickness / 2
    const minX = Math.min(shot.from.x, shot.to.x) - radius
    const maxX = Math.max(shot.from.x, shot.to.x) + radius
    const minY = Math.min(shot.from.y, shot.to.y) - radius
    const maxY = Math.max(shot.from.y, shot.to.y) + radius
    const firstCol = Math.floor(minX / tileSize)
    const lastCol = Math.max(firstCol, Math.ceil(maxX / tileSize) - 1)
    const firstRow = Math.floor(minY / tileSize)
    const lastRow = Math.max(firstRow, Math.ceil(maxY / tileSize) - 1)
    const [dx, dy] = [shot.to.x - shot.from.x, shot.to.y - shot.from.y]

    let earliest: number | undefined
    for(let column = firstCol; column <= lastCol; column++)
        for(let row = firstRow; row <= lastRow; row++)
        {
            if(!isWall(column, row))
                continue
            const [left, right] = [column * tileSize, (column + 1) * tileSize]
            const [top, bottom] = [row * tileSize, (row + 1) * tileSize]
            const [xMin, xMax] = [left - radius, right + radius]
            const [yMin, yMax] = [top - radius, bottom + radius]

            let tx0: number, tx1: number
            if(dx === 0)
            {
                if(shot.from.x <= xMin || shot.from.x >= xMax)
                    continue
                tx0 = -Infinity
                tx1 = Infinity
            }
            else
            {
                const [a, b] = [(xMin - shot.from.x) / dx, (xMax - shot.from.x) / dx]
                tx0 = Math.min(a, b)
                tx1 = Math.max(a, b)
            }

            let ty0: number, ty1: number
            if(dy === 0)
            {
                if(shot.from.y <= yMin || shot.from.y >= yMax)
                    continue
                ty0 = -Infinity
                ty1 = Infinity
            }
            else
            {
                const [a, b] = [(yMin - shot.from.y) / dy, (yMax - shot.from.y) / dy]
                ty0 = Math.min(a, b)
                ty1 = Math.max(a, b)
            }

            const start = Math.max(0, tx0, ty0)
            const end = Math.min(1, tx1, ty1)
            if(!(start < end))
                continue

            // A shot that starts outside the tile itself, touching only its thickness margin, flies free when moving away.
            if(start === 0)
            {
                const ox = shot.from.x <= left ? -1 : shot.from.x >= right ? 1 : 0
                const oy = shot.from.y <= top ? -1 : shot.from.y >= bottom ? 1 : 0
                if(ox * dx + oy * dy > 0)
                    continue
            }

            if(earliest === undefined || start < earliest)
                earliest = start
        }
    return earliest
}
