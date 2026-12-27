import { Damage } from './damage'
import { DriveValues } from './movement'

/** What raising the barrier costs, once. */
const RaisingHeat = 15
/** Per second. */
const HoldingHeat = 25
/** Per point of damage of a stopped shot. */
const HeatPerDamage = 0.3
/** After a collapse the barrier is ready again at this part of the maximum heat. */
const ReadyLevel = 0.5
/** From this part of the maximum heat on the barrier warns of its collapse. */
const WarningLevel = 0.75
/** Top speed and hull rate of the carrier while the barrier is up. */
const CarrierFactor = 0.6

export interface Barrier
{
    readonly isUp: boolean
    readonly isCollapsed: boolean
    /** Whether the trigger was held in the last frame. Raising takes a new press. */
    readonly wasHeld: boolean
}

export interface HeatLevel
{
    readonly current: number
    readonly max: number
}

/** Whether a press raises it (F-03 R2). */
export function canBeRaised(barrier: Barrier, heat: HeatLevel) : boolean
{
    return !barrier.isCollapsed && heat.max - heat.current > RaisingHeat
}

/**
 * Raises, holds or lowers the barrier for one frame (F-03 R2, R4).
 * @returns `heat`: the heat to add. Keep the new barrier first, because this heat can make it collapse.
 */
export function hold(barrier: Barrier, isHeld: boolean, heat: HeatLevel, seconds: number) : { readonly barrier: Barrier, readonly heat: number }
{
    const isRaised = isHeld && !barrier.wasHeld && canBeRaised(barrier, heat)
    const isKept = isHeld && barrier.isUp
    return {
        barrier: { ...barrier, isUp: isRaised || isKept, wasHeld: isHeld },
        heat: isKept ? HoldingHeat * seconds : isRaised ? RaisingHeat : 0
    }
}

/**
 * Has to follow every change of the heat: a raised barrier collapses at the maximum, a collapsed one gets ready again (F-03 R5).
 */
export function afterHeat(barrier: Barrier, heat: HeatLevel) : Barrier
{
    if(barrier.isUp && heat.current >= heat.max)
        return { ...barrier, isUp: false, isCollapsed: true }
    if(barrier.isCollapsed && heat.current <= heat.max * ReadyLevel)
        return { ...barrier, isCollapsed: false }
    return barrier
}

export function isCloseToCollapse(heat: HeatLevel) : boolean
{
    return heat.current >= heat.max * WarningLevel
}

/**
 * How long a collapsed barrier still has to cool.
 * @param cooling Heat per second.
 */
export function secondsUntilReady(heat: HeatLevel, cooling: number) : number
{
    return Math.max(0, heat.current - heat.max * ReadyLevel) / cooling
}

/**
 * How the carrier drives while the barrier is up (F-03 R11).
 */
export function slowedDown({ maxSpeed, acceleration, braking, angularSpeed, turretAngularSpeed }: DriveValues) : DriveValues
{
    return { maxSpeed: maxSpeed * CarrierFactor, acceleration, braking, angularSpeed: angularSpeed * CarrierFactor, turretAngularSpeed }
}

/**
 * @param damage What the shot would do to the carrier, so friendly fire is already reduced (F-03 R4).
 */
export function heatOfStoppedShot({ physical, energy, explosion, heat }: Damage) : number
{
    return (physical + energy + explosion + heat) * HeatPerDamage
}
