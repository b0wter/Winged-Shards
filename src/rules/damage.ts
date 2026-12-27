import { shortestTurn } from './movement'

export type Physical = number
export type Energy = number
export type Heat = number
export type Explosion = number

/** Players take less damage from each other than from enemies. */
export const FriendlyFireFactor = 0.33
/** Hull and structure lose this much more from hits in the rear. */
const RearFactor = 2
/** Half of the angle that counts as rear, and as front. */
const HalfArc = 45

export type HitSide = 'front' | 'side' | 'rear'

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

type Multipliers = Pick<Damage, 'physical' | 'energy' | 'explosion' | 'heat'>

const ToShield    : Multipliers = { physical: 0.66, energy: 1.25, explosion: 0.80, heat: 0.10 }
const ToHull      : Multipliers = { physical: 1.25, energy: 0.66, explosion: 1.00, heat: 0.20 }
const ToStructure : Multipliers = { physical: 1.00, energy: 1.00, explosion: 1.25, heat: 0.30 }

export interface HitPoints
{
    readonly shield: number
    readonly hull: number
    readonly structure: number
}

/**
 * Tells which side a projectile hits, from its direction of flight and the direction of the hull in degrees (F-01 R10).
 */
export function hitSide(flightDirection: number, hullDirection: number) : HitSide
{
    const angle = Math.abs(shortestTurn(hullDirection, flightDirection))
    // The margin keeps rounding errors from changing the side at the edge of an arc.
    if(angle <= HalfArc + 1e-6)
        return 'rear'
    return angle >= 180 - HalfArc - 1e-6 ? 'front' : 'side'
}

/**
 * Returns what a hit leaves of the hit points. What the shield does not absorb hits the hull, and the rest of that the structure.
 * The shield protects all round, hull and structure are weaker in the rear (F-01 R11).
 */
export function takeHit(points: HitPoints, damage: Damage, side: HitSide) : HitPoints
{
    const factor = side === 'rear' ? RearFactor : 1
    const [shield, behindShield] = absorb(points.shield, damage, ToShield, 1)
    const [hull, behindHull] = absorb(points.hull, behindShield, ToHull, factor)
    const [structure] = absorb(points.structure, behindHull, ToStructure, factor)
    return { shield, hull, structure }
}

/**
 * Lets a single layer take the damage. Returns what is left of the layer and of the damage.
 */
function absorb(hitpoints: number, damage: Damage, multipliers: Multipliers, factor: number) : [number, Damage]
{
    //TODO: Check order! Should it be the same for every hitpoint type?
    const [afterEnergy, energy] = absorbType(hitpoints, damage.energy, multipliers.energy * factor)
    const [afterHeat, heat] = absorbType(afterEnergy, damage.heat, multipliers.heat * factor)
    const [afterExplosion, explosion] = absorbType(afterHeat, damage.explosion, multipliers.explosion * factor)
    const [afterPhysical, physical] = absorbType(afterExplosion, damage.physical, multipliers.physical * factor)
    return [afterPhysical, new Damage(physical, energy, explosion, heat)]
}

function absorbType(hitpoints: number, damage: number, multiplier: number) : [number, number]
{
    const left = hitpoints - damage * multiplier
    return left < 0 ? [0, damage - hitpoints / multiplier] : [left, 0]
}
