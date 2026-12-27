// How projectiles fly (ADR-003). Angles are degrees, clockwise positive. Speeds are pixels per second.
import { shortestTurn } from './movement'

/** A part of the flight. The last one that has begun counts, and without any the projectile flies straight on. */
export interface Stage
{
    /** Seconds after the launch. */
    readonly from: number
    /** Degrees per second towards the target. Without it the projectile flies straight on. */
    readonly turnRate?: number
}

export interface Flight
{
    readonly speed: number
    /** In the room. */
    readonly direction: number
    /** Seconds since the launch. */
    readonly age: number
    /** Pixels flown since the launch, also around curves. */
    readonly way: number
}

export function stageAt(stages: readonly Stage[], age: number) : Stage | undefined
{
    // The margin is for rounding errors of ages that are added up.
    return stages.reduce<Stage | undefined>((last, stage) => stage.from <= age + 1e-6 ? stage : last, undefined)
}

/**
 * Counts the step that is over, and decides how the projectile flies in the next one.
 * @param stages In the order of their beginning.
 * @param towards Direction to the target, undefined without one.
 */
export function fly(flight: Flight, stages: readonly Stage[], towards: number | undefined, seconds: number) : Flight
{
    const age = flight.age + seconds
    const maxTurn = (stageAt(stages, age)?.turnRate ?? 0) * seconds
    const turn = towards === undefined ? 0 : shortestTurn(flight.direction, towards)
    return {
        speed: flight.speed,
        direction: flight.direction + Math.max(-maxTurn, Math.min(maxTurn, turn)),
        age,
        way: flight.way + flight.speed * seconds
    }
}

/**
 * The second limit is for projectiles that fly in circles.
 * @param distance From the place of the launch, in a straight line.
 */
export function hasEnded({ way }: Flight, distance: number, range: number) : boolean
{
    return distance >= range || way >= 2 * range
}
