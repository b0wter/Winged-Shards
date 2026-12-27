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
