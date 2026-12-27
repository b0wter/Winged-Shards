export type Physical = number
export type Energy = number
export type Heat = number
export type Explosion = number

/** Players take less damage from each other than from enemies. */
export const FriendlyFireFactor = 0.33

/** Left and right are as seen from the tank. */
export type HitSide = 'front' | 'left' | 'right' | 'rear'

/** One value for each side of a tank. */
export type Sides<T> = { readonly [side in HitSide]: T }

export function eachSide<T>(value: (side: HitSide) => T) : Sides<T>
{
    return { front: value('front'), left: value('left'), right: value('right'), rear: value('rear') }
}

export class Damage
{
    constructor(public readonly physical: Physical,
                public readonly energy: Energy,
                public readonly explosion: Explosion,
                public readonly heat: Heat)
    { }

    /**
     * Applies the multiplicator to all damages types of this Damage instance.
     * @param x Multiplicator
     */
    public scale(x: number)
    {
        // Alternative: add properties for the damage and make the scale a property
        // on this object. The getter will then multiply the scale.
        return new Damage(
            this.physical * x,
            this.energy * x,
            this.explosion * x,
            this.heat * x
        )
    }

    public toString()
    {
        return `
Energy:    ${this.energy.toPrecision(4).padStart(3 + 2 + 1, " ")}
Physical:  ${this.physical.toPrecision(4).padStart(3 + 2 + 1, " ")}
Explosion: ${this.explosion.toPrecision(4).padStart(3 + 2 + 1, " ")}
Heat:      ${this.heat.toPrecision(4).padStart(3 + 2 + 1, " ")}
`
    }
}

/**
 * Part of the damage that a hit does, because sloped armour is more effective (F-04 R12).
 * @param angle Between the way of the shot and the edge that it enters, in degrees.
 */
export function angleFactor(angle: number) : number
{
    return Math.sin(angle * Math.PI / 180)
}

export type Condition = 'good' | 'worn' | 'weak' | 'broken'

/**
 * How much is left of a side of the hull or of the shield.
 */
export function condition(points: number, max: number) : Condition
{
    // Rounding errors can leave a tiny rest. The maximum can be 0, so the points come first.
    if(points < 1e-9)
        return 'broken'
    const share = points / max
    return share > 0.5 ? 'good' : share > 0.25 ? 'worn' : 'weak'
}

/**
 * Whether a hit does less than half of its damage because of its angle (F-04 R13).
 */
export function glancesOff(angle: number) : boolean
{
    // Exactly 30 degrees is half, the margin is for rounding errors.
    return angleFactor(angle) < 0.5 - 1e-9
}

type Multipliers = Pick<Damage, 'physical' | 'energy' | 'explosion' | 'heat'>

const ToShield    : Multipliers = { physical: 0.66, energy: 1.25, explosion: 0.80, heat: 0.10 }
const ToHull      : Multipliers = { physical: 1.25, energy: 0.66, explosion: 1.00, heat: 0.20 }
const ToStructure : Multipliers = { physical: 1.00, energy: 1.00, explosion: 1.25, heat: 0.30 }

export interface HitPoints
{
    readonly shield: number
    readonly hull: Sides<number>
    readonly structure: number
}

/**
 * Returns what a hit leaves of the hit points. What the shield does not absorb hits the hull on that side, and the rest of that the structure
 * (F-04 R2, R3, R5).
 */
export function takeHit(points: HitPoints, damage: Damage, side: HitSide) : HitPoints
{
    const [shield, behindShield] = absorb(points.shield, damage, ToShield)
    const [hull, behindHull] = absorb(points.hull[side], behindShield, ToHull)
    const [structure] = absorb(points.structure, behindHull, ToStructure)
    return { shield, hull: { ...points.hull, [side]: hull }, structure }
}

/**
 * The maximum of each side with the equipment (F-04 R8).
 * @param bonus Points for the front, which must have some of its own. The other sides grow by the same percentage.
 */
export function hullPoints(hull: Sides<number>, bonus: number) : Sides<number>
{
    const factor = (hull.front + bonus) / hull.front
    return eachSide(side => hull[side] * factor)
}

/**
 * Lets a single layer take the damage. Returns what is left of the layer and of the damage.
 */
function absorb(hitpoints: number, damage: Damage, multipliers: Multipliers) : [number, Damage]
{
    //TODO: Check order! Should it be the same for every hitpoint type?
    const [afterEnergy, energy] = absorbType(hitpoints, damage.energy, multipliers.energy)
    const [afterHeat, heat] = absorbType(afterEnergy, damage.heat, multipliers.heat)
    const [afterExplosion, explosion] = absorbType(afterHeat, damage.explosion, multipliers.explosion)
    const [afterPhysical, physical] = absorbType(afterExplosion, damage.physical, multipliers.physical)
    return [afterPhysical, new Damage(physical, energy, explosion, heat)]
}

function absorbType(hitpoints: number, damage: number, multiplier: number) : [number, number]
{
    const left = hitpoints - damage * multiplier
    return left < 0 ? [0, damage - hitpoints / multiplier] : [left, 0]
}
