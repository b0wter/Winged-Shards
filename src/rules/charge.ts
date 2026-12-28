// The rules of F-09: a weapon that gets stronger for as long as its trigger is held.
import { HeatLevel } from './barrier'
import { Trigger } from './input'

/** From this part of the maximum heat on a charge warns that the weapon is about to fire by itself. */
const WarningLevel = 0.8

export interface ChargeValues
{
    /** In seconds. */
    readonly fullAfter: number
    /** For the press. */
    readonly firstHeat: number
    /** Has to be more than any tank cools, otherwise a charge at the maximum heat would not fire by itself. */
    readonly heatPerSecond: number
}

export interface Charge
{
    /** For how long the trigger has been held. Undefined if it does not charge. */
    readonly seconds?: number
    /** A held trigger does nothing until it has been let go. */
    readonly needsPress: boolean
}
export const NoCharge : Charge = { needsPress: false }
const NeedsPress : Charge = { needsPress: true }

/**
 * Follows the trigger for one frame (F-09 R2 to R7).
 * The frame of the press and the one of letting go add no time, so what is fired is what the last frame has shown.
 * @param isReady Whether a new charge can start.
 * @returns `heat`: the heat to add. `shot`: level of the bolt to fire now.
 */
export function charged(charge: Charge, trigger: Trigger, isReady: boolean, heat: HeatLevel, values: ChargeValues, seconds: number) : { readonly charge: Charge, readonly heat: number, readonly shot?: number }
{
    if(trigger !== 'held')
        return { charge: NoCharge, heat: 0, shot: trigger === 'free' ? levelOf(charge, values) : undefined }
    if(charge.seconds !== undefined) {
        const added = values.heatPerSecond * seconds
        return heat.current + added < heat.max
            ? { charge: { ...charge, seconds: charge.seconds + seconds }, heat: added }
            : { charge: NeedsPress, heat: added, shot: levelOf(charge, values) }
    }
    if(charge.needsPress || !isReady)
        return { charge, heat: 0 }
    // Not even equal, otherwise the press itself would reach the maximum and fire.
    return heat.max - heat.current > values.firstHeat
        ? { charge: { seconds: 0, needsPress: false }, heat: values.firstHeat }
        : { charge: NeedsPress, heat: 0 }
}

/**
 * From 0 (a tap) to 1 (full), undefined without a charge.
 */
export function levelOf({ seconds }: Charge, { fullAfter }: ChargeValues) : number | undefined
{
    return seconds === undefined ? undefined : Math.min(1, seconds / fullAfter)
}

export function isCloseToFiring(heat: HeatLevel) : boolean
{
    return heat.current >= heat.max * WarningLevel
}
