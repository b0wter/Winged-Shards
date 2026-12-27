import { Pad, heldButtons } from './input'

// The rules of F-02 for joining and choosing a tank.

const MaxPlayers = 3
/** Deflection of the left stick that moves the choice. */
const PushThreshold = 0.5
/** Below this the stick is ready for the next push, so that trembling at the threshold is no push. */
const ReadyThreshold = 0.3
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

/**
 * @param lastPush What this returned as `push` in the last frame.
 */
export function readMenuPad(pad: Pad, lastPush: MenuInput['push'] = 0) : MenuInput
{
    const [x = 0] = pad.axes, held = heldButtons(pad)
    return { pad: pad.index, push: x >= PushThreshold ? 1 : x <= -PushThreshold ? -1 : x * lastPush >= ReadyThreshold ? lastPush : 0, confirm: held.includes(ConfirmButton), leave: held.includes(LeaveButton) }
}

export function canJoin(slots: readonly Slot[]) : boolean
{
    return slots.length < MaxPlayers
}

/**
 * A touch on a tank marks it for player number 0, a touch on the marked one confirms it (F-05 R1).
 */
export function tap([first, ...others]: readonly Slot[], tank: number) : readonly Slot[]
{
    if(first.tank === tank)
        return [{ ...first, confirmed: !first.confirmed }, ...others]
    const isFree = !first.confirmed && others.every(s => s.tank !== tank)
    return [isFree ? { ...first, tank } : first, ...others]
}

/**
 * Lets players join, leave, choose and confirm (R2 to R5).
 * Only what was not held `before` counts, and a device that was not there held nothing.
 * @param tanks Number of tanks to choose from.
 */
export function select(slots: readonly Slot[], before: readonly MenuInput[], now: readonly MenuInput[], tanks: number) : readonly Slot[]
{
    const inputOf = (inputs: readonly MenuInput[], pad?: number) => inputs.find(i => i.pad === pad)
    const isNew = (key: 'confirm' | 'leave', pad?: number) => !!inputOf(now, pad)?.[key] && !inputOf(before, pad)?.[key]
    const isPush = (pad?: number) => {
        const [last, push] = [before, now].map(inputs => inputOf(inputs, pad)?.push ?? 0)
        // A stick can go straight to the other side. With two keys the second one does not count.
        return push !== 0 && (last === 0 || pad !== undefined && push !== last)
    }

    let next = slots.filter(({ pad }) => pad === undefined || inputOf(now, pad) && !isNew('leave', pad))
    const isFree = (tank: number) => next.every(s => s.tank !== tank)

    next.forEach(({ pad, tank, confirmed }, player) => {
        if(!confirmed && isPush(pad))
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
    // Nobody is left behind because somebody drops out.
    if(next.length < slots.length)
        next = next.map(s => ({ ...s, confirmed: false }))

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
