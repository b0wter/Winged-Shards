import { Pad, heldButtons } from './input'

// The rules of F-02 for joining and choosing a tank.

const MaxPlayers = 3
/** Deflection of the left stick that moves the choice. */
const PushThreshold = 0.5
/** A and B in the standard layout. */
const [ConfirmButton, LeaveButton] = [0, 1]

/** The choice of a player. Its place in the list is the player number. */
export interface Slot
{
    /** Index of the gamepad, none for keyboard and mouse. */
    readonly pad?: number
    readonly tank: number
    readonly confirmed: boolean
}

/** What is held on a device right now. */
export interface MenuInput
{
    /** Index of the gamepad, none for keyboard and mouse. */
    readonly pad?: number
    readonly push: -1 | 0 | 1
    readonly confirm: boolean
    readonly leave: boolean
}

export function readMenuPad(pad: Pad) : MenuInput
{
    const [x = 0] = pad.axes, held = heldButtons(pad)
    return { pad: pad.index, push: x >= PushThreshold ? 1 : x <= -PushThreshold ? -1 : 0, confirm: held.includes(ConfirmButton), leave: held.includes(LeaveButton) }
}

export function canJoin(slots: readonly Slot[]) : boolean
{
    return slots.length < MaxPlayers
}

/**
 * Lets players join, leave, choose and confirm (R2 to R5).
 * Only what was not held `before` counts, and a device that was not there held nothing.
 * @param tanks Number of tanks to choose from.
 */
export function select(slots: readonly Slot[], before: readonly MenuInput[], now: readonly MenuInput[], tanks: number) : readonly Slot[]
{
    const inputOf = (inputs: readonly MenuInput[], pad?: number) => inputs.find(i => i.pad === pad)
    const isNew = (key: 'push' | 'confirm' | 'leave', pad?: number) => !!inputOf(now, pad)?.[key] && !inputOf(before, pad)?.[key]

    const next = slots.filter(({ pad }) => pad === undefined || inputOf(now, pad) && !isNew('leave', pad))
    const isFree = (tank: number) => next.every(s => s.tank !== tank)

    next.forEach(({ pad, tank, confirmed }, player) => {
        if(!confirmed && isNew('push', pad))
        {
            const step = inputOf(now, pad)!.push
            let target = tank + step
            while(target >= 0 && target < tanks && !isFree(target))
                target += step
            if(target >= 0 && target < tanks)
                tank = target
        }
        next[player] = { pad, tank, confirmed: confirmed !== isNew('confirm', pad) }
    })

    for(const { pad } of now)
    {
        if(pad === undefined || slots.some(s => s.pad === pad) || !canJoin(next) || !isNew('confirm', pad)) continue
        let tank = 0
        while(!isFree(tank))
            tank++
        next.push({ pad, tank, confirmed: false })
    }
    return next
}
