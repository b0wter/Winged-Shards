// How projectiles fly (ADR-003). Angles are degrees, clockwise positive. Speeds are pixels per second.
import { shortestTurn } from './movement'

/** A part of the flight. The last one that has begun counts, and without any the projectile flies straight on. */
export interface Stage
{
    /** Seconds after the launch. */
    readonly from: number
    /** Pixels per second squared, up to a top speed. Without it the projectile keeps its speed. */
    readonly engine?: { readonly acceleration: number, readonly topSpeed: number }
    /** Degrees per second towards the target. Without it the projectile flies straight on. */
    readonly turnRate?: number
}

export interface Flight
{
    /** In the middle of the step, so that the way of an accelerated step is exact at any step rate. */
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
    const stage = stageAt(stages, age)
    const maxTurn = (stage?.turnRate ?? 0) * seconds
    const turn = towards === undefined ? 0 : shortestTurn(flight.direction, towards)
    return {
        speed: stage?.engine ? accelerated(flight, stage, stage.engine, stages, seconds) : flight.speed,
        direction: flight.direction + Math.max(-maxTurn, Math.min(maxTurn, turn)),
        age,
        way: flight.way + flight.speed * seconds
    }
}

function accelerated({ speed, age }: Flight, stage: Stage, { acceleration, topSpeed }: NonNullable<Stage['engine']>, stages: readonly Stage[], seconds: number) : number
{
    // A stage begins up to one step late. Its first step makes up for that.
    const isFirstStep = stageAt(stages, age) !== stage
    const time = isFirstStep ? age + seconds * 1.5 - stage.from : seconds
    return Math.min(topSpeed, speed + acceleration * time)
}

/**
 * The second limit is for projectiles that fly in circles.
 * @param distance From the place of the launch, in a straight line.
 */
export function hasEnded({ way }: Flight, distance: number, range: number) : boolean
{
    return distance >= range || way >= 2 * range
}
