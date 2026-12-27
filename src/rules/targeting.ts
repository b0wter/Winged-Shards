import { Vector } from './movement'

/** A target is only given up for somebody closer than this part of its distance (F-02 R15). */
const SwitchFactor = 0.5

/**
 * Whom an enemy fights (F-02 R15).
 * @param seen Everybody the enemy sees.
 * @param current The entry of its target, undefined without a target or if it is not seen any more.
 */
export function chooseTarget<T extends { readonly distance: number }>(seen: readonly T[], current: T | undefined) : T | undefined
{
    const nearest = seen.reduce<T | undefined>((a, b) => a && a.distance <= b.distance ? a : b, undefined)
    return current && nearest && nearest.distance >= current.distance * SwitchFactor ? current : nearest
}

/**
 * How an enemy remembers the velocity of its target: it follows the real one with a delay (F-06 R1).
 * @param memoryTime In seconds, like `seconds`.
 */
export function rememberedVelocity(memory: Vector, real: Vector, memoryTime: number, seconds: number) : Vector
{
    const share = 1 - Math.exp(-seconds / memoryTime)
    return { x: memory.x + (real.x - memory.x) * share, y: memory.y + (real.y - memory.y) * share }
}

/**
 * Where a shot fired now meets a target that keeps its velocity, or the target itself if it gets away (F-06 R2).
 */
export function pointAhead(from: Vector, target: Vector, velocity: Vector, speed: number) : Vector
{
    // |distance + velocity * t| = speed * t, solved for the earliest t in a form that also works for equal speeds.
    const [x, y] = [target.x - from.x, target.y - from.y]
    const along = x * velocity.x + y * velocity.y
    const faster = velocity.x ** 2 + velocity.y ** 2 - speed ** 2
    const divisor = Math.sqrt(along ** 2 - faster * (x ** 2 + y ** 2)) - along
    // NaN and everything up to 0 mean that they never meet.
    const seconds = divisor > 0 ? (x ** 2 + y ** 2) / divisor : 0
    return { x: target.x + velocity.x * seconds, y: target.y + velocity.y * seconds }
}
